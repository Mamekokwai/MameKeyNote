import {
  BUILTIN_PROCESS_RULES,
  normalizeProcessExeName,
  type ProcessMatchCandidate,
} from "./processMatch.js";
import type { StoreIndexEntry } from "./storeSchema.js";

/** 构建商店匹配规则所需的最小字段子集（兼容 StoreIndexEntry） */
export type StoreMatchCandidate = Pick<
  StoreIndexEntry,
  "id" | "app" | "name"
> & {
  readonly nameEn?: string;
  readonly aliases?: readonly string[];
  readonly matchProcesses?: readonly string[];
};

/**
 * 独立核心模块：前台窗口识别与快捷键映射引擎（Foreground App Matcher）。
 *
 * 核心原则：宁可识别失败，也不要错误切换到另一个软件的快捷键。
 * - 进程名 / AUMID / 窗口类名等精确标识优先；
 * - 仅厂商名（如 Adobe、Autodesk、Microsoft、JetBrains）永远不足以触发自动切换；
 * - 冲突关键词（negativeKeywords）一票否决；
 * - 多软件同分平局拒绝自动切换。
 */

export const MATCH_SCORE_PROCESS_EXACT = 100;
export const MATCH_SCORE_AUMID_EXACT = 95;
export const MATCH_SCORE_WINDOW_CLASS_EXACT = 85;
export const MATCH_SCORE_FULL_PRODUCT_NAME = 80;
export const MATCH_SCORE_UNIQUE_PRODUCT_ALIAS = 75;
export const MATCH_SCORE_VENDOR_ONLY = 10;

export const MATCH_THRESHOLD_AUTO_SWITCH = 85;
export const MATCH_THRESHOLD_CANDIDATE = 65;

export type AppMatchSource = "local" | "store";

/** 前台窗口采集信号（窗口识别器产出，不含隐私持久化） */
export interface ForegroundSignal {
  /** 进程可执行文件名或完整路径（内部自动提取 basename 并小写归一化） */
  readonly processName?: string;
  /** Windows AppUserModelID（UWP/MSIX 应用适用） */
  readonly appUserModelId?: string;
  /** Win32 窗口类名 */
  readonly windowClassName?: string;
  /** 可选窗口标题（默认隐私策略下不采集；仅当显式传入时作为辅助信号参与评估） */
  readonly windowTitle?: string;
}

/** 单款软件的匹配规则元数据（可来自本地键位表或快捷键商店） */
export interface AppMatchRule {
  readonly appId: string;
  readonly name: string;
  readonly source: AppMatchSource;
  /** 优先级档位：用户自定义本地绑定 > 本地内置推断 > 商店规则 */
  readonly sourcePriority?: number;
  readonly processNames?: readonly string[];
  readonly appUserModelIds?: readonly string[];
  readonly windowClassNames?: readonly string[];
  /** 明确产品全名或高区分度窗口标题别名（如 "Adobe Photoshop"、"Premiere Pro"） */
  readonly windowTitleAliases?: readonly string[];
  /** 独特产品短别名（如 "Photoshop"、"After Effects"，不可放厂商名） */
  readonly productAliases?: readonly string[];
  /** 厂商品牌词（如 "Adobe"），仅作辅助记录，绝不能独立触发匹配 */
  readonly vendorAliases?: readonly string[];
  /** 冲突否决词：只要窗口标题或进程名命中任意一项，立即否决该规则 */
  readonly negativeKeywords?: readonly string[];
  /** 关联的本地文件名（source === "local" 时存在） */
  readonly fileName?: string;
  /** 关联的商店条目 ID（source === "store" 时存在） */
  readonly storeEntryId?: string;
  /** 最近使用时间戳（仅在本地同优先级冲突时用于稳定排序，绝不跨源覆盖） */
  readonly lastUsedAt?: number;
}

export type AppMatchEvidenceKind =
  | "process_name"
  | "aumid"
  | "window_class"
  | "full_product_name"
  | "product_alias"
  | "vendor_only"
  | "negative_veto";

