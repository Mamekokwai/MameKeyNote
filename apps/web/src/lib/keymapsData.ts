import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  formatKeyCodeSymbol,
  formatModifierLabel,
  type Binding,
  type Keymap,
  type Modifier,
  type ResolvedLocale,
  type StoreCategory,
  type StoreIndexEntry,
  type StoreKeymapMeta,
} from "@mamekeynote/core";

function resolveDataDir(): string {
  const candidates = [
    path.resolve(process.cwd(), "src/data/keymaps"),
    path.resolve(process.cwd(), "apps/web/src/data/keymaps"),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../data/keymaps"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "index.json"))) return dir;
  }
  throw new Error(
    `[keymapsData] 找不到已同步的 keymaps 数据目录，请先运行 pnpm --filter @mamekeynote/web sync:keymaps`,
  );
}

const DATA_DIR = resolveDataDir();

export interface WebKeymapIndexFile {
  readonly schemaVersion: string;
  readonly generatedAt: string;
  readonly keymaps: readonly StoreIndexEntry[];
}

export interface WebKeymapDocFile extends Keymap {
  readonly meta: StoreKeymapMeta;
}

export interface WebSyncManifest {
  readonly source: string;
  readonly pinnedRef: string;
  readonly generatedAt: string;
  readonly count: number;
  readonly actionCount: number;
  readonly indexSha256: string;
}

export interface WebCategoryMeta {
  readonly id: StoreCategory;
  readonly zh: string;
  readonly en: string;
  readonly descZh: string;
  readonly descEn: string;
}

export const WEB_CATEGORIES: readonly WebCategoryMeta[] = [
  {
    id: "video",
    zh: "视频剪辑",
    en: "Video & Post",
    descZh: "Premiere Pro、DaVinci Resolve、After Effects、剪映、Final Cut Pro 等",
    descEn: "Premiere Pro, DaVinci Resolve, After Effects, CapCut, Final Cut Pro & more",
  },
  {
    id: "design",
    zh: "平面设计",
    en: "Design & UI",
    descZh: "Photoshop、Figma、Illustrator、Affinity、Clip Studio Paint 等",
    descEn: "Photoshop, Figma, Illustrator, Affinity, Clip Studio Paint & more",
  },
  {
    id: "3d-cad",
    zh: "3D / CAD",
    en: "3D & CAD",
    descZh: "Blender、AutoCAD、Cinema 4D、Maya、SolidWorks、Unreal、Unity 等",
    descEn: "Blender, AutoCAD, Cinema 4D, Maya, SolidWorks, Unreal, Unity & more",
  },
  {
    id: "dev",
    zh: "开发工具",
    en: "Developer Tools",
    descZh: "VS Code、Cursor、IntelliJ IDEA、Vim/Neovim、Xcode、终端与数据库工具",
    descEn: "VS Code, Cursor, IntelliJ IDEA, Vim/Neovim, Xcode, terminals & DB tools",
  },
  {
    id: "notes",
    zh: "笔记知识",
    en: "Notes & PKM",
    descZh: "Obsidian、Notion、Logseq、飞书文档、Typora、Anki、Zotero 等",
    descEn: "Obsidian, Notion, Logseq, Feishu Docs, Typora, Anki, Zotero & more",
  },
  {
    id: "office",
    zh: "办公软件",
    en: "Office & Docs",
    descZh: "Excel、Word、PowerPoint、WPS、Google Docs、Keynote 等",
    descEn: "Excel, Word, PowerPoint, WPS, Google Docs, Keynote & more",
  },
  {
    id: "audio",
    zh: "音频制作",
    en: "Audio & DAW",
    descZh: "Ableton Live、FL Studio、Logic Pro、Cubase、REAPER、Pro Tools 等",
    descEn: "Ableton Live, FL Studio, Logic Pro, Cubase, REAPER, Pro Tools & more",
  },
  {
    id: "other",
    zh: "系统与效率",
    en: "OS & Utilities",
    descZh: "Windows 11、macOS、Chrome、Firefox、Slack、Discord、Zoom 等",
    descEn: "Windows 11, macOS, Chrome, Firefox, Slack, Discord, Zoom & more",
  },
];

export const POPULAR_APP_IDS: readonly string[] = [
  "photoshop",
  "premiere-pro-2022",
  "blender-4",
  "vscode",
  "figma",
  "davinci-resolve",
  "obsidian",
  "after-effects",
  "excel",
  "intellij-idea",
  "notion",
  "autocad",
];

