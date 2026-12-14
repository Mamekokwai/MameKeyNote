import { createContext, useContext } from "react";
import {
  resolveLocale,
  type AppLocale,
  type ResolvedLocale,
} from "@mamekeynote/core";

/**
 * 读取当前宿主/浏览器语言（优先 Obsidian 的 localStorage.language，其次 navigator.language）。
 */
export function detectHostLanguage(): string {
  if (typeof window !== "undefined") {
    try {
      const obsidianLang = window.localStorage?.getItem("language");
      if (obsidianLang && obsidianLang.trim().length > 0) {
        return obsidianLang.trim();
      }
    } catch {
      // ignore storage errors
    }
  }
  if (typeof navigator !== "undefined" && typeof navigator.language === "string") {
    return navigator.language;
  }
  return "zh-CN";
}

export function getResolvedLocale(preference: AppLocale = "auto"): ResolvedLocale {
  return resolveLocale(preference, detectHostLanguage());
}

export const LocaleContext = createContext<ResolvedLocale>("zh");

export function useLocale(): ResolvedLocale {
  return useContext(LocaleContext);
}

/**
 * 轻量双语文案选择函数：保证所有界面文案均完整覆盖中文与英文。
 */
export function pickText(locale: ResolvedLocale, zh: string, en: string): string {
  return locale === "en" ? en : zh;
}
