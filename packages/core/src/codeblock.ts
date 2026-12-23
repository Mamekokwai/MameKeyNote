import { parseCustomLayoutJson, toSerializableCustomLayout } from "./kle.js";
import { isModifier, normalizeModifiers } from "./modifiers.js";
import {
  KeymapValidationError,
  type KeyboardLayout,
  type Keymap,
  type Modifier,
} from "./types.js";
import { serializeKeymap, validateKeymap } from "./validation.js";

export const CODEBLOCK_LANGUAGE = "mamehotkey";

export interface ReferenceCodeBlock {
  readonly kind: "reference";
  readonly file: string;
  /** undefined 表示显示全部层；[] 表示仅显示默认层；['Ctrl'] 等表示指定修饰键层 */
  readonly layer?: Modifier[];
}

export interface InlineCodeBlock {
  readonly kind: "inline";
  readonly keymap: Keymap;
  readonly layer?: Modifier[];
  readonly customLayout?: KeyboardLayout;
}

export type ParsedCodeBlock = ReferenceCodeBlock | InlineCodeBlock;

export class CodeBlockParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CodeBlockParseError";
  }
}

const VALID_REF_EXT = /\.(?:json|mamekey)$/i;

/**
 * 校验并规范化 Obsidian 仓库内相对路径（统一使用 / 分隔符，支持 .json 与 .mamekey）。
 */
export function normalizeVaultRelativePath(rawPath: string): string {
  const normalized = rawPath.trim().replace(/\\/g, "/");
  if (normalized.length === 0) {
    throw new CodeBlockParseError("引用路径 file 不能为空");
  }
  if (normalized.startsWith("/") || /^[A-Za-z]:\//.test(normalized)) {
    throw new CodeBlockParseError(
      `file 必须是 Obsidian 仓库内的相对路径，不能使用绝对路径：${rawPath}`,
    );
  }
  const segments = normalized.split("/");
  if (segments.some((seg) => seg === ".." || seg === "" || seg === ".")) {
    throw new CodeBlockParseError(
      `file 路径包含非法片段（不支持 .. 或空路径段）：${rawPath}`,
    );
  }
  if (!VALID_REF_EXT.test(normalized)) {
    throw new CodeBlockParseError(
      `file 仅支持 .json 或 .mamekey 文件：${rawPath}`,
    );
  }
  return normalized;
}

/**
 * 解析 layer 字符串（例如 "Ctrl+Shift"、"Ctrl + Alt"、"默认"、"default"、""）。
 */
export function parseLayerSpec(rawLayer: string): Modifier[] {
  const trimmed = rawLayer.trim();
  if (
    trimmed.length === 0 ||
    trimmed === "默认" ||
    trimmed === "默认层" ||
    trimmed.toLowerCase() === "default" ||
    trimmed.toLowerCase() === "base"
  ) {
    return [];
  }

  const parts = trimmed
    .split("+")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    return [];
  }

  const mods: Modifier[] = [];
  for (const part of parts) {
    const matched = (["Ctrl", "Shift", "Alt", "Meta"] as const).find(
      (m) => m.toLowerCase() === part.toLowerCase(),
    );
    if (matched) {
      mods.push(matched);
    } else if (isModifier(part)) {
      mods.push(part);
    } else {
      throw new CodeBlockParseError(
        `layer 包含无效的修饰键「${part}」`,
      );
    }
  }
  return normalizeModifiers(mods);
}

function parseViewLayerArray(raw: unknown): Modifier[] {
  if (!Array.isArray(raw)) {
    throw new CodeBlockParseError("view.layer 必须是修饰键数组");
  }
  const mods: Modifier[] = [];
  for (const item of raw) {
    if (!isModifier(item)) {
      throw new CodeBlockParseError(
        `view.layer 包含无效修饰键：${String(item)}`,
      );
    }
    mods.push(item);
  }
  return normalizeModifiers(mods);
}

/**
 * 解析 mamehotkey 代码块正文（不含外部反引号围栏），自动识别内嵌 JSON 或引用写法。
 */
