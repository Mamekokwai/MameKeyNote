import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Blocks,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Globe,
  Grid2x2,
  HeartHandshake,
  Keyboard,
  Layers,
  Monitor,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Store,
  Sun,
  Target,
  X,
} from "lucide-react";
import {
  collectSortedLayers,
  formatLayerLabel,
  getBindingsForLayer,
  getLayerKey,
  KOFI_SUPPORT_URL,
  OBSIDIAN_COMMUNITY_URL,
  PROJECT_REPOSITORY_URL,
  removeBinding,
  upsertBinding,
  WEBSITE_DOMAIN,
  type Binding,
  type KeyDef,
  type Keymap,
  type Modifier,
  type ResolvedLocale,
} from "@mamekeynote/core";
import {
  APP_VERSION,
  DESKTOP_INSTALLER,
  GitHubIcon,
  KeyBindingPopover,
  officialDownloadUrl,
  pickText,
  QuietBadge,
  QuietButton,
  StackedKeymapView,
  type StackedKeyClickContext,
  type ThemeVariant,
} from "@mamekeynote/ui";
import { getPlatformScreenshots } from "../config/screenshots.js";
import type { GuideSlug } from "../docs/guideData.js";
import {
  DEMO_APPS,
  DEMO_CUSTOM_LAYOUTS,
  getDemoKeymap,
  type DemoAppId,
} from "../storage/webStorage.js";

const DESKTOP_VERSION = DESKTOP_INSTALLER.version;
const REPO_URL = PROJECT_REPOSITORY_URL;
const RELEASE_TAG_URL = `${REPO_URL}/releases/tag/${APP_VERSION}`;
// Windows 安装包与便携免安装版统一走官网稳定直链（GitHub Releases 仅限发布 Obsidian 插件三件套）
const WIN_DOWNLOAD_URL = officialDownloadUrl(DESKTOP_INSTALLER.windowsFileName);
const WIN_PORTABLE_FILE_NAME = `MameKeyNote_${DESKTOP_VERSION}_x64-portable.zip`;
const WIN_PORTABLE_DOWNLOAD_URL = officialDownloadUrl(WIN_PORTABLE_FILE_NAME);
const DOWNLOAD_STATS_URL = "/downloads/stats.json";
const KOFI_URL = KOFI_SUPPORT_URL;

interface VersionDownloadStats {
  readonly total: number;
  readonly installer: number;
  readonly portable: number;
}

interface DownloadStats {
  readonly updatedAt?: string;
  readonly total: number;
  readonly installer: number;
  readonly portable: number;
  readonly byVersion?: Readonly<Record<string, VersionDownloadStats>>;
}

function parseDownloadStats(raw: unknown): DownloadStats | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const total = typeof obj.total === "number" && Number.isFinite(obj.total) ? Math.floor(obj.total) : 0;
  if (total <= 0) return null;
  const installer =
    typeof obj.installer === "number" && Number.isFinite(obj.installer)
      ? Math.max(0, Math.floor(obj.installer))
      : total;
  const portable =
    typeof obj.portable === "number" && Number.isFinite(obj.portable)
      ? Math.max(0, Math.floor(obj.portable))
      : 0;
  const byVersion: Record<string, VersionDownloadStats> = {};
  if (obj.byVersion && typeof obj.byVersion === "object") {
    for (const [ver, entry] of Object.entries(obj.byVersion as Record<string, unknown>)) {
      if (!entry || typeof entry !== "object") continue;
      const e = entry as Record<string, unknown>;
      const vTotal = typeof e.total === "number" && Number.isFinite(e.total) ? Math.max(0, Math.floor(e.total)) : 0;
      const vInstaller =
        typeof e.installer === "number" && Number.isFinite(e.installer)
          ? Math.max(0, Math.floor(e.installer))
          : 0;
      const vPortable =
        typeof e.portable === "number" && Number.isFinite(e.portable)
          ? Math.max(0, Math.floor(e.portable))
          : 0;
      if (vTotal > 0) {
        byVersion[ver] = { total: vTotal, installer: vInstaller, portable: vPortable };
      }
    }
  }
  return {
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : undefined,
    total,
    installer,
    portable,
    byVersion,
  };
}

export interface LandingPageProps {
  readonly locale: ResolvedLocale;
  readonly themeVariant: ThemeVariant;
  readonly onToggleLocale: () => void;
  readonly onToggleTheme: () => void;
  readonly onOpenEditor: () => void;
  readonly onOpenDocs: (slug?: GuideSlug) => void;
}

interface ActiveEditState {
  readonly anchorEl: HTMLButtonElement;
  readonly layer: readonly Modifier[];
  readonly keyDef: KeyDef;
  readonly baseBinding: Binding | undefined;
}

