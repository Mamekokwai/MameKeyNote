import { matchesChinesePinyin, type ResolvedLocale } from "@mamekeynote/core";

export interface SearchIndexApp {
  readonly id: string;
  readonly app: string;
  readonly appId: string;
  readonly appVersion: string;
  readonly name: string;
  readonly nameEn: string;
  readonly category: string;
  readonly categoryTags: readonly string[];
  readonly aliases: readonly string[];
  readonly tags: readonly string[];
  readonly tagsEn: readonly string[];
  readonly platforms: readonly string[];
  readonly basePlatform: "win" | "mac";
  readonly entryCount: number;
  readonly homepage: string;
}

export interface SearchIndexAction {
  /** app id */
  readonly a: string;
  /** mods */
  readonly m: readonly string[];
  /** code */
  readonly c: string;
  /** action zh */
  readonly az: string;
  /** action en */
  readonly ae: string;
  /** short zh */
  readonly sz: string;
  /** short en */
  readonly se: string;
  /** note zh */
  readonly nz: string;
  /** note en */
  readonly ne: string;
  /** category zh */
  readonly cz: string;
  /** category en */
  readonly ce: string;
  /** macEquivalent (1 | 0) */
  readonly me: 0 | 1;
}

export interface PlatformSearchIndex {
  readonly schemaVersion: string;
  readonly generatedAt: string;
  readonly appCount: number;
  readonly actionCount: number;
  readonly apps: readonly SearchIndexApp[];
  readonly actions: readonly SearchIndexAction[];
  readonly combos: Readonly<Record<string, readonly number[]>>;
}

export interface SearchResultBundle {
  readonly normalizedCombo: string | null;
  readonly apps: readonly SearchIndexApp[];
  readonly comboMatches: readonly {
    readonly app: SearchIndexApp;
    readonly action: SearchIndexAction;
  }[];
  readonly actionMatches: readonly {
    readonly app: SearchIndexApp;
    readonly action: SearchIndexAction;
  }[];
}

const MOD_ALIASES: Record<string, string> = {
  ctrl: "ctrl",
  control: "ctrl",
  ctl: "ctrl",
  "⌃": "ctrl",
  shift: "shift",
  shft: "shift",
  "⇧": "shift",
  alt: "alt",
  opt: "alt",
  option: "alt",
  "⌥": "alt",
  cmd: "meta",
  command: "meta",
  meta: "meta",
  win: "meta",
  super: "meta",
  "⌘": "meta",
};

const KEY_ALIASES: Record<string, string> = {
  escape: "esc",
  esc: "esc",
  return: "enter",
  enter: "enter",
  spacebar: "space",
  space: "space",
  del: "delete",
  delete: "delete",
  bs: "backspace",
  backspace: "backspace",
  arrowup: "up",
  up: "up",
  arrowdown: "down",
  down: "down",
  arrowleft: "left",
  left: "left",
  arrowright: "right",
  right: "right",
  plus: "=",
  minus: "-",
};

const MOD_ORDER = ["ctrl", "shift", "alt", "meta"] as const;

/**
 * 快捷键输入归一化（参考组合键网体验）：
 * 将 `Ctrl + C`、`ctrl c`、`CONTROL+C`、`⌘ + Shift + S` 等统一转为标准组合键键名 `ctrl+c` / `shift+meta+s`。
 */
