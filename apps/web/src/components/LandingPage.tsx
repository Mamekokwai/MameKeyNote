import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Blocks,
  Download,
  ExternalLink,
  FileJson,
  Github,
  Globe,
  HeartHandshake,
  Image as ImageIcon,
  Keyboard,
  Layers,
  Monitor,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import {
  collectSortedLayers,
  formatLayerLabel,
  getBindingsForLayer,
  getLayerKey,
  removeBinding,
  upsertBinding,
  type Binding,
  type KeyDef,
  type Keymap,
  type Modifier,
  type ResolvedLocale,
} from "@mamekeynote/core";
import {
  APP_VERSION,
  KeyBindingPopover,
  pickText,
  QuietBadge,
  QuietButton,
  StackedKeymapView,
  type StackedKeyClickContext,
  type ThemeVariant,
} from "@mamekeynote/ui";
import { getDemoKeymap, type DemoAppId } from "../storage/webStorage.js";

const DESKTOP_VERSION = "0.2.1";
const REPO_URL = "https://github.com/Mamekokwai/MameKeyNote";
const RELEASE_TAG_URL = `${REPO_URL}/releases/tag/${APP_VERSION}`;
const WIN_DOWNLOAD_URL = `${REPO_URL}/releases/download/${DESKTOP_VERSION}/MameKeyNote_${DESKTOP_VERSION}_x64-setup.exe`;
const KOFI_URL = "https://ko-fi.com/nywerya";
const PIC_BASE = "https://pic.nywerya.xyz/pic/%E6%B3%A8%E9%87%8A";

