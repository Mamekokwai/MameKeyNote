import type { ThemeVariant } from "@mamekeynote/ui";

/**
 * 官网展示截图配置（统一指向本地 apps/web/public/screenshots/ 静态资产，零外部图床依赖）。
 */
export interface PlatformScreenshotUrls {
  readonly desktopExport: string;
  readonly obsidianEmbed: string;
}

export function getPlatformScreenshots(
  themeVariant: ThemeVariant,
): PlatformScreenshotUrls {
  return {
    desktopExport: `/screenshots/desktop-workbench-${themeVariant}.png`,
    obsidianEmbed: `/screenshots/obsidian-embed-${themeVariant}.png`,
  };
}