export interface AppMatchEvidence {
  readonly kind: AppMatchEvidenceKind;
  readonly matched: string;
  readonly score: number;
}

export interface AppMatchCandidateScore {
  readonly rule: AppMatchRule;
  readonly score: number;
  readonly evidence: readonly AppMatchEvidence[];
  readonly vetoedBy?: string;
}

export type AppMatchStatus =
  | "matched"
  | "candidate"
  | "ambiguous"
  | "unmatched";

export interface AppMatchDecision {
  readonly matched: boolean;
  readonly autoSwitch: boolean;
  readonly status: AppMatchStatus;
  readonly rule: AppMatchRule | null;
  readonly source: AppMatchSource | null;
  readonly confidence: number;
  readonly evidence: readonly AppMatchEvidence[];
  readonly reason: string;
  readonly candidates: readonly AppMatchCandidateScore[];
}

export interface AppMatchOptions {
  readonly autoSwitchThreshold?: number;
  readonly candidateThreshold?: number;
}

/** 用户手动消歧并永久记住的进程 -> 键位表映射 */
export interface ProcessMatchPreference {
  readonly source: AppMatchSource;
  /** 本地为 fileName，商店为 storeEntryId */
  readonly targetId: string;
  readonly name?: string;
}

/** 常见纯厂商品牌词：严禁作为独立产品别名触发自动切换 */
const VENDOR_ONLY_TOKENS = new Set([
  "adobe",
  "autodesk",
  "microsoft",
  "jetbrains",
  "apple",
  "google",
  "mozilla",
  "corel",
  "affinity",
  "serif",
  "maxon",
  "sidefx",
  "foundry",
  "steinberg",
  "avid",
  "blackmagic",
  "blackmagic design",
  "wondershare",
  "bytedance",
]);

