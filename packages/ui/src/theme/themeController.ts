import { deriveThemeTokens, getTypographyCssVariables } from "./derive.js";
import {
  COLOR_SCHEMES,
  type ColorScheme,
  type ThemeVariant,
  type ThemeVariantPreference,
} from "./presets.js";
import { GEOMETRY_TOKENS } from "./typography.js";
import type { UiMotionPreference } from "../utils/deviceSettings.js";
import { setIconsStill } from "../utils/iconMotion.js";

const STORAGE_KEY = "mamekeynote.theme.v1";

export interface ThemePreferences {
  readonly variant: ThemeVariantPreference;
  readonly scheme: ColorScheme;
}

export const DEFAULT_THEME_PREFERENCES: ThemePreferences = {
  variant: "auto",
  scheme: "default",
};

export function resolveSystemThemeVariant(): ThemeVariant {
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function"
  ) {
    try {
      return window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  }
  return "light";
}

export function resolveThemeVariant(
  pref: ThemeVariantPreference,
): ThemeVariant {
  if (pref === "light" || pref === "dark") {
    return pref;
  }
  return resolveSystemThemeVariant();
}

export function subscribeSystemThemeChange(
  onChange: (resolved: ThemeVariant) => void,
): () => void {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return () => {};
  }
  let mq: MediaQueryList;
  try {
    mq = window.matchMedia("(prefers-color-scheme: dark)");
  } catch {
    return () => {};
  }
  const listener = (event: MediaQueryListEvent) => {
    onChange(event.matches ? "dark" : "light");
  };
  if (typeof mq.addEventListener === "function") {
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }
  return () => {};
}

export function loadThemePreferences(): ThemePreferences {
  if (typeof window === "undefined") return DEFAULT_THEME_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<ThemePreferences>;
    const variant: ThemeVariantPreference =
      parsed.variant === "dark" ||
      parsed.variant === "light" ||
      parsed.variant === "auto"
        ? parsed.variant
        : DEFAULT_THEME_PREFERENCES.variant;
    const scheme: ColorScheme =
      parsed.scheme && COLOR_SCHEMES.includes(parsed.scheme)
        ? parsed.scheme
        : "default";
    return { variant, scheme };
  } catch {
    return DEFAULT_THEME_PREFERENCES;
  }
}