export function parseCodeBlockContent(rawContent: string): ParsedCodeBlock {
  const trimmed = rawContent.trim();
  if (trimmed.length === 0) {
    throw new CodeBlockParseError("代码块内容为空");
  }

  // 内嵌写法：以 { 开头，解析为 JSON Keymap（可带可选 view.layer）
  if (trimmed.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new CodeBlockParseError(`内嵌 JSON 解析失败：${detail}`);
    }

    let keymap: Keymap;
    try {
      const keymapInput =
        typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
          ? (() => {
              const copy: Record<string, unknown> = {
                ...(parsed as Record<string, unknown>),
              };
              delete copy["view"];
              delete copy["customLayout"];
              return copy;
            })()
          : parsed;
      keymap = validateKeymap(keymapInput);
    } catch (error) {
      if (error instanceof KeymapValidationError) {
        throw new CodeBlockParseError(error.message);
      }
      throw error;
    }

    let layer: Modifier[] | undefined;
    const record = parsed as Record<string, unknown>;
    if ("view" in record && record["view"] !== undefined) {
      const view = record["view"];
      if (typeof view !== "object" || view === null || Array.isArray(view)) {
        throw new CodeBlockParseError("view 字段必须是对象");
      }
      const viewRecord = view as Record<string, unknown>;
      if ("layer" in viewRecord && viewRecord["layer"] !== undefined) {
        layer = parseViewLayerArray(viewRecord["layer"]);
      }
    }

    let customLayout: KeyboardLayout | undefined;
    if ("customLayout" in record && record["customLayout"] !== undefined) {
      try {
        customLayout = parseCustomLayoutJson(
          JSON.stringify(record["customLayout"]),
        );
      } catch {
        // 自定义配列损坏时忽略，交由上层自动回退 ANSI 87 并提示
      }
    }

    return {
      kind: "inline",
      keymap,
      layer,
      customLayout,
    };
  }

  // 引用写法：key: value 行格式
  const lines = trimmed.split(/\r?\n/);
  let fileValue: string | undefined;
  let layerValue: Modifier[] | undefined;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith("#")) {
      continue;
    }
    const colonIdx = line.indexOf(":");
    if (colonIdx <= 0) {
      throw new CodeBlockParseError(
        `无法解析配置行「${line}」，请使用 key: value 格式（如 file: 快捷键/SolidWorks.json）`,
      );
    }
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    if (key === "file") {
      fileValue = normalizeVaultRelativePath(val);
    } else if (key === "layer") {
      layerValue = parseLayerSpec(val);
    } else {
      throw new CodeBlockParseError(
        `不支持的配置项「${key}」，仅支持 file 与 layer`,
      );
    }
  }

  if (!fileValue) {
    throw new CodeBlockParseError("引用写法缺少必填字段 file");
  }

  return {
    kind: "reference",
    file: fileValue,
    layer: layerValue,
  };
}

/**
 * 用反引号围栏包裹正文；若正文中包含连续反引号（如 ```），自动加长外层围栏长度防止截断。
 */
export function wrapCodeFence(
  body: string,
  language: string = CODEBLOCK_LANGUAGE,
): string {
  let maxBacktickRun = 0;
  const matches = body.match(/`+/g);
  if (matches) {
    for (const run of matches) {
      if (run.length > maxBacktickRun) {
        maxBacktickRun = run.length;
      }
    }
  }
  const fence = "`".repeat(Math.max(3, maxBacktickRun + 1));
  const cleanBody = body.replace(/\r\n/g, "\n").replace(/\n+$/, "");
  return `${fence}${language}\n${cleanBody}\n${fence}`;
}

export function generateReferenceCodeBlock(options: {
  file: string;
  layer?: readonly Modifier[];
}): string {
  const safePath = normalizeVaultRelativePath(options.file);
  const lines = [`file: ${safePath}`];
  if (options.layer !== undefined) {
    const normalized = normalizeModifiers(options.layer);
    lines.push(
      `layer: ${normalized.length === 0 ? "默认" : normalized.join("+")}`,
    );
  }
  return wrapCodeFence(lines.join("\n"));
}

export function generateInlineCodeBlock(
  keymap: Keymap,
  options: {
    layer?: readonly Modifier[];
    customLayout?: KeyboardLayout;
  } = {},
): string {
  const validated = validateKeymap(keymap);
  const needsCustomLayout =
    options.customLayout !== undefined &&
    options.customLayout.id === validated.layout &&
    options.customLayout.id !== "ansi-87";

  if (options.layer === undefined && !needsCustomLayout) {
    return wrapCodeFence(serializeKeymap(validated));
  }
  const payload: Record<string, unknown> = { ...validated };
  if (options.layer !== undefined) {
    payload["view"] = {
      layer: normalizeModifiers(options.layer),
    };
  }
  if (needsCustomLayout && options.customLayout) {
    payload["customLayout"] = toSerializableCustomLayout(options.customLayout);
  }
  return wrapCodeFence(JSON.stringify(payload, null, 2));
}

export interface NoteDocumentInput {
  readonly path: string;
  readonly content: string;
}

interface CodeBlockRange {
  readonly openLineIdx: number;
  readonly closeLineIdx: number;
  readonly bodyLines: readonly string[];
  readonly quotePrefix: string;
}

function stripQuotePrefix(line: string, quotePrefix: string): string {
  if (!quotePrefix) return line;
  if (line.startsWith(quotePrefix)) {
    return line.slice(quotePrefix.length);
  }
  // 容忍 callout 内省略末尾空格的 `>` 行
  const trimmedPrefix = quotePrefix.trimEnd();
  if (trimmedPrefix && line.startsWith(trimmedPrefix)) {
    return line.slice(trimmedPrefix.length).replace(/^\s?/, "");
  }
  return line;
}

function findMameHotkeyBlocks(lines: readonly string[]): CodeBlockRange[] {
  const ranges: CodeBlockRange[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const openMatch = line.match(/^(\s*(?:>\s*)*)(`{3,}|~{3,})([^\r\n]*)$/);
    if (!openMatch) {
      i += 1;
      continue;
    }

    const quotePrefix = openMatch[1] ?? "";
    const fence = openMatch[2]!;
    const fenceChar = fence[0]!;
    const fenceLen = fence.length;
    const info = (openMatch[3] ?? "").trim();

    // 围栏信息字符串若在反引号围栏中包含反引号，按 CommonMark 不视为合法围栏开启
    if (fenceChar === "`" && info.includes("`")) {
      i += 1;
      continue;
    }

    const isMameHotkey = /^mamehotkey$/i.test(info);
    let closeIdx = -1;
    for (let j = i + 1; j < lines.length; j += 1) {
      const candidate = stripQuotePrefix(lines[j] ?? "", quotePrefix);
      const closeMatch = candidate.match(/^\s*(`{3,}|~{3,})\s*$/);
      if (
        closeMatch &&
        closeMatch[1]![0] === fenceChar &&
        closeMatch[1]!.length >= fenceLen
      ) {
        closeIdx = j;
        break;
      }
    }

    if (closeIdx === -1) {
      // 未闭合的外层代码块延续至文末，跳过其内部所有行（避免误扫示例块）
      break;
    }

    if (isMameHotkey) {
      const bodyLines = lines
        .slice(i + 1, closeIdx)
        .map((raw) => stripQuotePrefix(raw, quotePrefix));
      ranges.push({
        openLineIdx: i,
        closeLineIdx: closeIdx,
        bodyLines,
        quotePrefix,
      });
    }

    // 无论是否为 mamehotkey，都直接跳到闭合行之后（自动跳过 ````markdown 等外层示例块）
    i = closeIdx + 1;
  }

  return ranges;
}