function normalizeText(raw: string | undefined): string {
  return (raw ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/** 词边界包含检测：避免 "ps" 误命中 "eclipse" 或 "word" 误命中 "password" */
function containsPhraseWithBoundary(haystack: string, needle: string): boolean {
  const h = normalizeText(haystack);
  const n = normalizeText(needle);
  if (!h || !n) return false;
  // 含中文等非 ASCII 字符时直接子串匹配
  if (/[^\u0020-\u007e]/.test(n)) {
    return h.includes(n);
  }
  const escaped = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
  return re.test(h);
}

function evaluateRule(
  signal: ForegroundSignal,
  rule: AppMatchRule,
): AppMatchCandidateScore {
  const normExe = normalizeProcessExeName(signal.processName ?? "");
  const normAumid = normalizeText(signal.appUserModelId);
  const normClass = normalizeText(signal.windowClassName);
  const normTitle = normalizeText(signal.windowTitle);

  // 1. 冲突关键词一票否决（检查标题与进程名）
  if (rule.negativeKeywords && rule.negativeKeywords.length > 0) {
    for (const neg of rule.negativeKeywords) {
      const normNeg = normalizeText(neg);
      if (!normNeg) continue;
      if (
        (normTitle && containsPhraseWithBoundary(normTitle, normNeg)) ||
        (normExe && containsPhraseWithBoundary(normExe, normNeg))
      ) {
        return {
          rule,
          score: 0,
          evidence: [
            { kind: "negative_veto", matched: neg, score: 0 },
          ],
          vetoedBy: neg,
        };
      }
    }
  }

  const evidence: AppMatchEvidence[] = [];
  let maxScore = 0;

  // 2. 第一层：进程名精确命中（100）
  if (normExe && rule.processNames && rule.processNames.length > 0) {
    for (const p of rule.processNames) {
      const target = normalizeProcessExeName(p);
      if (target && target === normExe) {
        evidence.push({
          kind: "process_name",
          matched: target,
          score: MATCH_SCORE_PROCESS_EXACT,
        });
        maxScore = Math.max(maxScore, MATCH_SCORE_PROCESS_EXACT);
        break;
      }
    }
  }

  // 3. AppUserModelID 精确命中（95）
  if (normAumid && rule.appUserModelIds && rule.appUserModelIds.length > 0) {
    for (const id of rule.appUserModelIds) {
      const target = normalizeText(id);
      if (target && target === normAumid) {
        evidence.push({
          kind: "aumid",
          matched: id,
          score: MATCH_SCORE_AUMID_EXACT,
        });
        maxScore = Math.max(maxScore, MATCH_SCORE_AUMID_EXACT);
        break;
      }
    }
  }

  // 4. 窗口类名精确命中（85）
  if (normClass && rule.windowClassNames && rule.windowClassNames.length > 0) {
    for (const cls of rule.windowClassNames) {
      const target = normalizeText(cls);
      if (target && target === normClass) {
        evidence.push({
          kind: "window_class",
          matched: cls,
          score: MATCH_SCORE_WINDOW_CLASS_EXACT,
        });
        maxScore = Math.max(maxScore, MATCH_SCORE_WINDOW_CLASS_EXACT);
        break;
      }
    }
  }

  // 5. 窗口标题完整产品名 / 明确别名命中（80，若有独立区分度且无冲突可作为高置信候选）
  if (normTitle) {
    const fullAliases = rule.windowTitleAliases ?? [];
    for (const alias of fullAliases) {
      const normAlias = normalizeText(alias);
      if (!normAlias || VENDOR_ONLY_TOKENS.has(normAlias)) continue;
      if (containsPhraseWithBoundary(normTitle, normAlias)) {
        // 如果标题包含明确产品全名（如 "Adobe Photoshop" / "Premiere Pro"），按 80 分计；
        // 若同时匹配厂商名，仍以独立产品名为核心证据，绝不因厂商名叠加而突破到 100
        evidence.push({
          kind: "full_product_name",
          matched: alias,
          score: MATCH_SCORE_FULL_PRODUCT_NAME,
        });
        maxScore = Math.max(maxScore, MATCH_SCORE_FULL_PRODUCT_NAME);
        break;
      }
    }

    // 6. 独特产品短别名命中（75，排除纯厂商词）
    const productAliases = rule.productAliases ?? [];
    for (const alias of productAliases) {
      const normAlias = normalizeText(alias);
      if (!normAlias || normAlias.length < 3 || VENDOR_ONLY_TOKENS.has(normAlias)) {
        continue;
      }
      if (containsPhraseWithBoundary(normTitle, normAlias)) {
        evidence.push({
          kind: "product_alias",
          matched: alias,
          score: MATCH_SCORE_UNIQUE_PRODUCT_ALIAS,
        });
        maxScore = Math.max(maxScore, MATCH_SCORE_UNIQUE_PRODUCT_ALIAS);
        break;
      }
    }

    // 7. 厂商名命中（仅 10 分，绝不独立触发匹配）
    const vendors = rule.vendorAliases ?? [];
    for (const vendor of vendors) {
      const normVendor = normalizeText(vendor);
      if (!normVendor) continue;
      if (containsPhraseWithBoundary(normTitle, normVendor)) {
        evidence.push({
          kind: "vendor_only",
          matched: vendor,
          score: MATCH_SCORE_VENDOR_ONLY,
        });
        maxScore = Math.max(maxScore, MATCH_SCORE_VENDOR_ONLY);
        break;
      }
    }
  }

  return {
    rule,
    score: maxScore,
    evidence,
  };
}

function getSourcePriority(rule: AppMatchRule): number {
  if (typeof rule.sourcePriority === "number") return rule.sourcePriority;
  return rule.source === "local" ? 20 : 10;
}

/**
 * 评估前台窗口信号与候选软件规则列表，返回结构化匹配决策。
 */
export function matchForegroundApp(
  signal: ForegroundSignal,
  rules: readonly AppMatchRule[],
  options: AppMatchOptions = {},
): AppMatchDecision {
  const autoSwitchThreshold =
    options.autoSwitchThreshold ?? MATCH_THRESHOLD_AUTO_SWITCH;
  const candidateThreshold =
    options.candidateThreshold ?? MATCH_THRESHOLD_CANDIDATE;

  if (
    !normalizeProcessExeName(signal.processName ?? "") &&
    !normalizeText(signal.appUserModelId) &&
    !normalizeText(signal.windowClassName) &&
    !normalizeText(signal.windowTitle)
  ) {
    return {
      matched: false,
      autoSwitch: false,
      status: "unmatched",
      rule: null,
      source: null,
      confidence: 0,
      evidence: [],
      reason: "无有效前台窗口信号",
      candidates: [],
    };
  }

  const scored = rules
    .map((rule) => evaluateRule(signal, rule))
    .filter((item) => item.score > 0);

  if (scored.length === 0) {
    return {
      matched: false,
      autoSwitch: false,
      status: "unmatched",
      rule: null,
      source: null,
      confidence: 0,
      evidence: [],
      reason: "未命中任何软件规则",
      candidates: [],
    };
  }

  // 排序：分数高优先 > 来源优先级高优先（用户自定义本地 > 本地内置 > 商店）> 最近使用优先
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const prioDiff = getSourcePriority(b.rule) - getSourcePriority(a.rule);
    if (prioDiff !== 0) return prioDiff;
    const usedDiff = (b.rule.lastUsedAt ?? 0) - (a.rule.lastUsedAt ?? 0);
    if (usedDiff !== 0) return usedDiff;
    return a.rule.appId.localeCompare(b.rule.appId);
  });

  const top = scored[0]!;

  // 低于候选阈值（例如仅命中 Adobe 厂商名 = 10 分）
  if (top.score < candidateThreshold) {
    const vendorOnly = top.evidence.every((e) => e.kind === "vendor_only");
    return {
      matched: false,
      autoSwitch: false,
      status: "unmatched",
      rule: null,
      source: null,
      confidence: top.score,
      evidence: top.evidence,
      reason: vendorOnly
        ? `仅检测到厂商关键词（${top.evidence[0]?.matched ?? ""}），无法确认具体软件`
        : "匹配置信度不足",
      candidates: scored.slice(0, 3),
    };
  }

  // 达到自动切换阈值：检查是否存在同分且同优先级的歧义平局
  if (top.score >= autoSwitchThreshold) {
    const topPriority = getSourcePriority(top.rule);
    const ties = scored.filter(
      (item) =>
        item.score === top.score &&
        getSourcePriority(item.rule) === topPriority &&
        item.rule.appId !== top.rule.appId,
    );
    // 若用户在不同本地文件里存在 lastUsedAt 明确区分，允许选最近使用的；
    // 否则同分平局拒绝自动切换，避免误切
    const hasDistinctRecent =
      ties.length > 0 &&
      typeof top.rule.lastUsedAt === "number" &&
      ties.every((t) => (t.rule.lastUsedAt ?? 0) < top.rule.lastUsedAt!);

    if (ties.length > 0 && !hasDistinctRecent) {
      const allTied = [top, ...ties];
      const normExe = normalizeProcessExeName(signal.processName ?? "");
      const exeStem = normExe.replace(/\.(exe|bin|app)$/i, "");
      if (exeStem) {
        const primaryHits = allTied.filter((item) => {
          const storeId = (item.rule.storeEntryId ?? "").trim().toLowerCase();
          const fileStem = (item.rule.fileName ?? "")
            .replace(/\.json$/i, "")
            .trim()
            .toLowerCase();
          const normName = normalizeText(item.rule.name);
          return (
            storeId === exeStem ||
            fileStem === exeStem ||
            normName === exeStem
          );
        });
        if (primaryHits.length === 1) {
          const winner = primaryHits[0]!;
          return {
            matched: true,
            autoSwitch: true,
            status: "matched",
            rule: winner.rule,
            source: winner.rule.source,
            confidence: winner.score,
            evidence: winner.evidence,
            reason: `${formatEvidenceSummary(winner.evidence)}（主软件优先）`,
            candidates: allTied,
          };
        }
      }
      // 前缀根 ID 唯一胜出：如 solidworks 与 solidworks-drawings / solidworks-pdm 同分平局时
      // （即便进程名是缩写 sldworks.exe），唯一作为其余所有候选前缀根的主表自动胜出
      const getItemStem = (item: AppMatchCandidateScore): string =>
        (
          item.rule.storeEntryId ??
          (item.rule.fileName ?? "").replace(/\.json$/i, "")
        )
          .trim()
          .toLowerCase();
      const tiedWithStems = allTied.map((item) => ({
        item,
        stem: getItemStem(item),
      }));
      if (tiedWithStems.every((x) => x.stem.length > 0)) {
        const rootWinners = tiedWithStems.filter((candidate) =>
          tiedWithStems.every(
            (other) =>
              other.stem === candidate.stem ||
              other.stem.startsWith(`${candidate.stem}-`),
          ),
        );
        if (rootWinners.length === 1) {
          const winner = rootWinners[0]!.item;
          return {
            matched: true,
            autoSwitch: true,
            status: "matched",
            rule: winner.rule,
            source: winner.rule.source,
            confidence: winner.score,
            evidence: winner.evidence,
            reason: `${formatEvidenceSummary(winner.evidence)}（主软件优先）`,
            candidates: allTied,
          };
        }
      }
      return {
        matched: false,
        autoSwitch: false,
        status: "ambiguous",
        rule: null,
        source: null,
        confidence: top.score,
        evidence: top.evidence,
        reason: `存在多个同分候选（${allTied.map((x) => x.rule.name).join(" / ")}），点击选择并记住默认匹配`,
        candidates: allTied,
      };
    }

    return {
      matched: true,
      autoSwitch: true,
      status: "matched",
      rule: top.rule,
      source: top.rule.source,
      confidence: top.score,
      evidence: top.evidence,
      reason: formatEvidenceSummary(top.evidence),
      candidates: scored.slice(0, 3),
    };
  }

  // 65–84 分：候选态，不自动切换
  return {
    matched: false,
    autoSwitch: false,
    status: "candidate",
    rule: top.rule,
    source: top.rule.source,
    confidence: top.score,
    evidence: top.evidence,
    reason: `候选择优（${top.score} 分，低于自动切换阈值 ${autoSwitchThreshold}）`,
    candidates: scored.slice(0, 3),
  };
}

