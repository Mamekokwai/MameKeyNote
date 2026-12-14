export type AppLocale = "auto" | "zh" | "en";
export type ResolvedLocale = "zh" | "en";

/**
 * 将用户语言偏好与系统/宿主语言标签解析为最终语言（zh 或 en）。
 */
export function resolveLocale(
  preference: AppLocale = "auto",
  systemLanguage?: string,
): ResolvedLocale {
  if (preference === "zh" || preference === "en") {
    return preference;
  }
  const lang = (systemLanguage ?? "").trim().toLowerCase();
  if (lang.startsWith("zh")) {
    return "zh";
  }
  return "en";
}