export function saveThemePreferences(prefs: ThemePreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

const lastTypographyByTarget = new WeakMap<
  HTMLElement,
  GlobalUiTypographyOptions
>();

export function applyThemePreferences(
  prefs: ThemePreferences,
  targetElement?: HTMLElement | null,
): ThemeVariant {
  const resolvedVariant = resolveThemeVariant(prefs.variant);
  if (typeof document === "undefined") return resolvedVariant;
  const root = targetElement ?? document.documentElement;
  root.dataset.theme = resolvedVariant;
  root.style.colorScheme = resolvedVariant;

  const colorTokens = deriveThemeTokens(resolvedVariant, prefs.scheme);
  const typoTokens = getTypographyCssVariables();

  for (const [key, value] of Object.entries(typoTokens)) {
    root.style.setProperty(key, value);
  }
  for (const [key, value] of Object.entries(GEOMETRY_TOKENS)) {
    root.style.setProperty(key, value);
  }
  for (const key of Object.keys(colorTokens) as Array<keyof typeof colorTokens>) {
    root.style.setProperty(key, colorTokens[key]);
  }
  // 切换浅/深色或配色方案后保留用户已应用的全局字体、字号与缩放，防止被默认 typoTokens 覆盖。
  const savedTypography = lastTypographyByTarget.get(root);
  if (savedTypography) {
    applyGlobalUiTypography(savedTypography, root);
  }
  return resolvedVariant;
}

export interface GlobalUiTypographyOptions {
  readonly uiFontFamily?: string;
  readonly monoFontFamily?: string;
  readonly uiFontSize?: number;
  readonly uiScale?: number;
}

/**
 * 注入全局软件字体、基础字号（11–18px，基准 13px）与界面缩放（80–150%）CSS 变量（对齐 Argus 外观引擎）。
 */
export function applyGlobalUiTypography(
  options?: GlobalUiTypographyOptions,
  targetElement?: HTMLElement | null,
): void {
  if (typeof document === "undefined") return;
  const root = targetElement ?? document.documentElement;
  if (options) {
    lastTypographyByTarget.set(root, { ...options });
  }
  const basePx =
    typeof options?.uiFontSize === "number" && Number.isFinite(options.uiFontSize)
      ? Math.min(18, Math.max(11, Math.round(options.uiFontSize)))
      : 13;
  const scalePct =
    typeof options?.uiScale === "number" && Number.isFinite(options.uiScale)
      ? Math.min(150, Math.max(80, Math.round(options.uiScale)))
      : 100;
  const scaleRatio = scalePct / 100;
  const ratio = (basePx / 13) * scaleRatio;

  const roundPx = (px: number) => `${Math.round(px * 10) / 10}px`;

  const rawSans = options?.uiFontFamily?.trim() ?? "";
  const rawMono = options?.monoFontFamily?.trim() ?? "";
  const defaultSans =
    '"Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", "PingFang SC", "IBM Plex Sans", system-ui, -apple-system, sans-serif';
  const defaultMono =
    '"Cascadia Mono", "IBM Plex Mono", "JetBrains Mono", "SFMono-Regular", Consolas, monospace';

  const quoteFont = (family: string, fallback: string) => {
    if (!family) return fallback;
    const safe = family.replace(/^["']+|["']+$/g, "").replace(/"/g, "");
    return safe ? `"${safe}", ${fallback}` : fallback;
  };

  root.style.setProperty("--qp-font-sans", quoteFont(rawSans, defaultSans));
  root.style.setProperty("--qp-font-mono", quoteFont(rawMono, defaultMono));
  root.style.setProperty("--qp-ui-scale", String(scaleRatio));
  root.style.setProperty("--qp-ui-font-size", roundPx(basePx * scaleRatio));

  root.style.setProperty("--qp-font-size-page-title", roundPx(18 * ratio));
  root.style.setProperty("--qp-line-height-page-title", roundPx(24 * ratio));
  root.style.setProperty("--qp-font-size-section-title", roundPx(15.5 * ratio));
  root.style.setProperty("--qp-line-height-section-title", roundPx(21.5 * ratio));
  root.style.setProperty("--qp-font-size-group-title", roundPx(14.5 * ratio));
  root.style.setProperty("--qp-line-height-group-title", roundPx(19.5 * ratio));
  root.style.setProperty("--qp-font-size-body", roundPx(13.5 * ratio));
  root.style.setProperty("--qp-line-height-body", roundPx(19.5 * ratio));
  root.style.setProperty("--qp-font-size-caption", roundPx(12 * ratio));
  root.style.setProperty("--qp-line-height-caption", roundPx(17.5 * ratio));
  root.style.setProperty("--qp-font-size-compact", roundPx(10.5 * ratio));
  root.style.setProperty("--qp-line-height-compact", roundPx(14.5 * ratio));
}

/** 解析当前是否应启用界面动画（auto 跟随系统 prefers-reduced-motion）。 */
export function resolveUiMotionEnabled(pref: UiMotionPreference = "auto"): boolean {
  if (pref === "on") return true;
  if (pref === "off") return false;
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    try {
      return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return true;
    }
  }
  return true;
}

/** 将界面动画开关写入根元素 `data-motion="on"|"off"` 并同步图标微动效引擎。 */
export function applyUiMotionPreference(
  pref: UiMotionPreference = "auto",
  targetElement?: HTMLElement | null,
): boolean {
  const enabled = resolveUiMotionEnabled(pref);
  setIconsStill(!enabled);
  if (typeof document !== "undefined") {
    const root = targetElement ?? document.documentElement;
    root.dataset.motion = enabled ? "on" : "off";
  }
  return enabled;
}