function formatEvidenceSummary(evidence: readonly AppMatchEvidence[]): string {
  const first = evidence[0];
  if (!first) return "规则匹配";
  switch (first.kind) {
    case "process_name":
      return `进程名精确命中（${first.matched}）`;
    case "aumid":
      return `AppUserModelID 精确命中（${first.matched}）`;
    case "window_class":
      return `窗口类名精确命中（${first.matched}）`;
    case "full_product_name":
      return `软件名称命中（${first.matched}）`;
    case "product_alias":
      return `产品别名命中（${first.matched}）`;
    default:
      return "规则匹配";
  }
}

/** 从文本（软件名 / 文件名 / 别名列表）推导对应的内置可执行文件名集合 */
export function inferBuiltinExecutables(texts: readonly string[]): string[] {
  const lowered = texts
    .map((t) => normalizeText(t))
    .filter(Boolean);
  if (lowered.length === 0) return [];
  const exes = new Set<string>();
  for (const rule of BUILTIN_PROCESS_RULES) {
    const excluded =
      rule.excludePatterns?.some((pattern) =>
        lowered.some((text) => containsPhraseWithBoundary(text, pattern)),
      ) ?? false;
    if (excluded) continue;
    const matched = rule.appPatterns.some((pattern) =>
      lowered.some((text) => containsPhraseWithBoundary(text, pattern)),
    );
    if (matched) {
      for (const exe of rule.executables) {
        exes.add(exe.toLowerCase());
      }
    }
  }
  return Array.from(exes);
}