export function LandingPage({
  locale,
  themeVariant,
  onToggleLocale,
  onToggleTheme,
  onOpenEditor,
  onOpenDocs,
}: LandingPageProps) {
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [demoApp, setDemoApp] = useState<DemoAppId>("premiere");
  const [demoKeymap, setDemoKeymap] = useState<Keymap>(() =>
    getDemoKeymap("premiere", locale),
  );
  const [demoFourChar, setDemoFourChar] = useState(locale === "zh");
  const [stackedView, setStackedView] = useState(true);
  const [selectedLayerKey, setSelectedLayerKey] = useState<string>("__all__");
  const [activeEdit, setActiveEdit] = useState<ActiveEditState | null>(null);
  const [shaCopied, setShaCopied] = useState(false);
  const [downloadStats, setDownloadStats] = useState<DownloadStats | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{
    src: string;
    alt: string;
  } | null>(null);

  useEffect(() => {
    if (typeof fetch !== "function") return;
    const controller = new AbortController();
    void fetch(DOWNLOAD_STATS_URL, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: unknown) => {
        const parsed = parseDownloadStats(data);
        if (parsed) {
          setDownloadStats(parsed);
        }
      })
      .catch(() => {
        // 统计接口不可达时静默降级，不影响主页面渲染
      });
    return () => controller.abort();
  }, []);

  const formatCount = (n: number) =>
    n.toLocaleString(locale === "zh" ? "zh-CN" : "en-US");
  const currentVersionDownloads = downloadStats?.byVersion?.[DESKTOP_VERSION]?.total ?? 0;

  // 切换示例软件或中英文语言时，重新加载对应语言的完整默认演示数据（不记忆旧编辑）
  useEffect(() => {
    setDemoKeymap(getDemoKeymap(demoApp, locale));
    setDemoFourChar(locale === "zh");
    setActiveEdit(null);
    setSelectedLayerKey("__all__");
    setStackedView(true);
  }, [demoApp, locale]);

  useEffect(() => {
    if (!lightboxImg) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLightboxImg(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxImg]);

  const sortedLayers = useMemo(
    () => collectSortedLayers(demoKeymap),
    [demoKeymap],
  );

  const activeFilterLayer = useMemo(() => {
    if (stackedView || selectedLayerKey === "__all__") {
      return undefined;
    }
    return sortedLayers.find((l) => getLayerKey(l) === selectedLayerKey);
  }, [selectedLayerKey, sortedLayers, stackedView]);

  const screenshots = getPlatformScreenshots(themeVariant);
  const desktopScreenshotUrl = screenshots.desktopExport;
  const obsidianScreenshotUrl = screenshots.obsidianEmbed;

  const handleCopySha256 = async () => {
    try {
      await navigator.clipboard.writeText(DESKTOP_INSTALLER.sha256);
      setShaCopied(true);
      window.setTimeout(() => setShaCopied(false), 1800);
    } catch {
      setShaCopied(false);
    }
  };

  const handleKeyClick = (ctx: StackedKeyClickContext) => {
    setActiveEdit({
      anchorEl: ctx.anchorEl,
      layer: [...ctx.layer],
      keyDef: ctx.keyDef,
      baseBinding: ctx.binding ? structuredClone(ctx.binding) : undefined,
    });
  };

  const features = [
    {
      icon: <Layers size={18} aria-hidden="true" />,
      title: t(
        "修饰键分层与 QMK / VIA 多层键盘",
        "Modifier Layers & QMK / VIA Multi-Layer",
      ),
      desc: t(
        "规范 Ctrl / Shift / Alt / Meta 与自定义修饰键分层；成对导入 VIA 与 QMK 多层配列，支持配列层切换、⟨TT(1)+T⟩ 路径标签、修饰键不可用校验与手动映射。",
        "Canonical modifier & custom layers plus paired VIA/QMK multi-layer import with layer switcher, ⟨TT(1)+T⟩ path badges, modifier-availability checks, and manual mappings.",
      ),
    },
    {
      icon: <FileJson size={18} aria-hidden="true" />,
      title: t(
        "Obsidian 实时嵌入与本地三方合并",
        "Obsidian Live Embeds & Local 3-Way Merge",
      ),
      desc: t(
        "官方社区插件全支持桌面与移动端；mamehotkey 引用块支持笔记内双向编辑与三方安全合并，纯文本 JSON 零数据库，删除走回收站保护。",
        "Official Obsidian plugin for Desktop & Mobile. Edit mamehotkey reference blocks inline with field-level 3-way merge, plain JSON storage, and Recycle Bin safety.",
      ),
    },
    {
      icon: <Grid2x2 size={18} aria-hidden="true" />,
      title: t(
        "N×N 键帽网格排版与纯矢量导出",
        "N×N Keycap Grid & Clean SVG/PNG Export",
      ),
      desc: t(
        "交互式 2×2–6×6 键帽网格（支持按键宽独立规则）、固定 1u 视口舞台与稀疏层并排；直接生成纯净 1x–3x SVG/PNG，支持导出非基础配列层。",
        "Interactive 2×2–6×6 grid designer with per-width rules, fixed 1u stage, side-by-side sparse layers, and crisp 1x–3x SVG/PNG export including non-base layout layers.",
      ),
    },
    {
      icon: <Store size={18} aria-hidden="true" />,
      title: t(
        "官方快捷键商店（Win / Mac 多源镜像）",
        "Official Shortcut Store (Win/Mac & Mirrors)",
      ),
      desc: t(
        "内置社区快捷键库，支持 Win / Mac 视图切换、国内镜像 → jsDelivr → GitHub Raw 自动回退、SHA256 哈希校验与非破坏性冲突合并。",
        "Browse community presets with Win/Mac switching, multi-source mirror fallback, SHA256 verification, offline cache notices, and non-destructive merge.",
      ),
    },
    {
      icon: <Target size={18} aria-hidden="true" />,
      title: t(
        "肌肉记忆练习模式与实体键跟随",
        "Practice Mode & Live Key Radar",
      ),
      desc: t(
        "隐藏答案敲击测速、统计连击与错题复练（换层路径防剧透）；实体键跟随按住物理修饰键实时切层预览并瞬间定位键帽。",
        "Drill muscle memory with hidden answers, spoiler-free layer path hints, and missed-item retry; hold physical modifiers in Key Radar to follow layers live.",
      ),
    },
    {
      icon: <SlidersHorizontal size={18} aria-hidden="true" />,
      title: t(
        "11 套 Quiet Pro 主题与设备设置隔离",
        "11 Quiet Pro Themes & Per-Device Isolation",
      ),
      desc: t(
        "含 Argus Fluent 在内的 11 套语义化主题、全局字体与 80%–150% 界面缩放、中英双语实时切换；设备偏好存于本地，不污染同步仓库。",
        "11 semantic themes including Argus Fluent, global fonts & 80%–150% UI scale, and EN/ZH switching—stored locally without polluting synced vault files.",
      ),
    },
  ];

  return (
    <div className="mkn-web-shell" data-theme={themeVariant}>
      {/* Sticky Top Navigation */}
      <header className="mkn-web-nav">
        <div className="mkn-web-container flex h-13 items-center justify-between gap-2 sm:gap-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <img
              src="/mamekeynote-icon.svg"
              alt="MameKeyNote"
              className="h-7 w-7 shrink-0 rounded-md"
              draggable={false}
            />
            <span className="truncate text-sm font-bold tracking-tight">MameKeyNote</span>
            <span className="hidden sm:inline-flex">
              <QuietBadge tone="neutral">v{APP_VERSION}</QuietBadge>
            </span>
          </div>

          <nav
            aria-label={t("页面导航", "Page navigation")}
            className="hidden items-center gap-5 text-xs font-medium md:flex"
            style={{ color: "var(--qp-text-secondary)" }}
          >
            <a href="#preview" className="no-underline hover:underline" style={{ color: "inherit" }}>
              {t("在线演示", "Live Demo")}
            </a>
            <a href="#platforms" className="no-underline hover:underline" style={{ color: "inherit" }}>
              {t("桌面端 & Obsidian", "Desktop & Obsidian")}
            </a>
            <a href="#obsidian-guide" className="no-underline hover:underline" style={{ color: "inherit" }}>
              {t("插件演示", "Plugin Demos")}
            </a>
            <a href="#features" className="no-underline hover:underline" style={{ color: "inherit" }}>
              {t("核心特性", "Features")}
            </a>
            <button
              type="button"
              onClick={() => onOpenDocs()}
              className="cursor-pointer border-0 bg-transparent p-0 text-xs font-medium hover:underline"
              style={{ color: "inherit" }}
            >
              {t("使用指南", "Docs")}
            </button>
            <a href="#sponsor" className="no-underline hover:underline" style={{ color: "inherit" }}>
              {t("赞助支持", "Sponsor")}
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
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

      {/* Compact Hero + Above-the-Fold Live Demo Preview */}
      <main>
      <section className="mkn-web-grid-bg border-b pt-7 pb-10 md:pt-9 md:pb-12" style={{ borderColor: "var(--qp-border-subtle)" }}>
        <div className="mkn-web-container flex flex-col items-center text-center">
          <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
            <QuietBadge tone="ready">{t("开源免费 · MIT", "Open Source · MIT")}</QuietBadge>
            <QuietBadge tone="neutral">{t("Tauri v2 桌面端", "Tauri v2 Desktop")}</QuietBadge>
            <a
              href={OBSIDIAN_COMMUNITY_URL}
              target="_blank"
              rel="noreferrer"
              className="no-underline"
            >
              <QuietBadge tone="ready">
                {t("已上架 Obsidian 官方社区插件市场", "Official Obsidian Community Plugin")}
              </QuietBadge>
            </a>
            {downloadStats ? (
              <span data-testid="hero-download-stats">
                <QuietBadge tone="neutral">
                  {t(
                    `累计下载 ${formatCount(downloadStats.total)} 次`,
                    `${formatCount(downloadStats.total)} downloads`,
                  )}
                </QuietBadge>
              </span>
            ) : null}
          </div>

          <h1 className="m-0 max-w-3xl text-2xl font-bold tracking-tight md:text-4xl">
            {t(
              "把每个软件的快捷键，画在键盘上",
              "Map every app's shortcuts right onto the keyboard",
            )}
          </h1>

          <p
            className="mt-2.5 mb-0 max-w-2xl text-xs leading-relaxed md:text-sm"
            style={{ color: "var(--qp-text-secondary)" }}
          >
            {t(
              "本地优先、零数据库的快捷键可视化记录工具。提供 Windows 桌面端、Obsidian 双向编辑插件与零安装在线编辑器，支持修饰键分层、PNG/SVG 纯净出图与 KLE 自定义配列。",
              "Local-first, zero-database visual shortcut organizer. Available as a Tauri desktop app, Obsidian plugin (Desktop & Mobile), and browser editor with clean SVG/PNG export and KLE layouts.",
            )}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <QuietButton size="md" variant="primary" onClick={onOpenEditor}>
              <Keyboard size={15} aria-hidden="true" />
              <span>{t("立即打开在线编辑器", "Launch Online Editor")}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </QuietButton>

            <a
              href={WIN_DOWNLOAD_URL}
              download
              className="qp-btn qp-btn-secondary qp-btn-md no-underline"
            >
              <Download size={14} aria-hidden="true" />
              <span>{t(`下载 Windows 版 (v${DESKTOP_VERSION})`, `Download Windows (v${DESKTOP_VERSION})`)}</span>
            </a>

            <a
              href={WIN_PORTABLE_DOWNLOAD_URL}
              download
              className="qp-btn qp-btn-secondary qp-btn-md no-underline"
            >
              <Download size={14} aria-hidden="true" />
              <span>{t("便携免安装版 (.zip)", "Portable (.zip)")}</span>
            </a>

            <a
              href={OBSIDIAN_COMMUNITY_URL}
              target="_blank"
              rel="noreferrer"
              className="qp-btn qp-btn-secondary qp-btn-md no-underline"
            >
              <Blocks size={14} aria-hidden="true" />
              <span>{t("Obsidian 官方市场", "Obsidian Plugin")}</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>

            <QuietButton
              size="md"
              variant="ghost"
              icon={<BookOpen size={14} aria-hidden="true" />}
              onClick={() => onOpenDocs()}
            >
              {t("使用指南", "User Guide")}
            </QuietButton>
          </div>
        </div>

        {/* Live Interactive Demo directly visible below Hero buttons */}
        <div id="preview" className="mkn-web-container mt-7">
          <div className="qp-panel flex min-w-0 flex-col gap-3 p-3 sm:p-4" style={{ backgroundColor: "var(--qp-bg-panel)" }}>
            {/* Demo Controls Bar: App Switch + Layer Tabs + Stacked View Toggle + 4-char + Reset */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: "var(--qp-border-subtle)" }}>
              <div className="flex flex-wrap items-center gap-1.5">
                {DEMO_APPS.map((item) => (
                  <QuietButton
                    key={item.id}
                    size="sm"
                    variant={demoApp === item.id ? "primary" : "secondary"}
                    onClick={() => setDemoApp(item.id)}
                  >
                    {locale === "en" && item.labelEn ? item.labelEn : item.label}
                  </QuietButton>
                ))}

                <span
                  className="mx-1 hidden h-4 w-px sm:inline-block"
                  style={{ backgroundColor: "var(--qp-border-default)" }}
                />

                {/* Layer Tabs */}
                <button
                  type="button"
                  onClick={() => {
                    setStackedView(true);
                    setSelectedLayerKey("__all__");
                  }}
                  className={`qp-btn qp-btn-sm ${
                    stackedView ? "qp-btn-primary" : "qp-btn-ghost"
                  }`}
                >
                  <Layers size={12} aria-hidden="true" />
                  <span>{t("堆叠视图", "Stacked")}</span>
                </button>
                {sortedLayers.map((layer) => {
                  const key = getLayerKey(layer);
                  const count = getBindingsForLayer(demoKeymap, layer).length;
                  const active = !stackedView && selectedLayerKey === key;
                  return (
                    <button
                      key={key || "__base__"}
                      type="button"
                      onClick={() => {
                        setStackedView(false);
                        setSelectedLayerKey(key);
                      }}
                      className={`qp-btn qp-btn-sm ${
                        active ? "qp-btn-secondary" : "qp-btn-ghost"
                      }`}
                    >
                      <span>{formatLayerLabel(layer, locale)}</span>
                      <span className="opacity-70">{count}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <label
                  className="inline-flex cursor-pointer items-center gap-1.5"
                  title={t(
                    "中文：前 4 字上 2 下 2 / 上 2 下 1；英文：两词一上一下，过长以英文句号 . 缩略",
                    "English: 2 words stacked top/bottom (long words truncate with '.'); Chinese: up to 4 chars (2+2 / 2+1)",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={demoFourChar}
                    onChange={(e) => setDemoFourChar(e.target.checked)}
                  />
                  <span>{t("双排模式", "Two-row mode")}</span>
                </label>
                <QuietButton
                  size="sm"
                  variant="ghost"
                  icon={<RotateCcw size={12} />}
                  onClick={() => {
                    setDemoKeymap(getDemoKeymap(demoApp, locale));
                    setActiveEdit(null);
                  }}
                >
                  {t("重置演示", "Reset")}
                </QuietButton>
              </div>
            </div>

            <div className="qp-caption flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                {demoApp === "ny43"
                  ? t(
                      "NY43 40% 多层示例：点击卡片右上角的「默认层 | L1 | L2」体验换层键高亮、⟨TT(1)+T⟩ 路径标签，以及 Alt 层的琥珀色修饰键不可用提示。",
                      "NY43 40% Multi-Layer Demo: switch Base | L1 | L2 on card headers to inspect highlighted layer triggers, ⟨TT(1)+T⟩ path badges, and amber modifier-unavailable warnings.",
                    )
                  : t(
                      "提示：点击任意按键可直接弹出编辑窗体验录入/修改；刷新页面自动恢复默认示例。",
                      "Tip: Click any key to open the live edit popover. Reloading resets to defaults.",
                    )}
              </span>
            </div>

            <StackedKeymapView
              key={`${demoApp}-${locale}-${stackedView ? "stack" : selectedLayerKey}`}
              keymap={demoKeymap}
              customLayouts={DEMO_CUSTOM_LAYOUTS}
              mode="reference"
              filterLayer={activeFilterLayer}
              locale={locale}
              fourCharMode={demoFourChar}
              defaultCompactMode={demoApp !== "ny43"}
              defaultView={demoApp === "ny43" ? "keyboard-and-list" : "keyboard-only"}
              defaultMaxExpandedLayers={demoApp === "ny43" ? 3 : 2}
              statusAutoHideMs={3000}
              defaultExportTheme={themeVariant}
              onKeyClick={handleKeyClick}
            />
          </div>
        </div>
      </section>

      {/* Desktop App & Obsidian Plugin Dual Cards with Real Screenshots */}
      <section
        id="platforms"
        className="border-b py-12 md:py-16"
        style={{
          borderColor: "var(--qp-border-subtle)",
          backgroundColor: "var(--qp-bg-panel)",
        }}
      >
        <div className="mkn-web-container flex flex-col gap-6">
          <div>
            <h2 className="m-0 text-xl font-bold">
              {t("桌面端 · Obsidian 插件 · 在线版三端协同", "Desktop App, Obsidian Plugin & Web Editor")}
            </h2>
            <p className="qp-caption mt-1 mb-0">
              {t(
                "共用一套纯 TypeScript 核心引擎与 JSON 数据格式，可独立使用，也可将桌面端数据目录直接指向 Obsidian 仓库。",
                "Powered by the same core engine and plain JSON format. Use standalone or share one folder inside your Obsidian vault.",
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Desktop Card + Real Export Screenshot */}
            <article className="qp-subpanel-inset flex min-w-0 flex-col justify-between gap-4 p-4 sm:p-5">
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <Monitor size={18} style={{ color: "var(--qp-accent-default)" }} aria-hidden="true" />
                  <h3 className="m-0 text-base font-semibold">
                    {t("MameKeyNote 桌面端与纯净出图", "MameKeyNote Desktop & Clean Export")}
                  </h3>
                </div>
                <p className="qp-caption m-0 leading-relaxed">
                  {t(
                    "原生 Tauri v2 轻量安装包（约 2.2 MB），支持自定义数据目录（自动识别 .obsidian 仓库）、11 套 Quiet Pro 主题、系统字体读取、系统回收站安全删除与 1x/2x/3x 高清 PNG / SVG 导出。",
                    "Lightweight Tauri v2 installer (~2.2 MB) with custom vault folders, 11 Quiet Pro themes, system font picker, OS Recycle Bin deletion, and crisp 1x–3x PNG/SVG export.",
                  )}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxImg({
                      src: desktopScreenshotUrl,
                      alt: t("MameKeyNote 纯净导图效果", "MameKeyNote Clean Export Preview"),
                    })
                  }
                  className="group relative overflow-hidden rounded-lg border p-0 text-left"
                  style={{
                    borderColor: "var(--qp-border-default)",
                    backgroundColor: "var(--qp-bg-app)",
                    cursor: "zoom-in",
                  }}
                >
                  <img
                    src={desktopScreenshotUrl}
                    alt={t("MameKeyNote 纯净导图效果", "MameKeyNote Clean Export Preview")}
                    loading="lazy"
                    className="block h-56 w-full object-cover object-top transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                </button>
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={WIN_DOWNLOAD_URL}
                    download
                    className="qp-btn qp-btn-primary qp-btn-sm no-underline"
                  >
                    <Download size={13} aria-hidden="true" />
                    <span>
                      {t(
                        `下载 Windows 安装包 (v${DESKTOP_VERSION})`,
                        `Download Windows Installer (v${DESKTOP_VERSION})`,
                      )}
                    </span>
                  </a>
                  <a
                    href={WIN_PORTABLE_DOWNLOAD_URL}
                    download
                    className="qp-btn qp-btn-secondary qp-btn-sm no-underline"
                  >
                    <Download size={13} aria-hidden="true" />
                    <span>
                      {t(
                        `便携免安装版 (.zip)`,
                        `Portable ZIP`,
                      )}
                    </span>
                  </a>
                  <QuietButton
                    size="sm"
                    variant="secondary"
                    icon={
                      shaCopied ? (
                        <Check size={13} aria-hidden="true" />
                      ) : (
                        <Copy size={13} aria-hidden="true" />
                      )
                    }
                    onClick={() => void handleCopySha256()}
                  >
                    {shaCopied
                      ? t("已复制 SHA-256", "SHA-256 Copied")
                      : t("复制 SHA-256", "Copy SHA-256")}
                  </QuietButton>
                </div>
                <p className="qp-caption m-0 flex flex-wrap items-center gap-1.5">
                  <span>SHA256</span>
                  <code className="qp-mono break-all select-all">{DESKTOP_INSTALLER.sha256}</code>
                </p>
                {downloadStats ? (
                  <p className="qp-caption m-0" data-testid="desktop-download-stats">
                    {currentVersionDownloads > 0
                      ? t(
                          `官网直链累计下载 ${formatCount(downloadStats.total)} 次（安装包 ${formatCount(downloadStats.installer)} · 便携版 ${formatCount(downloadStats.portable)} · v${DESKTOP_VERSION} ${formatCount(currentVersionDownloads)} 次）`,
                          `${formatCount(downloadStats.total)} direct downloads (${formatCount(downloadStats.installer)} installer · ${formatCount(downloadStats.portable)} portable · ${formatCount(currentVersionDownloads)} for v${DESKTOP_VERSION})`,
                        )
                      : t(
                          `官网直链累计下载 ${formatCount(downloadStats.total)} 次（安装包 ${formatCount(downloadStats.installer)} · 便携版 ${formatCount(downloadStats.portable)}）`,
                          `${formatCount(downloadStats.total)} direct downloads (${formatCount(downloadStats.installer)} installer · ${formatCount(downloadStats.portable)} portable)`,
                        )}
                  </p>
                ) : null}
                <p className="qp-caption m-0">
                  {t(
                    "Obsidian 端请直接在社区插件市场搜索 MameKeyNote 安装（GitHub Releases 仅限发布 Obsidian 插件三件套）。",
                    "For Obsidian, search MameKeyNote directly in the Community Plugin Directory (GitHub Releases is reserved for the Obsidian plugin bundle).",
                  )}
                </p>
              </div>
            </article>

            {/* Obsidian Plugin Card + Real Obsidian Screenshot */}
            <article className="qp-subpanel-inset flex min-w-0 flex-col justify-between gap-4 p-4 sm:p-5">
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <Blocks size={18} style={{ color: "var(--qp-accent-default)" }} aria-hidden="true" />
                  <h3 className="m-0 text-base font-semibold">
                    {t("Obsidian 社区插件（桌面 & 移动端）", "Obsidian Plugin (Desktop & Mobile)")}
                  </h3>
                </div>
                <p className="qp-caption m-0 leading-relaxed">
                  {t(
                    "已正式上架 Obsidian 官方社区插件市场！在 Obsidian 中打开「设置 → 第三方插件 → 社区插件市场」，搜索 MameKeyNote 即可一键安装启用（桌面端与 iOS / Android 全支持）。笔记内用 mamehotkey 代码块实时渲染与点击编辑快捷键。",
                    "Now officially listed in the Obsidian Community Plugin Directory! Open Settings → Community plugins → Browse, search for MameKeyNote, and install in one click on Desktop, iOS & Android. Render and edit mamehotkey code blocks inline.",
                  )}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxImg({
                      src: obsidianScreenshotUrl,
                      alt: t("Obsidian 插件真实运行截图", "Obsidian Plugin Screenshot"),
                    })
                  }
                  className="group relative overflow-hidden rounded-lg border p-0 text-left"
                  style={{
                    borderColor: "var(--qp-border-default)",
                    backgroundColor: "var(--qp-bg-app)",
                    cursor: "zoom-in",
                  }}
                >
                  <img
                    src={obsidianScreenshotUrl}
                    alt={t("Obsidian 插件真实运行截图", "Obsidian Plugin Screenshot")}
                    loading="lazy"
                    className="block h-56 w-full object-cover object-top transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={OBSIDIAN_COMMUNITY_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="qp-btn qp-btn-primary qp-btn-sm no-underline"
                >
                  <ExternalLink size={13} aria-hidden="true" />
                  <span>{t("在 Obsidian 社区插件页查看", "View on Obsidian Directory")}</span>
                </a>
                <a
                  href={RELEASE_TAG_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="qp-btn qp-btn-secondary qp-btn-sm no-underline"
                >
                  <Download size={13} aria-hidden="true" />
                  <span>{t("手动安装包", "Manual Download")}</span>
                </a>
                <QuietButton size="sm" variant="ghost" onClick={onOpenEditor}>
                  {t("在线生成代码块", "Generate Block")}
                </QuietButton>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Obsidian Plugin Interactive GIF Walkthrough Section */}
      <section
        id="obsidian-guide"
        className="border-b py-12 md:py-16"
        style={{ borderColor: "var(--qp-border-subtle)" }}
      >
        <div className="mkn-web-container flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="mb-1.5 flex items-center gap-2">
                <QuietBadge tone="ready">
                  {t("Obsidian 官方已收录", "Obsidian Approved")}
                </QuietBadge>
                <span className="qp-caption">
                  {t("桌面端 · iOS · Android", "Desktop · iOS · Android")}
                </span>
              </div>
              <h2 className="m-0 text-xl font-bold">
                {t("Obsidian 插件上手与操作演示", "Obsidian Plugin Walkthrough")}
              </h2>
              <p className="qp-caption mt-1 mb-0">
                {t(
                  "在 Obsidian 设置 → 第三方插件 → 社区插件市场中直接搜索「MameKeyNote」即可下载安装，无需手动配置。",
                  "Search \"MameKeyNote\" directly inside Obsidian Settings → Community plugins → Browse to install in one click.",
                )}
              </p>
            </div>
            <a
              href={OBSIDIAN_COMMUNITY_URL}
              target="_blank"
              rel="noreferrer"
              className="qp-btn qp-btn-primary qp-btn-sm no-underline"
            >
              <Blocks size={13} aria-hidden="true" />
              <span>{t("打开 Obsidian 插件主页", "Open Plugin Page")}</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {[
              {
                step: "01",
                src: "/demos/obsidian-command.gif",
                title: t("命令面板一键插入快捷键图块", "Insert via Command Palette"),
                desc: t(
                  "按 Ctrl + P 唤起命令面板，执行「MameKeyNote: 插入快捷键代码块」，选择仓库中的 JSON 文件即可实时渲染键盘视图。",
                  "Press Ctrl+P, run \"MameKeyNote: Insert shortcut code block\", and pick any vault JSON file to render live keyboard maps.",
                ),
              },
              {
                step: "02",
                src: "/demos/obsidian-edit.gif",
                title: t("笔记内点击键帽直接编辑并落盘", "Click Any Key to Edit Inline"),
                desc: t(
                  "引用块支持双向编辑：点击任意按键弹出编辑窗，录入操作名与分类后按 Enter 保存，自动通过三方合并安全写回 JSON 文件。",
                  "Click any key in a reference block to open the inline popover, type the action & category, and press Enter to safely merge-save to JSON.",
                ),
              },
              {
                step: "03",
                src: "/demos/obsidian-search-source.gif",
                title: t("实时搜索高亮与悬停 </> 切回源码", "Live Search & Hover </> Source Toggle"),
                desc: t(
                  "输入关键词即刻高亮匹配键并收起无关层；光标移入面板不会意外退回源码，仅在鼠标悬停右上角并点击 </> 时才展开源码。",
                  "Filter shortcuts in real time while hiding non-matching layers. Cursor movement never breaks Live Preview — only the hover </> button opens source.",
                ),
              },
              {
                step: "04",
                src: "/demos/obsidian-export.gif",
                title: t("紧凑/完整切换与一键复制高清 PNG", "Compact/Full Toggle & PNG Copy"),
                desc: t(
                  "默认按紧凑模式隐藏空功能区，可随时展开完整键盘；点击「复制图片」支持 1x–3x 与深浅背景，直接写入剪贴板或保存到仓库。",
                  "Hides unused F-row/nav clusters by default with one-click Full toggle, and copies crisp 1x–3x PNGs straight to your clipboard or vault.",
                ),
              },
            ].map((demo) => (
              <article
                key={demo.step}
                className="qp-panel flex flex-col gap-3 p-4"
              >
                <button
                  type="button"
                  onClick={() =>
                    setLightboxImg({
                      src: demo.src,
                      alt: demo.title,
                    })
                  }
                  className="group relative overflow-hidden rounded-lg border p-0 text-left"
                  style={{
                    borderColor: "var(--qp-border-default)",
                    backgroundColor: "var(--qp-bg-app)",
                    cursor: "zoom-in",
                  }}
                >
                  <img
                    src={demo.src}
                    alt={demo.title}
                    loading="lazy"
                    className="block aspect-[19/11] w-full object-cover transition-transform duration-200 group-hover:scale-[1.01]"
                  />
                </button>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="qp-kbd">{demo.step}</span>
                    <h3 className="m-0 text-sm font-semibold">{demo.title}</h3>
                  </div>
                  <p className="qp-caption m-0 leading-relaxed">{demo.desc}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Feature Grid */}
      <section id="features" className="py-12 md:py-16">
        <div className="mkn-web-container flex flex-col gap-6">
          <div>
            <h2 className="m-0 text-xl font-bold">{t("核心能力", "Core Capabilities")}</h2>
            <p className="qp-caption mt-1 mb-0">
              {t("为高频快捷键记录与文档沉淀打磨的每一处细节", "Every detail built for fast shortcut documentation and visual clarity.")}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((item) => (
              <div key={item.title} className="qp-panel flex flex-col gap-2 p-4">
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-md"
                  style={{
                    backgroundColor: "var(--qp-accent-muted)",
                    color: "var(--qp-accent-default)",
                  }}
                >
                  {item.icon}
                </div>
                <h3 className="m-0 text-sm font-semibold">{item.title}</h3>
                <p className="qp-caption m-0 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Centered Sponsor Section (max-width 640px, equal height cards, EN: Ko-fi first, ZH: WeChat first) */}
      <section
        id="sponsor"
        className="border-t py-14 md:py-16"
        style={{
          borderColor: "var(--qp-border-subtle)",
          backgroundColor: "var(--qp-bg-panel)",
        }}
      >
        <div className="mkn-web-container">
          <div className="mkn-sponsor-wrap flex flex-col items-center gap-5 text-center">
            <div className="flex items-center justify-center gap-2">
              <HeartHandshake
                size={18}
                style={{ color: "var(--qp-accent-default)" }}
                aria-hidden="true"
              />
              <h2 className="m-0 text-xl font-bold">
                {t("赞助项目", "Sponsor MameKeyNote")}
              </h2>
            </div>
            <p className="qp-caption m-0 max-w-lg">
              {t(
                "MameKeyNote 是免费的开源工具，赞助完全自愿，不影响任何功能。",
                "MameKeyNote is free and open-source. Sponsorship is completely optional and never gates any feature.",
              )}
            </p>

            {(() => {
              const wechatCard = (
                <article key="wechat" className="mkn-sponsor-card">
                  <div className="flex items-center justify-center gap-2">
                    <img
                      src="/wechat-mark.png"
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="h-4 w-4 object-contain"
                    />
                    <h3 className="m-0 text-sm font-semibold">
                      {t("微信赞赏", "WeChat Reward")}
                    </h3>
                  </div>
                  <div className="mkn-sponsor-qr-frame">
                    <img
                      src="/wechat-reward.png"
                      alt={t("微信赞赏码", "WeChat Reward QR Code")}
                      draggable={false}
                      className="mkn-sponsor-qr"
                    />
                  </div>
                  <p className="qp-caption m-0">
                    {t("微信扫码赞赏", "Scan with WeChat")}
                  </p>
                </article>
              );

              const kofiCard = (
                <article key="kofi" className="mkn-sponsor-card">
                  <h3 className="m-0 text-sm font-semibold">Ko-fi</h3>
                  <img
                    src="/kofi-mark.avif"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="mkn-sponsor-kofi-icon"
                  />
                  <p className="qp-caption m-0">
                    {t(
                      "在 Ko-fi 上请作者喝一杯咖啡",
                      "Buy the author a coffee on Ko-fi",
                    )}
                  </p>
                  <a
                    href={KOFI_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="mkn-sponsor-kofi-btn"
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                    <span>{t("前往 Ko-fi 支持", "Support on Ko-fi")}</span>
                  </a>
                </article>
              );

              return (
                <div className="mkn-sponsor-grid">
                  {locale === "en" ? [kofiCard, wechatCard] : [wechatCard, kofiCard]}
                </div>
              );
            })()}
          </div>
        </div>
      </section>
      </main>

      {/* Footer */}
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
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onOpenDocs()}
              className="cursor-pointer border-0 bg-transparent p-0 text-xs underline"
              style={{ color: "inherit" }}
            >
              {t("使用指南", "Docs")}
            </button>
            <button
              type="button"
              onClick={onOpenEditor}
              className="cursor-pointer border-0 bg-transparent p-0 text-xs underline"
              style={{ color: "inherit" }}
            >
              {t("在线编辑器", "Online Editor")}
            </button>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 no-underline hover:underline"
              style={{ color: "inherit" }}
            >
              <GitHubIcon size={12} />
              <span>GitHub</span>
            </a>
          </div>
        </div>
      </footer>

      {/* In-memory KeyBindingPopover for live demo editing */}
      {activeEdit ? (
        <KeyBindingPopover
          key={`${activeEdit.layer.join("+")}::${activeEdit.keyDef.code}`}
          anchorEl={activeEdit.anchorEl}
          layer={activeEdit.layer}
          keyDef={activeEdit.keyDef}
          initialBinding={activeEdit.baseBinding}
          existingCategories={Array.from(
            new Set(
              demoKeymap.bindings
                .map((b) => b.category.trim())
                .filter((c) => c.length > 0),
            ),
          )}
          isMobile={typeof window !== "undefined" && window.innerWidth < 640}
          onClose={() => setActiveEdit(null)}
          onDiscardAndRefresh={() => setActiveEdit(null)}
          onSave={async (payload) => {
            setDemoKeymap((prev) =>
              upsertBinding(prev, {
                mods: [...activeEdit.layer],
                code: activeEdit.keyDef.code,
                action: payload.action,
                category: payload.category,
                note: payload.note,
              }),
            );
            return { ok: true };
          }}
          onDelete={async () => {
            setDemoKeymap((prev) =>
              removeBinding(prev, activeEdit.layer, activeEdit.keyDef.code),
            );
            return { ok: true };
          }}
        />
      ) : null}

      {/* Screenshot Lightbox */}
      {lightboxImg ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxImg.alt}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "var(--qp-backdrop)" }}
          onClick={() => setLightboxImg(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-[92vw]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              autoFocus
              aria-label={t("关闭大图预览", "Close preview")}
              onClick={() => setLightboxImg(null)}
              className="qp-btn qp-btn-secondary qp-btn-sm absolute -top-3 -right-3 z-10 rounded-full px-1.5"
            >
              <X size={14} aria-hidden="true" />
            </button>
            <img
              src={lightboxImg.src}
              alt={lightboxImg.alt}
              className="block max-h-[86vh] max-w-[90vw] rounded-lg object-contain"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
