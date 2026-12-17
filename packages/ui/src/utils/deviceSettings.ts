import {
  clampListColumns,
  DEFAULT_LIST_COLUMNS,
  type AppLocale,
} from "@mamekeynote/core";

export type ExportImageScale = 1 | 2 | 3;
export type ExportImageTheme = "light" | "dark";
export type DefaultEmbedView = "keyboard-and-list" | "keyboard-only";

export interface FontSetting {
  readonly family: string;
  readonly sizePx: number;
}

/**
 * 设备级本地设置（按设备持久化在 localStorage，绝不写入随仓库同步的 data.json 或快捷键 JSON）。
 * 阶段 1 起即采用最终结构，阶段 4 无需迁移。
 */
export interface DeviceSettings {
  readonly locale: AppLocale;
  readonly dataDir: string;
  readonly defaultView: DefaultEmbedView;
  readonly compactMode: boolean;
  /** 紧凑列表：默认开启，按内容自适应宽度流式排布；关闭则按 listColumns 列对齐 */
  readonly compactList: boolean;
  /** 列对齐模式下的列表列数（1–6，默认 2） */
  readonly listColumns: number;
  readonly showNotes: boolean;
  /** 四字描述：键帽仅展示前 4 字（4字上2下2，3字上2下1，1-2字底部对齐）；关闭则保持原单行 */
  readonly fourCharMode: boolean;
  /** 键帽副符号（如 ! @ #）：默认隐藏，开启后统一以弱化灰色显示。 */
  readonly showSubLabels: boolean;
  readonly exportScale: ExportImageScale;
  readonly exportTheme: ExportImageTheme;
  readonly keyLabelFont: FontSetting;
  readonly keyActionFont: FontSetting;
  readonly listFont: FontSetting;
}

export const DEFAULT_DEVICE_SETTINGS: DeviceSettings = {
  locale: "auto",
  dataDir: "MameKeyNote",
  defaultView: "keyboard-and-list",
  compactMode: true,
  compactList: true,
  listColumns: DEFAULT_LIST_COLUMNS,
  showNotes: true,
  fourCharMode: false,
  showSubLabels: false,
  exportScale: 2,
  exportTheme: "light",
  keyLabelFont: { family: "", sizePx: 10 },
  keyActionFont: { family: "", sizePx: 11 },
  listFont: { family: "", sizePx: 12 },
};

function buildStorageKey(scopeId: string): string {
  return `mamekeynote.device-settings.v1:${scopeId || "default"}`;
}

function normalizeFont(
  input: Partial<FontSetting> | undefined,
  fallback: FontSetting,
): FontSetting {
  const family =
    typeof input?.family === "string" ? input.family.trim() : fallback.family;
  const rawSize = input?.sizePx;
  const sizePx =
    typeof rawSize === "number" && Number.isFinite(rawSize) && rawSize >= 8 && rawSize <= 32
      ? Math.round(rawSize)
      : fallback.sizePx;
  return { family, sizePx };
}

export function loadDeviceSettings(scopeId = "default"): DeviceSettings {
  if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
    return { ...DEFAULT_DEVICE_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(buildStorageKey(scopeId));
    if (!raw) return { ...DEFAULT_DEVICE_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<DeviceSettings>;
    return {
      locale:
        parsed.locale === "zh" || parsed.locale === "en" || parsed.locale === "auto"
          ? parsed.locale
          : DEFAULT_DEVICE_SETTINGS.locale,
      dataDir:
        typeof parsed.dataDir === "string" && parsed.dataDir.trim().length > 0
          ? parsed.dataDir.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "")
          : DEFAULT_DEVICE_SETTINGS.dataDir,
      defaultView:
        parsed.defaultView === "keyboard-only"
          ? "keyboard-only"
          : "keyboard-and-list",
      compactMode:
        typeof parsed.compactMode === "boolean"
          ? parsed.compactMode
          : DEFAULT_DEVICE_SETTINGS.compactMode,
      compactList:
        typeof parsed.compactList === "boolean"
          ? parsed.compactList
          : DEFAULT_DEVICE_SETTINGS.compactList,
      listColumns: clampListColumns(parsed.listColumns),
      showNotes:
        typeof parsed.showNotes === "boolean"
          ? parsed.showNotes
          : DEFAULT_DEVICE_SETTINGS.showNotes,
      fourCharMode:
        typeof parsed.fourCharMode === "boolean"
          ? parsed.fourCharMode
          : DEFAULT_DEVICE_SETTINGS.fourCharMode,
      showSubLabels:
        typeof parsed.showSubLabels === "boolean"
          ? parsed.showSubLabels
          : DEFAULT_DEVICE_SETTINGS.showSubLabels,
      exportScale:
        parsed.exportScale === 1 ||
        parsed.exportScale === 2 ||
        parsed.exportScale === 3
          ? parsed.exportScale
          : DEFAULT_DEVICE_SETTINGS.exportScale,
      exportTheme: parsed.exportTheme === "dark" ? "dark" : "light",
      keyLabelFont: normalizeFont(
        parsed.keyLabelFont,
        DEFAULT_DEVICE_SETTINGS.keyLabelFont,
      ),
      keyActionFont: normalizeFont(
        parsed.keyActionFont,
        DEFAULT_DEVICE_SETTINGS.keyActionFont,
      ),
      listFont: normalizeFont(parsed.listFont, DEFAULT_DEVICE_SETTINGS.listFont),
    };
  } catch {
    return { ...DEFAULT_DEVICE_SETTINGS };
  }
}

export function saveDeviceSettings(
  settings: DeviceSettings,
  scopeId = "default",
): void {
  if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(
      buildStorageKey(scopeId),
      JSON.stringify(settings),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function resetDeviceSettings(scopeId = "default"): DeviceSettings {
  const defaults = { ...DEFAULT_DEVICE_SETTINGS };
  saveDeviceSettings(defaults, scopeId);
  return defaults;
}