/** 通用停用词：绝不单独推导为 `<token>.exe`，防止误匹配系统/通用程序 */
const GENERIC_EXE_STOP_WORDS = new Set([
  "app",
  "pro",
  "studio",
  "code",
  "editor",
  "desktop",
  "client",
  "browser",
  "office",
  "mail",
  "chat",
  "music",
  "video",
  "photo",
  "image",
  "notes",
  "note",
  "docs",
  "doc",
  "files",
  "file",
  "terminal",
  "shell",
  "system",
  "windows",
  "macos",
  "linux",
  "web",
  "cloud",
  "sync",
  "tool",
  "tools",
  "helper",
  "manager",
  "viewer",
  "player",
  "reader",
  "writer",
  "maker",
  "builder",
  "designer",
  "creator",
  "suite",
  "plus",
  "lite",
  "mini",
  "free",
  "home",
  "work",
  "team",
  "live",
  "one",
  "new",
  "all",
  "other",
]);

const SAFE_EXE_STEM_RE = /^[a-z][a-z0-9_+.-]{2,31}$/;

/**
 * 基于软件名 / ID / 文件名等候选文本保守推导可执行文件名 `<stem>.exe`：
 * - 支持候选文本本身即为 `.exe` / `.bin`；
 * - 去除常见厂商前缀与版本号/版本词后缀后，仅对单个无空格的合法 ASCII 产品标识推导 `<stem>.exe`；
 * - 严格排除纯厂商品牌词与通用停用词，保证宁可未匹配也不误切换。
 */
