import type { ThemeVariant } from "@mamekeynote/ui";

/**
 * 官网展示截图配置（阶段 B-2 将统一替换为本地 apps/web/public/screenshots/ 新版实机截图）。
 */
const LEGACY_PIC_BASE = "https://pic.nywerya.xyz/pic/%E6%B3%A8%E9%87%8A";

export interface PlatformScreenshotUrls {
  readonly desktopExport: string;
  readonly obsidianEmbed: string;
}

export function getPlatformScreenshots(
  themeVariant: ThemeVariant,
): PlatformScreenshotUrls {
  return {
    desktopExport: `${LEGACY_PIC_BASE}/mamekeynote_output_${themeVariant}.png`,
    obsidianEmbed: `${LEGACY_PIC_BASE}/mamekeynote_obsidian_${themeVariant}.png`,
  };
}
