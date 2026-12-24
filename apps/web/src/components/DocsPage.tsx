import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Globe,
  Keyboard,
  Moon,
  Sun,
} from "lucide-react";
import {
  PROJECT_REPOSITORY_URL,
  WEBSITE_DOMAIN,
  type ResolvedLocale,
} from "@mamekeynote/core";
import {
  APP_VERSION,
  pickText,
  QuietBadge,
  QuietButton,
  type ThemeVariant,
} from "@mamekeynote/ui";
import {
  getGuideDoc,
  GUIDE_DOCS,
  type GuideSlug,
} from "../docs/guideData.js";
import { MarkdownRenderer } from "./MarkdownRenderer.js";

export interface DocsPageProps {
  readonly slug: GuideSlug;
  readonly locale: ResolvedLocale;
  readonly themeVariant: ThemeVariant;
  readonly onSelectDoc: (slug: GuideSlug) => void;
  readonly onToggleLocale: () => void;
  readonly onToggleTheme: () => void;
  readonly onBackHome: () => void;
  readonly onOpenEditor: () => void;
}

export function DocsPage({
  slug,
  locale,
  themeVariant,
  onSelectDoc,
  onToggleLocale,
  onToggleTheme,
  onBackHome,
  onOpenEditor,
}: DocsPageProps) {
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const activeDoc = getGuideDoc(slug);
  const currentIdx = GUIDE_DOCS.findIndex((d) => d.slug === activeDoc.slug);
  const prevDoc = currentIdx > 0 ? GUIDE_DOCS[currentIdx - 1] : null;
  const nextDoc =
    currentIdx >= 0 && currentIdx < GUIDE_DOCS.length - 1
      ? GUIDE_DOCS[currentIdx + 1]
      : null;

  return (
    <div className="mkn-web-shell flex flex-col" data-theme={themeVariant}>
      {/* Sticky Top Header */}
      <header className="mkn-web-nav">
        <div className="mkn-web-container flex h-13 items-center justify-between gap-2 sm:gap-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={onBackHome}
              className="flex min-w-0 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left"
              style={{ color: "var(--qp-text-primary)" }}
            >
              <img
                src="/mamekeynote-icon.svg"
                alt="MameKeyNote"
                className="h-7 w-7 shrink-0 rounded-md"
                draggable={false}
              />
              <span className="truncate text-sm font-bold tracking-tight">
                MameKeyNote
              </span>
            </button>
            <span className="hidden sm:inline-flex">
              <QuietBadge tone="neutral">v{APP_VERSION}</QuietBadge>
            </span>
            <span
              className="hidden text-xs sm:inline"
              style={{ color: "var(--qp-text-tertiary)" }}
            >
              / {t("使用指南", "Docs")}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <span className="hidden sm:inline-flex">
              <QuietButton
                size="sm"
                variant="ghost"
                icon={<ArrowLeft size={13} />}
                onClick={onBackHome}
              >
                {t("首页", "Home")}
              </QuietButton>
            </span>
            <QuietButton
              size="sm"
              variant="ghost"
              icon={<Globe size={13} />}
              onClick={onToggleLocale}
              aria-label={t("切换语言", "Switch language")}
            >
              {locale === "zh" ? "EN" : "中文"}
            </QuietButton>
            <QuietButton
              size="sm"
              variant="ghost"
              onClick={onToggleTheme}
              aria-label={t("切换深浅色主题", "Toggle light or dark theme")}
            >
              {themeVariant === "light" ? (
                <Moon size={14} aria-hidden="true" />
              ) : (
                <Sun size={14} aria-hidden="true" />
              )}
            </QuietButton>
            <QuietButton size="sm" variant="primary" onClick={onOpenEditor}>
              <span className="hidden sm:inline">
                {t("在线编辑器", "Online Editor")}
              </span>
              <span className="sm:hidden">
                {t("编辑器", "Editor")}
              </span>
              <ArrowRight size={13} aria-hidden="true" />
            </QuietButton>
          </div>
        </div>
      </header>

      <main className="mkn-web-container flex flex-1 flex-col gap-6 py-8 md:flex-row md:items-start">
        {/* Narrow Screen Doc Selector */}
        <div className="md:hidden">
          <label
            htmlFor="mkn-docs-mobile-select"
            className="qp-caption mb-1.5 flex items-center gap-1.5 font-medium"
          >
            <BookOpen size={13} aria-hidden="true" />
            <span>{t("选择指南章节", "Select guide topic")}</span>
          </label>
          <select
            id="mkn-docs-mobile-select"
            value={activeDoc.slug}
            onChange={(e) => onSelectDoc(e.target.value as GuideSlug)}
            className="qp-input w-full text-sm"
          >
            {GUIDE_DOCS.map((doc) => (
              <option key={doc.slug} value={doc.slug}>
                {doc.order}. {doc.title[locale]}
              </option>
            ))}
          </select>
        </div>

        {/* Desktop Sidebar TOC */}
        <aside
          aria-label={t("文档目录", "Documentation navigation")}
          className="hidden w-64 shrink-0 md:sticky md:top-20 md:block"
        >
          <div className="qp-panel flex flex-col gap-1 p-3">
            <div
              className="mb-1 flex items-center gap-1.5 px-2 py-1 text-xs font-semibold"
              style={{ color: "var(--qp-text-secondary)" }}
            >
              <BookOpen size={13} aria-hidden="true" />
              <span>{t("使用指南目录", "User Guide")}</span>
            </div>
            {GUIDE_DOCS.map((doc) => {
              const active = doc.slug === activeDoc.slug;
              return (
                <button
                  key={doc.slug}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => onSelectDoc(doc.slug)}
                  className={`mkn-web-docs-nav-item ${
                    active ? "mkn-web-docs-nav-item-active" : ""
                  }`}
                >
                  <span className="qp-mono text-[11px] opacity-70">
                    {doc.order}
                  </span>
                  <span className="min-w-0 truncate">{doc.title[locale]}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Article */}
        <article className="qp-panel min-w-0 flex-1 p-6 md:p-8">
          <MarkdownRenderer
            markdown={activeDoc.content[locale]}
            onSelectDoc={onSelectDoc}
          />

          {/* Prev / Next Navigation */}
          <div
            className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-5"
            style={{ borderColor: "var(--qp-border-subtle)" }}
          >
            {prevDoc ? (
              <QuietButton
                size="sm"
                variant="secondary"
                icon={<ArrowLeft size={13} />}
                onClick={() => onSelectDoc(prevDoc.slug)}
              >
                {t("上一篇：", "Prev: ")}
                {prevDoc.title[locale]}
              </QuietButton>
            ) : (
              <span />
            )}
            {nextDoc ? (
              <QuietButton
                size="sm"
                variant="secondary"
                onClick={() => onSelectDoc(nextDoc.slug)}
              >
                <span>
                  {t("下一篇：", "Next: ")}
                  {nextDoc.title[locale]}
                </span>
                <ArrowRight size={13} aria-hidden="true" />
              </QuietButton>
            ) : (
              <span />
            )}
          </div>

          {/* Bottom Quick Actions */}
          <div
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
            style={{
              borderColor: "var(--qp-border-subtle)",
              backgroundColor: "var(--qp-bg-subpanel)",
            }}
          >
            <span className="qp-caption">
              {t(
                "想直接上手体验？零安装打开在线编辑器，或返回首页下载客户端。",
                "Ready to try it? Launch the zero-install Online Editor or return home for downloads.",
              )}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <QuietButton size="sm" variant="ghost" onClick={onBackHome}>
                {t("返回首页", "Back to Home")}
              </QuietButton>
              <QuietButton
                size="sm"
                variant="primary"
                icon={<Keyboard size={13} />}
                onClick={onOpenEditor}
              >
                {t("打开在线编辑器", "Open Online Editor")}
              </QuietButton>
            </div>
          </div>
        </article>
      </main>

      <footer
        className="border-t py-6 text-xs"
        style={{
          borderColor: "var(--qp-border-subtle)",
          color: "var(--qp-text-secondary)",
        }}
      >
        <div className="mkn-web-container flex flex-wrap items-center justify-between gap-2">
          <span>
            MameKeyNote v{APP_VERSION} · MIT License · {WEBSITE_DOMAIN}
          </span>
          <a
            href={PROJECT_REPOSITORY_URL}
            target="_blank"
            rel="noreferrer"
            className="no-underline hover:underline"
            style={{ color: "inherit" }}
          >
            GitHub
          </a>
        </div>
      </footer>
    </div>
  );
}