function isSameVaultPath(a: string, b: string): boolean {
  return a.replace(/\\/g, "/").toLowerCase() === b.replace(/\\/g, "/").toLowerCase();
}

/**
 * 扫描笔记内容，返回所有在 mamehotkey 引用块中引用了 targetFilePath 的笔记路径列表。
 */
export function findReferencingNotes(
  targetFilePath: string,
  notes: readonly NoteDocumentInput[],
): string[] {
  const normalizedTarget = normalizeVaultRelativePath(targetFilePath);
  const matchedPaths: string[] = [];

  for (const note of notes) {
    const lines = note.content.split(/\r?\n/);
    const blocks = findMameHotkeyBlocks(lines);
    let referenced = false;

    for (const block of blocks) {
      try {
        const parsed = parseCodeBlockContent(block.bodyLines.join("\n"));
        if (
          parsed.kind === "reference" &&
          isSameVaultPath(parsed.file, normalizedTarget)
        ) {
          referenced = true;
          break;
        }
      } catch {
        // 忽略损坏块，不干扰扫描
      }
    }

    if (referenced) {
      matchedPaths.push(note.path);
    }
  }

  return matchedPaths;
}

/**
 * 仅替换 Markdown 中引用 oldFilePath 的 mamehotkey 代码块的 `file:` 行，
 * 完整保留笔记其余内容、layer 行、注释与原有换行风格。
 */
export function rewriteCodeBlockFileReferences(
  markdown: string,
  oldFilePath: string,
  newFilePath: string,
): { readonly content: string; readonly replacedCount: number } {
  const normalizedOld = normalizeVaultRelativePath(oldFilePath);
  const normalizedNew = normalizeVaultRelativePath(newFilePath);
  const lineEnding = markdown.includes("\r\n") ? "\r\n" : "\n";
  const lines = markdown.split(/\r?\n/);
  const blocks = findMameHotkeyBlocks(lines);
  let replacedCount = 0;

  for (const block of blocks) {
    let parsed: ParsedCodeBlock;
    try {
      parsed = parseCodeBlockContent(block.bodyLines.join("\n"));
    } catch {
      continue;
    }
    if (
      parsed.kind !== "reference" ||
      !isSameVaultPath(parsed.file, normalizedOld)
    ) {
      continue;
    }

    for (let idx = block.openLineIdx + 1; idx < block.closeLineIdx; idx += 1) {
      const current = lines[idx] ?? "";
      const fileLineMatch = current.match(
        /^(\s*(?:>\s*)*\s*file\s*:\s*)(.*)$/i,
      );
      if (fileLineMatch) {
        lines[idx] = `${fileLineMatch[1]}${normalizedNew}`;
        replacedCount += 1;
        break;
      }
    }
  }

  return {
    content: replacedCount > 0 ? lines.join(lineEnding) : markdown,
    replacedCount,
  };
}