export function deriveConservativeExecutables(
  rawCandidates: readonly string[],
): string[] {
  const exes = new Set<string>();
  for (const raw of rawCandidates) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (/\.(exe|bin)$/i.test(trimmed)) {
      const norm = normalizeProcessExeName(trimmed);
      if (norm) exes.add(norm);
      continue;
    }
    const cleaned = trimmed
      .toLowerCase()
      .replace(/^(adobe|microsoft|autodesk|jetbrains|apple|google)\s+/i, "")
      .replace(/\s+(v?\d+(?:\.\d+|\.x)?|cc|pro|desktop|editor|app)$/i, "")
      .trim();
    if (!cleaned || /\s/.test(cleaned)) continue;
    const stem = cleaned.endsWith(".exe") ? cleaned.slice(0, -4) : cleaned;
    if (
      !SAFE_EXE_STEM_RE.test(stem) ||
      VENDOR_ONLY_TOKENS.has(stem) ||
      GENERIC_EXE_STOP_WORDS.has(stem)
    ) {
      continue;
    }
    exes.add(`${stem}.exe`);
  }
  return Array.from(exes);
}

/**
 * 为远端商店条目推导受限、高置信度的可执行文件名集合：
 * 1. 商店条目显式声明的 `matchProcesses`（最高优先级，远端更新 index.json 即可生效，无需重发桌面端）；
 * 2. 别名中显式给出的 `.exe` / `.bin` 进程名（如 aliases 里写 "Weixin.exe"）；
 * 3. 软件内置 `BUILTIN_PROCESS_RULES` 已知映射；
 * 4. 仅当以上均为空时，基于 id / app / nameEn / aliases 的独特 ASCII 产品标识保守推导 `<stem>.exe`
 *    （严格排除厂商品牌词与通用停用词，保证宁可未匹配也不误切换）。
 */
export function deriveStoreExecutables(entry: StoreMatchCandidate): string[] {
  const exes = new Set<string>();

  for (const rawProc of entry.matchProcesses ?? []) {
    const norm = normalizeProcessExeName(rawProc);
    if (norm) exes.add(norm);
  }
  if (exes.size > 0) {
    return Array.from(exes);
  }

  for (const alias of entry.aliases ?? []) {
    const trimmed = alias.trim();
    if (/\.(exe|bin)$/i.test(trimmed)) {
      const norm = normalizeProcessExeName(trimmed);
      if (norm) exes.add(norm);
    }
  }

  const texts = [
    entry.name,
    entry.nameEn ?? "",
    entry.app,
    entry.id,
    ...(entry.aliases ?? []),
  ];
  for (const exe of inferBuiltinExecutables(texts)) {
    exes.add(exe);
  }

  if (exes.size > 0) {
    return Array.from(exes);
  }

  return deriveConservativeExecutables([
    entry.id,
    entry.app,
    entry.nameEn ?? "",
    ...(entry.aliases ?? []),
  ]);
}

