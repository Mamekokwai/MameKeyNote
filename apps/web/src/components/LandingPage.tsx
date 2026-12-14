import { useState } from "react";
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
  SlidersHorizontal,
  Sparkles,
  Sun,
} from "lucide-react";
import type { ResolvedLocale } from "@mamekeynote/core";
import {
  APP_VERSION,
  pickText,
  QuietBadge,
  QuietButton,
  StackedKeymapView,
  type ThemeVariant,
} from "@mamekeynote/ui";
import { DEMO_SOLIDWORKS, DEMO_VSCODE } from "../storage/webStorage.js";

const REPO_URL = "https://github.com/Mamekokwai/MameKeyNote";
const RELEASE_TAG_URL = `${REPO_URL}/releases/tag/${APP_VERSION}`;
const WIN_DOWNLOAD_URL = `${REPO_URL}/releases/download/${APP_VERSION}/MameKeyNote_${APP_VERSION}_x64-setup.exe`;
const KOFI_URL = "https://ko-fi.com/nywerya";

export interface LandingPageProps {
  readonly locale: ResolvedLocale;
  readonly themeVariant: ThemeVariant;
  readonly onToggleLocale: () => void;
  readonly onToggleTheme: () => void;
  readonly onOpenEditor: () => void;
}

export function LandingPage({
  locale,
  themeVariant,
  onToggleLocale,
  onToggleTheme,
  onOpenEditor,
}: LandingPageProps) {
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [demoApp, setDemoApp] = useState<"solidworks" | "vscode">("solidworks");
  const [demoFourChar, setDemoFourChar] = useState(true);

  const activeDemo = demoApp === "solidworks" ? DEMO_SOLIDWORKS : DEMO_VSCODE;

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
      title: t("四字描述双排键帽", "4-Char Two-Row Keycaps"),
      desc: t(
        "开启后自动将键帽操作名排为上 2 下 2 / 上 2 下 1，告别省略号；原始数据与下方列表仍完整保留全文。",
        "Optional 2-row keycap layout (2+2 / 2+1) keeps keycaps crisp while preserving full text in data and lists.",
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
        <div className="mkn-web-container flex h-14 items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-md"
              style={{
                backgroundColor: "var(--qp-accent-default)",
                color: "var(--qp-text-on-accent)",
              }}
            >
              <Keyboard size={16} aria-hidden="true" />
            </span>
            <span className="text-sm font-bold tracking-tight">MameKeyNote</span>
            <QuietBadge tone="neutral">v{APP_VERSION}</QuietBadge>
          </div>

          <nav
            aria-label={t("页面导航", "Page navigation")}
            className="hidden items-center gap-5 text-xs font-medium md:flex"
            style={{ color: "var(--qp-text-secondary)" }}
          >
            <a href="#preview" className="no-underline hover:underline" style={{ color: "inherit" }}>
              {t("在线预览", "Live Demo")}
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
            <QuietButton
              size="sm"
              variant="primary"
              onClick={onOpenEditor}
            >
              {t("在线编辑器", "Online Editor")}
              <ArrowRight size={13} aria-hidden="true" />
            </QuietButton>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mkn-web-grid-bg border-b py-14 md:py-20" style={{ borderColor: "var(--qp-border-subtle)" }}>
        <div className="mkn-web-container flex flex-col items-center text-center">
          <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
            <QuietBadge tone="ready">{t("开源免费 · MIT", "Open Source · MIT")}</QuietBadge>
            <QuietBadge tone="neutral">{t("Tauri v2 桌面端", "Tauri v2 Desktop")}</QuietBadge>
            <QuietBadge tone="neutral">{t("Obsidian 桌面 & 移动端插件", "Obsidian Desktop & Mobile")}</QuietBadge>
          </div>

          <h1 className="m-0 max-w-3xl text-3xl font-bold tracking-tight md:text-5xl">
            {t(
              "把每个软件的快捷键，画在键盘上",
              "Map every app's shortcuts right onto the keyboard",
            )}
          </h1>

          <p
            className="mt-4 mb-0 max-w-2xl text-sm leading-relaxed md:text-base"
            style={{ color: "var(--qp-text-secondary)" }}
          >
            {t(
              "MameKeyNote 是一款本地优先、零数据库的快捷键可视化记录工具。提供独立桌面端、Obsidian 双向编辑插件与零安装在线编辑器，支持修饰键分层、PNG/SVG 纯净出图与 KLE 自定义配列。",
              "A local-first, zero-database visual shortcut organizer. Available as a Tauri desktop app, an Obsidian plugin (Desktop & Mobile), and a browser-based online editor with clean SVG/PNG export and KLE layout import.",
            )}
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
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
              <span>{t(`下载 Windows 版 (v${APP_VERSION})`, `Download Windows (v${APP_VERSION})`)}</span>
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
      </section>

      {/* Interactive Live Preview Section */}
      <section id="preview" className="py-12 md:py-16">
        <div className="mkn-web-container flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="m-0 text-xl font-bold">
                {t("交互式实时预览（与 Obsidian 插件完全同源）", "Interactive Live Preview")}
              </h2>
              <p className="qp-caption mt-1 mb-0">
                {t(
                  "直接点击按键、切换紧凑模式、搜索过滤或体验「四字描述」与「复制图片」",
                  "Click keys, toggle compact mode, filter by search, or test 4-char keycaps & PNG copy right here.",
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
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
              <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={demoFourChar}
                  onChange={(e) => setDemoFourChar(e.target.checked)}
                />
                <span>{t("四字描述", "4-char mode")}</span>
              </label>
            </div>
          </div>

          <div
            className="qp-panel p-4"
            style={{ backgroundColor: "var(--qp-bg-panel)" }}
          >
            <StackedKeymapView
              key={`${demoApp}-${locale}`}
              keymap={activeDemo}
              mode="inline"
              locale={locale}
              fourCharMode={demoFourChar}
              defaultCompactMode={true}
              defaultExportTheme={themeVariant}
            />
          </div>
        </div>
      </section>

      {/* Desktop App & Obsidian Plugin Dual Cards */}
      <section
        id="platforms"
        className="border-y py-12 md:py-16"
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
                "Powered by the same core engine and plain JSON format. Use each standalone or share one folder inside your Obsidian vault.",
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Desktop Card */}
            <article className="qp-subpanel-inset flex flex-col justify-between gap-4 p-5">
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2">
                  <Monitor size={18} style={{ color: "var(--qp-accent-default)" }} aria-hidden="true" />
                  <h3 className="m-0 text-base font-semibold">
                    {t("MameKeyNote 桌面端（Tauri v2）", "MameKeyNote Desktop (Tauri v2)")}
                  </h3>
                </div>
                <p className="qp-caption m-0 leading-relaxed">
                  {t(
                    "原生轻量安装包（约 2.2 MB），支持自定义数据目录（一键定位 .obsidian 仓库并复制引用代码块）、11 套 Quiet Pro 主题色卡、系统字体读取、系统回收站安全删除与 PNG / SVG 导出。",
                    "Lightweight native installer (~2.2 MB) with custom vault folders, 11 Quiet Pro themes, system font picker, OS Recycle Bin deletion, and PNG/SVG export.",
                  )}
                </p>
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

            {/* Obsidian Plugin Card */}
            <article className="qp-subpanel-inset flex flex-col justify-between gap-4 p-5">
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2">
                  <Blocks size={18} style={{ color: "var(--qp-accent-default)" }} aria-hidden="true" />
                  <h3 className="m-0 text-base font-semibold">
                    {t("Obsidian 社区插件（桌面 & 移动端）", "Obsidian Plugin (Desktop & Mobile)")}
                  </h3>
                </div>
                <p className="qp-caption m-0 leading-relaxed">
                  {t(
                    "零 Node / Tauri 依赖，完整支持手机与平板。在笔记中用 mamehotkey 代码块实时渲染与编辑快捷键，内置软件管理器、重命名自动更新笔记引用、剪贴板 PNG 复制与仓库回退保存。",
                    "Zero Node/Tauri dependencies — works on Desktop, iOS & Android. Render and edit mamehotkey code blocks inline, manage software files, auto-update note references on rename, and copy PNGs.",
                  )}
                </p>
                <pre
                  className="m-0 overflow-x-auto rounded-md p-2.5 text-xs"
                  style={{
                    backgroundColor: "var(--qp-bg-app)",
                    border: "1px solid var(--qp-border-subtle)",
                    fontFamily: "var(--qp-font-mono)",
                  }}
                >
{`\`\`\`mamehotkey
file: _Keymaps/SolidWorks.json
\`\`\``}
                </pre>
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

      {/* Sponsor Section (EmbedPix Style) */}
      <section
        id="sponsor"
        className="border-t py-12 md:py-16"
        style={{
          borderColor: "var(--qp-border-subtle)",
          backgroundColor: "var(--qp-bg-panel)",
        }}
      >
        <div className="mkn-web-container flex flex-col gap-5">
          <div className="flex items-center gap-2">
            <HeartHandshake size={18} style={{ color: "var(--qp-accent-default)" }} aria-hidden="true" />
            <h2 className="m-0 text-xl font-bold">{t("赞助项目", "Sponsor MameKeyNote")}</h2>
          </div>
          <p className="qp-caption m-0 max-w-2xl">
            {t(
              "MameKeyNote 是免费的开源工具，赞助完全自愿，不影响任何功能。如果它对你的日常工作或笔记流有帮助，欢迎请作者喝一杯咖啡。",
              "MameKeyNote is free and open-source. Sponsorship is completely optional and never gates any feature.",
            )}
          </p>

          <div className="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="qp-subpanel-inset flex flex-col items-center gap-3 p-4">
              <div className="flex items-center gap-2">
                <img
                  src="/wechat-mark.png"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="h-4 w-4 object-contain"
                />
                <span className="text-xs font-semibold">{t("微信赞赏", "WeChat Reward")}</span>
              </div>
              <img
                src="/wechat-reward.png"
                alt={t("微信赞赏码", "WeChat Reward QR Code")}
                draggable={false}
                className="block max-h-52 w-auto max-w-full rounded object-contain"
              />
            </div>

            <div className="qp-subpanel-inset flex flex-col justify-between gap-4 p-4">
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <img
                    src="/kofi-mark.avif"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-4 w-4 object-contain"
                  />
                  <span className="text-xs font-semibold">Ko-fi</span>
                </div>
                <p className="qp-caption m-0 leading-relaxed">
                  {t(
                    "喜欢 MameKeyNote 的话，也可以在 Ko-fi 上支持后续更新与跨平台维护。",
                    "Enjoying MameKeyNote? Support ongoing development with a coffee on Ko-fi.",
                  )}
                </p>
              </div>
              <a
                href={KOFI_URL}
                target="_blank"
                rel="noreferrer"
                className="qp-btn qp-btn-primary qp-btn-sm justify-center no-underline"
              >
                <ExternalLink size={12} aria-hidden="true" />
                <span>Open Ko-fi</span>
              </a>
            </div>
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
    </div>
  );
}
