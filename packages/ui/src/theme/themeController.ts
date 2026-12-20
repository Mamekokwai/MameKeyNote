import { deriveThemeTokens, getTypographyCssVariables } from "./derive.js";
import {
  COLOR_SCHEMES,
  type ColorScheme,
  type ThemeVariant,
  type ThemeVariantPreference,
} from "./presets.js";
import { GEOMETRY_TOKENS } from "./typography.js";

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
  return resolvedVariant;
}