/**
 * 将本地已保存的键位表列表与快捷键商店索引统一构建为 AppMatchRule 集合：
 * - 用户显式配置了 `matchProcesses` 的本地软件：sourcePriority = 30（最高）
 * - 本地软件经内置规则推导进程名：sourcePriority = 20
 * - 本地自建软件经名称/文件名保守推导 `<stem>.exe`：sourcePriority = 15（始终优先于商店）
 * - 商店软件条目经显式 matchProcesses / 内置规则 / 保守动态推导进程名：sourcePriority = 10（仅在本地未命中时回退）
 */
export function buildAppMatchRulesFromLocalAndStore(
  localCandidates: readonly ProcessMatchCandidate[],
  storeEntries: readonly StoreMatchCandidate[] = [],
  preferences?: Readonly<Record<string, ProcessMatchPreference>>,
): AppMatchRule[] {
  const rules: AppMatchRule[] = [];

  // 0. 用户手动选定并记忆的进程偏好（sourcePriority = 40，最高优先级）
  if (preferences) {
    const localByFile = new Map(localCandidates.map((c) => [c.fileName, c]));
    const storeById = new Map(storeEntries.map((e) => [e.id, e]));
    for (const [rawExe, pref] of Object.entries(preferences)) {
      const exe = normalizeProcessExeName(rawExe);
      if (!exe || !pref?.targetId) continue;
      if (pref.source === "local") {
        const local = localByFile.get(pref.targetId);
        if (local) {
          rules.push({
            appId: `pref:local:${local.fileName}`,
            name: local.app,
            source: "local",
            sourcePriority: 40,
            processNames: [exe],
            fileName: local.fileName,
            lastUsedAt: local.lastUsedAt,
          });
        }
      } else if (pref.source === "store") {
        const store = storeById.get(pref.targetId);
        if (store) {
          rules.push({
            appId: `pref:store:${store.id}`,
            name: store.app || store.name,
            source: "store",
            sourcePriority: 40,
            processNames: [exe],
            storeEntryId: store.id,
          });
        }
      }
    }
  }

  for (const c of localCandidates) {
    const customProcs = (c.matchProcesses ?? [])
      .map((p) => normalizeProcessExeName(p))
      .filter(Boolean);
    if (customProcs.length > 0) {
      rules.push({
        appId: `local:${c.fileName}`,
        name: c.app,
        source: "local",
        sourcePriority: 30,
        processNames: customProcs,
        fileName: c.fileName,
        lastUsedAt: c.lastUsedAt,
      });
      continue;
    }

    const builtinProcs = inferBuiltinExecutables([c.app, c.fileName]);
    if (builtinProcs.length > 0) {
      rules.push({
        appId: `local:${c.fileName}`,
        name: c.app,
        source: "local",
        sourcePriority: 20,
        processNames: builtinProcs,
        fileName: c.fileName,
        lastUsedAt: c.lastUsedAt,
      });
      continue;
    }

    const derivedLocalProcs = deriveConservativeExecutables([
      c.app,
      c.fileName.replace(/\.json$/i, ""),
    ]);
    if (derivedLocalProcs.length > 0) {
      rules.push({
        appId: `local:${c.fileName}`,
        name: c.app,
        source: "local",
        sourcePriority: 15,
        processNames: derivedLocalProcs,
        fileName: c.fileName,
        lastUsedAt: c.lastUsedAt,
      });
    }
  }

  for (const entry of storeEntries) {
    const storeProcs = deriveStoreExecutables(entry);
    if (storeProcs.length === 0) continue;
    rules.push({
      appId: `store:${entry.id}`,
      name: entry.app || entry.name,
      source: "store",
      sourcePriority: 10,
      processNames: storeProcs,
      storeEntryId: entry.id,
    });
  }

  return rules;
}
