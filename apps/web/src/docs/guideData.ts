import type { ResolvedLocale } from "@mamekeynote/core";
import zh01 from "../../../../docs/guide/zh/01-getting-started.md?raw";
import zh02 from "../../../../docs/guide/zh/02-layouts-and-layers.md?raw";
import zh03 from "../../../../docs/guide/zh/03-keycap-grid-and-export.md?raw";
import zh04 from "../../../../docs/guide/zh/04-obsidian-plugin.md?raw";
import zh05 from "../../../../docs/guide/zh/05-store-practice-and-faq.md?raw";
import en01 from "../../../../docs/guide/en/01-getting-started.md?raw";
import en02 from "../../../../docs/guide/en/02-layouts-and-layers.md?raw";
import en03 from "../../../../docs/guide/en/03-keycap-grid-and-export.md?raw";
import en04 from "../../../../docs/guide/en/04-obsidian-plugin.md?raw";
import en05 from "../../../../docs/guide/en/05-store-practice-and-faq.md?raw";

export type GuideSlug =
  | "01-getting-started"
  | "02-layouts-and-layers"
  | "03-keycap-grid-and-export"
  | "04-obsidian-plugin"
  | "05-store-practice-and-faq";

export interface GuideDocEntry {
  readonly slug: GuideSlug;
  readonly order: string;
  readonly title: Readonly<Record<ResolvedLocale, string>>;
  readonly content: Readonly<Record<ResolvedLocale, string>>;
}

export const DEFAULT_GUIDE_SLUG: GuideSlug = "01-getting-started";

export const GUIDE_DOCS: readonly GuideDocEntry[] = [
  {
    slug: "01-getting-started",
    order: "01",
    title: {
      zh: "快速上手与数据管理",
      en: "Getting Started & Data",
    },
    content: { zh: zh01, en: en01 },
  },
  {
    slug: "02-layouts-and-layers",
    order: "02",
    title: {
      zh: "自定义配列与 QMK/VIA 多层",
      en: "Layouts & QMK/VIA Layers",
    },
    content: { zh: zh02, en: en02 },
  },
  {
    slug: "03-keycap-grid-and-export",
    order: "03",
    title: {
      zh: "键帽网格排版与纯净导出",
      en: "Keycap Grid & Export",
    },
    content: { zh: zh03, en: en03 },
  },
  {
    slug: "04-obsidian-plugin",
    order: "04",
    title: {
      zh: "Obsidian 插件与代码块",
      en: "Obsidian Plugin & Blocks",
    },
    content: { zh: zh04, en: en04 },
  },
  {
    slug: "05-store-practice-and-faq",
    order: "05",
    title: {
      zh: "商店、练习模式与常见问题",
      en: "Store, Practice & FAQ",
    },
    content: { zh: zh05, en: en05 },
  },
] as const;

const VALID_SLUGS = new Set<string>(GUIDE_DOCS.map((d) => d.slug));

export function isValidGuideSlug(slug: string): slug is GuideSlug {
  return VALID_SLUGS.has(slug);
}

export function getGuideDoc(slug: string | null | undefined): GuideDocEntry {
  if (slug && isValidGuideSlug(slug)) {
    const found = GUIDE_DOCS.find((d) => d.slug === slug);
    if (found) return found;
  }
  return GUIDE_DOCS[0]!;
}

/**
 * 将文档内部的相对 Markdown 链接（如 ./02-layouts-and-layers.md）映射为站内指南 slug。
 * 非站内文档链接返回 null。
 */
export function resolveGuideSlugFromHref(href: string): GuideSlug | null {
  const cleaned = href.trim().split("#")[0]?.split("?")[0] ?? "";
  if (!cleaned || /^(https?:|mailto:)/i.test(cleaned)) {
    return null;
  }
  const match = cleaned.match(/([^/]+?)(?:\.md)?$/i);
  if (!match) return null;
  const candidate = match[1]!;
  return isValidGuideSlug(candidate) ? candidate : null;
}