export interface LandingPageProps {
  readonly locale: ResolvedLocale;
  readonly themeVariant: ThemeVariant;
  readonly onToggleLocale: () => void;
  readonly onToggleTheme: () => void;
  readonly onOpenEditor: () => void;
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
}: LandingPageProps) {
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [demoApp, setDemoApp] = useState<DemoAppId>("solidworks");
  const [demoKeymap, setDemoKeymap] = useState<Keymap>(() =>
    getDemoKeymap("solidworks", locale),
  );
  const [demoFourChar, setDemoFourChar] = useState(locale === "zh");
  const [stackedView, setStackedView] = useState(true);
  const [selectedLayerKey, setSelectedLayerKey] = useState<string>("__all__");
  const [activeEdit, setActiveEdit] = useState<ActiveEditState | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{
    src: string;
    alt: string;
  } | null>(null);

  // 切换示例软件或中英文语言时，重新加载对应语言的完整默认演示数据（不记忆旧编辑）
  useEffect(() => {
    setDemoKeymap(getDemoKeymap(demoApp, locale));
    setDemoFourChar(true);
    setActiveEdit(null);
    setSelectedLayerKey("__all__");
    setStackedView(true);
  }, [demoApp, locale]);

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

  const desktopScreenshotUrl = `${PIC_BASE}/mamekeynote_output_${themeVariant}.png`;
  const obsidianScreenshotUrl = `${PIC_BASE}/mamekeynote_obsidian_${themeVariant}.png`;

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
      title: t("修饰键分层与跨层搜索", "Modifier Layers & Search"),
      desc: t(
        "按 Ctrl / Shift / Alt / Meta 固定顺序分层，搜索时高亮匹配按键并标明所在层，一键直达。",
        "Deterministic Ctrl / Shift / Alt / Meta layers with instant cross-layer search and highlight.",
      ),
    },
    {
      icon: <ImageIcon size={18} aria-hidden="true" />,
      title: t("纯矢量 SVG / PNG 出图", "Clean SVG & PNG Export"),
      desc: t(
        "直接由数据生成纯净键盘图，不含任何按钮或搜索框；仅紧密拼接展开层，支持 1x / 2x / 3x 与深浅背景。",
        "Generates crisp vector SVG & PNG directly from data (no DOM screenshots), stitching expanded layers at 1x–3x.",
      ),
    },
    {
      icon: <Keyboard size={18} aria-hidden="true" />,
      title: t("KLE 自定义配列导入", "KLE Custom Layouts"),
      desc: t(
        "支持 keyboard-layout-editor.com JSON（ISO 回车、旋转键、装饰键），未识别键支持按实体键直接录入。",
        "Import KLE JSON with ISO Enter, rotated keys & decals, plus physical key recording for unmatched keys.",
      ),
    },
    {
      icon: <Sparkles size={18} aria-hidden="true" />,
      title: t("双排模式键帽", "Two-Row Keycap Mode"),
      desc: t(
        "开启后中文自动上 2 下 2 / 上 2 下 1 排布、英文两词一上一下并用句号 . 缩略，原始数据与下方列表完整保留全文。",
        "Optional 2-row keycaps split English words top/bottom (truncating long words with '.') and format Chinese up to 4 chars, keeping full text in lists.",
      ),
    },
    {
      icon: <SlidersHorizontal size={18} aria-hidden="true" />,
      title: t("设备级字体与双语界面", "Per-Device Fonts & i18n"),
      desc: t(
        "键帽键名、操作描述、列表三处独立字体与字号，自动适配中英文；设备设置存于本地不污染同步仓库。",
        "Independent fonts & sizes for labels, actions, and lists, with auto EN/ZH switching stored per device.",
      ),
    },
    {
      icon: <FileJson size={18} aria-hidden="true" />,
      title: t("本地 JSON · 三方安全合并", "Local JSON & Safe Merge"),
      desc: t(
        "每个软件一份纯文本 JSON，零数据库；支持外部修改三方合并、冲突提醒、回收站删除与损坏只读保护。",
        "One plain JSON file per app, zero database, 3-way merge, conflict prompts, and recycle-bin deletion.",
      ),
    },
  ];

  return (
    <div className="mkn-web-shell" data-theme={themeVariant}>
      {/* Sticky Top Navigation */}
      <header className="mkn-web-nav">
        <div className="mkn-web-container flex h-13 items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/mamekeynote-icon.svg"
              alt="MameKeyNote"
              className="h-7 w-7 rounded-md"
              draggable={false}
            />
            <span className="text-sm font-bold tracking-tight">MameKeyNote</span>
            <QuietBadge tone="neutral">v{APP_VERSION}</QuietBadge>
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
            <a href="#features" className="no-underline hover:underline" style={{ color: "inherit" }}>
              {t("核心特性", "Features")}
            </a>
            <a href="#sponsor" className="no-underline hover:underline" style={{ color: "inherit" }}>
              {t("赞助支持", "Sponsor")}
            </a>
          </nav>

          <div className="flex items-center gap-1.5">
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
              {t("在线编辑器", "Online Editor")}
              <ArrowRight size={13} aria-hidden="true" />
            </QuietButton>
          </div>
        </div>
      </header>

      {/* Compact Hero + Above-the-Fold Live Demo Preview */}
      <section className="mkn-web-grid-bg border-b pt-7 pb-10 md:pt-9 md:pb-12" style={{ borderColor: "var(--qp-border-subtle)" }}>
        <div className="mkn-web-container flex flex-col items-center text-center">
          <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
            <QuietBadge tone="ready">{t("开源免费 · MIT", "Open Source · MIT")}</QuietBadge>
            <QuietBadge tone="neutral">{t("Tauri v2 桌面端", "Tauri v2 Desktop")}</QuietBadge>
            <QuietBadge tone="neutral">{t("Obsidian 桌面 & 移动端插件", "Obsidian Desktop & Mobile")}</QuietBadge>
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
              target="_blank"
              rel="noreferrer"
              className="qp-btn qp-btn-secondary qp-btn-md no-underline"
            >
              <Download size={14} aria-hidden="true" />
              <span>{t(`下载 Windows 版 (v${DESKTOP_VERSION})`, `Download Windows (v${DESKTOP_VERSION})`)}</span>
            </a>

            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="qp-btn qp-btn-ghost qp-btn-md no-underline"
            >
              <Github size={14} aria-hidden="true" />
              <span>GitHub</span>
            </a>
          </div>
        </div>

        {/* Live Interactive Demo directly visible below Hero buttons */}
        <div id="preview" className="mkn-web-container mt-7">
          <div className="qp-panel flex flex-col gap-3 p-4" style={{ backgroundColor: "var(--qp-bg-panel)" }}>
            {/* Demo Controls Bar: App Switch + Layer Tabs + Stacked View Toggle + 4-char + Reset */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: "var(--qp-border-subtle)" }}>
              <div className="flex flex-wrap items-center gap-1.5">
                <QuietButton
                  size="sm"
                  variant={demoApp === "solidworks" ? "primary" : "secondary"}
                  onClick={() => setDemoApp("solidworks")}
                >
                  SolidWorks
                </QuietButton>
                <QuietButton
                  size="sm"
                  variant={demoApp === "vscode" ? "primary" : "secondary"}
                  onClick={() => setDemoApp("vscode")}
                >
                  VSCode
                </QuietButton>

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
                {t(
                  "提示：点击任意按键可直接弹出编辑窗体验录入/修改；刷新页面自动恢复默认示例。",
                  "Tip: Click any key to open the live edit popover. Reloading resets to defaults.",
                )}
              </span>
            </div>

            <StackedKeymapView
              key={`${demoApp}-${locale}-${stackedView ? "stack" : selectedLayerKey}`}
              keymap={demoKeymap}
              mode="reference"
              filterLayer={activeFilterLayer}
              locale={locale}
              fourCharMode={demoFourChar}
              defaultCompactMode={true}
              defaultView="keyboard-only"
              defaultMaxExpandedLayers={2}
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
            <article className="qp-subpanel-inset flex flex-col justify-between gap-4 p-5">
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
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={WIN_DOWNLOAD_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="qp-btn qp-btn-primary qp-btn-sm no-underline"
                >
                  <Download size={13} aria-hidden="true" />
                  <span>{t("下载 Windows 安装包 (.exe)", "Download Windows (.exe)")}</span>
                </a>
                <a
                  href={RELEASE_TAG_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="qp-btn qp-btn-secondary qp-btn-sm no-underline"
                >
                  <ExternalLink size={13} aria-hidden="true" />
                  <span>{t("查看全部发行版", "All Releases")}</span>
                </a>
              </div>
            </article>

            {/* Obsidian Plugin Card + Real Obsidian Screenshot */}
            <article className="qp-subpanel-inset flex flex-col justify-between gap-4 p-5">
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <Blocks size={18} style={{ color: "var(--qp-accent-default)" }} aria-hidden="true" />
                  <h3 className="m-0 text-base font-semibold">
                    {t("Obsidian 社区插件（桌面 & 移动端）", "Obsidian Plugin (Desktop & Mobile)")}
                  </h3>
                </div>
                <p className="qp-caption m-0 leading-relaxed">
                  {t(
                    "零 Node / Tauri 依赖，完整支持桌面与移动端。在笔记中用 mamehotkey 代码块实时渲染与编辑快捷键，内置软件管理器、重命名自动更新笔记引用、剪贴板 PNG 复制与仓库回退保存。",
                    "Zero Node/Tauri dependencies — works on Desktop, iOS & Android. Render and edit mamehotkey code blocks inline, manage software files, auto-update note references on rename, and copy PNGs.",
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
                  href={RELEASE_TAG_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="qp-btn qp-btn-primary qp-btn-sm no-underline"
                >
                  <Download size={13} aria-hidden="true" />
                  <span>{t("下载插件三件套 / BRAT 安装", "Download Plugin / BRAT")}</span>
                </a>
                <QuietButton size="sm" variant="secondary" onClick={onOpenEditor}>
                  {t("在线生成代码块", "Generate Block Online")}
                </QuietButton>
              </div>
            </article>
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
            MameKeyNote v{APP_VERSION} · MIT License · mamekeynote.nywerya.xyz
          </span>
          <div className="flex items-center gap-4">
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
              className="no-underline hover:underline"
              style={{ color: "inherit" }}
            >
              GitHub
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.72)" }}
          onClick={() => setLightboxImg(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-[92vw]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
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