export function normalizeShortcutQuery(rawQuery: string): string | null {
  const trimmed = rawQuery.trim();
  if (!trimmed) return null;

  // 支持符号直接拼接，如 ⌘C、⌃⇧S
  const expanded = trimmed
    .replace(/([⌘⌃⌥⇧])/g, " $1 ")
    .replace(/[＋+]/g, " ")
    .trim();

  const rawTokens = expanded.split(/\s+/).filter(Boolean);
  if (rawTokens.length === 0 || rawTokens.length > 5) return null;

  const mods: string[] = [];
  const keys: string[] = [];

  for (const tok of rawTokens) {
    const low = tok.toLowerCase();
    const mappedMod = MOD_ALIASES[low];
    if (mappedMod) {
      if (!mods.includes(mappedMod)) mods.push(mappedMod);
      continue;
    }
    const mappedKey = KEY_ALIASES[low] ?? low;
    if (/^(?:[a-z0-9]|f(?:[1-9]|1[0-2])|esc|enter|space|tab|backspace|delete|up|down|left|right|[[\]\\;',./`-]|num[0-9])$/.test(mappedKey)) {
      keys.push(mappedKey);
    } else {
      return null;
    }
  }

  // 必须至少包含一个修饰键+一个主键，或者单一功能键（如 f2 / esc）
  if (keys.length !== 1) return null;
  if (mods.length === 0 && !/^(?:f(?:[1-9]|1[0-2])|esc|tab|space|enter|delete|backspace)$/.test(keys[0]!)) {
    return null;
  }

  const orderedMods = MOD_ORDER.filter((m) => mods.includes(m));
  return [...orderedMods, keys[0]!].join("+");
}

function matchesField(text: string, queryLower: string): boolean {
  if (!text) return false;
  if (text.toLowerCase().includes(queryLower)) return true;
  return matchesChinesePinyin(text, queryLower);
}

function scoreAppMatch(app: SearchIndexApp, queryLower: string): number {
  const names = [app.name, app.nameEn, app.app, app.id, ...app.aliases];
  for (const n of names) {
    const low = n.toLowerCase();
    if (low === queryLower) return 100;
    if (low.startsWith(queryLower)) return 85;
    if (low.includes(queryLower)) return 70;
    if (matchesChinesePinyin(n, queryLower)) return 65;
  }
  for (const tag of [...app.tags, ...app.tagsEn]) {
    if (matchesField(tag, queryLower)) return 45;
  }
  return 0;
}

/**
 * 三级索引联合检索（软件索引 + 按键组合索引 + 功能操作索引）。
 * 支持「软件名 + 操作词」混合查询（例如：`Photoshop 反选`、`Blender 视图`）。
 */
export function searchPlatformIndex(
  index: PlatformSearchIndex,
  rawQuery: string,
  _locale: ResolvedLocale,
  limits = { apps: 8, combos: 24, actions: 24 },
): SearchResultBundle {
  const q = rawQuery.trim();
  if (!q) {
    return { normalizedCombo: null, apps: [], comboMatches: [], actionMatches: [] };
  }

  const appMap = new Map<string, SearchIndexApp>();
  for (const app of index.apps) appMap.set(app.id, app);

  // 1. 按键组合反查（Combo Index）
  const normalizedCombo = normalizeShortcutQuery(q);
  const comboMatches: { app: SearchIndexApp; action: SearchIndexAction }[] = [];
  if (normalizedCombo && index.combos[normalizedCombo]) {
    for (const actionIdx of index.combos[normalizedCombo]!) {
      const action = index.actions[actionIdx];
      if (!action) continue;
      const app = appMap.get(action.a);
      if (!app) continue;
      comboMatches.push({ app, action });
      if (comboMatches.length >= limits.combos) break;
    }
  }

  const queryLower = q.toLowerCase();

  // 2. 软件索引（App Index）
  const scoredApps: { app: SearchIndexApp; score: number }[] = [];
  for (const app of index.apps) {
    const score = scoreAppMatch(app, queryLower);
    if (score > 0) scoredApps.push({ app, score });
  }
  scoredApps.sort((a, b) => b.score - a.score || b.app.entryCount - a.app.entryCount);
  const matchedApps = scoredApps.slice(0, limits.apps).map((x) => x.app);

  // 3. 操作索引（Action Index，支持 "Photoshop 反选" 多词拆解）
  const tokens = queryLower.split(/\s+/).filter(Boolean);
  const actionMatches: { app: SearchIndexApp; action: SearchIndexAction }[] = [];

  if (!normalizedCombo || comboMatches.length === 0) {
    for (const action of index.actions) {
      const app = appMap.get(action.a);
      if (!app) continue;

      const matchedAll = tokens.every((tok) => {
        if (
          matchesField(action.az, tok) ||
          matchesField(action.ae, tok) ||
          matchesField(action.sz, tok) ||
          matchesField(action.se, tok) ||
          matchesField(action.nz, tok) ||
          matchesField(action.ne, tok) ||
          matchesField(action.cz, tok) ||
          matchesField(action.ce, tok)
        ) {
          return true;
        }
        // 多词查询时允许其中某个词命中软件名/别名（如 "Photoshop 反选"）
        if (tokens.length > 1 && scoreAppMatch(app, tok) > 0) {
          return true;
        }
        return false;
      });

      if (matchedAll) {
        actionMatches.push({ app, action });
        if (actionMatches.length >= limits.actions) break;
      }
    }
  }

  return {
    normalizedCombo,
    apps: matchedApps,
    comboMatches,
    actionMatches,
  };
}
