/**
 * 尝试通过浏览器标准的 Local Font Access API (`window.queryLocalFonts`) 读取本机字体列表。
 * 在移动端或未授权/不支持的环境中静默返回空数组，由界面降级为手动输入字体名。
 */
export async function queryBrowserSystemFonts(): Promise<string[]> {
  if (typeof window === "undefined") return [];
  const win = window as unknown as {
    queryLocalFonts?: () => Promise<Array<{ family?: string }>>;
  };
  if (typeof win.queryLocalFonts !== "function") {
    return [];
  }
  try {
    const fonts = await win.queryLocalFonts();
    const families = new Set<string>();
    for (const f of fonts) {
      if (typeof f.family === "string" && f.family.trim().length > 0) {
        families.add(f.family.trim());
      }
    }
    return Array.from(families).sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
  } catch {
    return [];
  }
}
