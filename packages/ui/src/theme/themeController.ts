import { deriveThemeTokens, getTypographyCssVariables } from "./derive.js";
import {
  COLOR_SCHEMES,
  type ColorScheme,
  type ThemeVariant,
} from "./presets.js";
import { GEOMETRY_TOKENS } from "./typography.js";

const STORAGE_KEY = "mamekeynote.theme.v1";

export interface ThemePreferences {
  readonly variant: ThemeVariant;
  readonly scheme: ColorScheme;
}

export const DEFAULT_THEME_PREFERENCES: ThemePreferences = {
  variant: "light",
  scheme: "default",
};

export function loadThemePreferences(): ThemePreferences {
  if (typeof window === "undefined") return DEFAULT_THEME_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<ThemePreferences>;
    const variant: ThemeVariant = parsed.variant === "dark" ? "dark" : "light";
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

export function applyThemePreferences(
  prefs: ThemePreferences,
  targetElement?: HTMLElement | null,
): void {
  if (typeof document === "undefined") return;
  const root = targetElement ?? document.documentElement;
  root.dataset.theme = prefs.variant;
  root.style.colorScheme = prefs.variant;

  const colorTokens = deriveThemeTokens(prefs.variant, prefs.scheme);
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
}