let cachedIndex: WebKeymapIndexFile | null = null;
let cachedManifest: WebSyncManifest | null = null;
const cachedDocs = new Map<string, WebKeymapDocFile>();

export function getKeymapIndex(): WebKeymapIndexFile {
  if (!cachedIndex) {
    const raw = fs.readFileSync(path.join(DATA_DIR, "index.json"), "utf8");
    cachedIndex = JSON.parse(raw) as WebKeymapIndexFile;
  }
  return cachedIndex;
}

export function getSyncManifest(): WebSyncManifest {
  if (!cachedManifest) {
    const raw = fs.readFileSync(path.join(DATA_DIR, "manifest.json"), "utf8");
    cachedManifest = JSON.parse(raw) as WebSyncManifest;
  }
  return cachedManifest;
}

export function getKeymapDoc(id: string): WebKeymapDocFile {
  const hit = cachedDocs.get(id);
  if (hit) return hit;
  const raw = fs.readFileSync(path.join(DATA_DIR, "docs", `${id}.json`), "utf8");
  const parsed = JSON.parse(raw) as WebKeymapDocFile;
  cachedDocs.set(id, parsed);
  return parsed;
}

export function getCategoryMeta(id: StoreCategory): WebCategoryMeta {
  return (
    WEB_CATEGORIES.find((c) => c.id === id) ?? {
      id,
      zh: id,
      en: id,
      descZh: "",
      descEn: "",
    }
  );
}

export interface LocalizedTextResult {
  readonly text: string;
  readonly isFallback: boolean;
}

/**
 * 显式语言回退策略：
 * 1. 优先返回目标语种文案；
 * 2. 目标语种缺失时回退到原始语种并标记 isFallback = true，绝不丢失条目或伪造翻译。
 */
export function resolveLocalizedText(
  zh: string | undefined,
  en: string | undefined,
  locale: ResolvedLocale,
): LocalizedTextResult {
  const cleanZh = zh?.trim() ?? "";
  const cleanEn = en?.trim() ?? "";
  if (locale === "en") {
    if (cleanEn) return { text: cleanEn, isFallback: false };
    return { text: cleanZh, isFallback: Boolean(cleanZh) };
  }
  if (cleanZh) return { text: cleanZh, isFallback: false };
  return { text: cleanEn, isFallback: Boolean(cleanEn) };
}

export function resolveBindingText(
  binding: Binding,
  locale: ResolvedLocale,
): {
  action: LocalizedTextResult;
  note: LocalizedTextResult;
} {
  const zhAction = binding.i18n?.zh?.action || binding.action;
  const enAction = binding.i18n?.en?.action;
  const zhNote = binding.i18n?.zh?.note || binding.note;
  const enNote = binding.i18n?.en?.note;
  return {
    action: resolveLocalizedText(zhAction, enAction, locale),
    note: resolveLocalizedText(zhNote, enNote, locale),
  };
}

export function resolveBindingCategoryLabel(
  doc: WebKeymapDocFile,
  category: string,
  locale: ResolvedLocale,
): LocalizedTextResult {
  const label = doc.categoryLabels?.[category];
  return resolveLocalizedText(label?.zh || category, label?.en, locale);
}

export function getEffectiveModsForPlatform(
  mods: readonly Modifier[],
  code: string,
  platform: "win" | "mac",
  macEquivalents?: readonly string[],
): Modifier[] {
  if (platform !== "mac") return [...mods];
  const key = `${mods.join("+")}::${code}`;
  if (macEquivalents?.includes(key) && mods.includes("Ctrl")) {
    return mods.map((m) => (m === "Ctrl" ? "Meta" : m));
  }
  return [...mods];
}

export function formatShortcutTokens(
  mods: readonly Modifier[],
  code: string,
  platform: "win" | "mac",
  macEquivalents?: readonly string[],
): string[] {
  const effMods = getEffectiveModsForPlatform(mods, code, platform, macEquivalents);
  const modTokens = effMods.map((m) =>
    platform === "mac" && m === "Meta"
      ? "⌘"
      : platform === "mac" && m === "Alt"
        ? "⌥"
        : formatModifierLabel(m),
  );
  return [...modTokens, formatKeyCodeSymbol(code)];
}

export function getAppUrl(id: string, locale: ResolvedLocale): string {
  return locale === "en" ? `/en/apps/${id}/` : `/apps/${id}/`;
}

export function getAppsIndexUrl(locale: ResolvedLocale, category?: string): string {
  const base = locale === "en" ? "/en/apps/" : "/apps/";
  return category ? `${base}?category=${encodeURIComponent(category)}` : base;
}
