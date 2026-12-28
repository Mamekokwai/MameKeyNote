import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  FolderOpen,
  HeartHandshake,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import {
  GitHubIcon,
  QuietBadge,
  QuietButton,
  QuietInput,
  QuietSegmented,
  QuietSubpanel,
} from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";
import {
  COMMUNITY_DISCORD_INVITE_URL,
  COMMUNITY_DISCORD_QR_DARK_URL,
  COMMUNITY_DISCORD_QR_LIGHT_URL,
  COMMUNITY_QQ_GROUP_NUMBER,
  COMMUNITY_QQ_GROUP_URL,
  COMMUNITY_QQ_QR_DARK_URL,
  COMMUNITY_QQ_QR_LIGHT_URL,
  KEYMAPS_REPOSITORY_URL,
  KOFI_SUPPORT_URL,
  OFFICIAL_DOWNLOAD_BASE_URL,
  PROJECT_ISSUES_URL,
  PROJECT_REPOSITORY_URL,
} from "@mamekeynote/core";
import type { DeviceSettings } from "../utils/deviceSettings.js";
import { buildDiagnosticsReport } from "../utils/diagnostics.js";
import {
  APP_BRAND_NAME,
  APP_VERSION,
  checkForAppUpdate,
  DESKTOP_INSTALLER,
  loadUpdateConfig,
  saveUpdateConfig,
  type UpdateChannel,
  type UpdateChannelConfig,
  type UpdateCheckResult,
  type UpdateInstallProgress,
  type UpdateInstaller,
} from "../utils/updateService.js";
import { ReleaseNotesModal } from "./ReleaseNotesModal.js";

const WECHAT_REWARD_IMAGE_URL = "/wechat-reward.png";
const WECHAT_REWARD_MARK_URL = "/wechat-mark.png";
const KOFI_MARK_URL = "/kofi-mark.avif";

export interface AboutDiagnosticsContext {
  readonly osInfo?: string;
  readonly runtimeInfo?: string;
  readonly recentErrors?: readonly string[];
}

export interface AboutViewProps {
  readonly onCheckUpdate?: (
    config: UpdateChannelConfig,
  ) => Promise<UpdateCheckResult>;
  /** 桌面端注入的应用内安装器；Web / Obsidian 不传则只显示下载链接。 */
  readonly installer?: UpdateInstaller;
  /** 是否运行在 exe 同级 Data 便携模式下（便携模式禁止自动运行 NSIS 安装包，改为下载便携压缩包）。 */
  readonly isPortable?: boolean;
  /** 当前数据目录路径（用于生成脱敏诊断信息）。 */
  readonly dataDir?: string | null;
  /** 当前数据目录是否为自定义路径。 */
  readonly isCustomDataDir?: boolean;
  /** 当前设备设置摘要（用于生成诊断信息）。 */
  readonly deviceSettings?: DeviceSettings | null;
  /** 可选宿主运行时诊断上下文（系统版本、WebView2 版本、最近错误日志）。 */
  readonly diagnosticsContext?: AboutDiagnosticsContext;
  /** 桌面端专有能力：在文件管理器中打开数据目录。 */
  readonly onOpenDataDir?: () => Promise<void> | void;
  /** 打开首次启动引导弹窗。 */
  readonly onOpenOnboarding?: () => void;
  /** 可选外部链接打开器（桌面端通过系统浏览器打开 https:// 链接）。 */
  readonly onOpenExternalUrl?: (url: string) => Promise<void> | void;
}

export function AboutView({
  onCheckUpdate,
  installer,
  isPortable = false,
  dataDir = null,
  isCustomDataDir = false,
  deviceSettings = null,
  diagnosticsContext,
  onOpenDataDir,
  onOpenOnboarding,
  onOpenExternalUrl,
}: AboutViewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [config, setConfig] = useState<UpdateChannelConfig>(() =>
    loadUpdateConfig(),
  );
  const [repoInput, setRepoInput] = useState(config.releaseRepo);
  const [checking, setChecking] = useState(false);
  const [configSavedHint, setConfigSavedHint] = useState<string | null>(null);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [installing, setInstalling] = useState(false);
  const [installProgress, setInstallProgress] =
    useState<UpdateInstallProgress | null>(null);
  const [installError, setInstallError] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [supportDialogOpen, setSupportDialogOpen] = useState(false);
  const [communityDialogOpen, setCommunityDialogOpen] = useState(false);
  const isDarkTheme =
    typeof document !== "undefined" &&
    document.documentElement.dataset.theme === "dark";
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false);
  const [diagNotice, setDiagNotice] = useState<string | null>(null);

  const openExternal = (url: string) => {
    if (onOpenExternalUrl) {
      void onOpenExternalUrl(url);
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  useEffect(() => {
    if (!supportDialogOpen && !communityDialogOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setSupportDialogOpen(false);
        setCommunityDialogOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [supportDialogOpen, communityDialogOpen]);

  useEffect(() => {
    if (!diagNotice) return;
    const timer = window.setTimeout(() => setDiagNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [diagNotice]);

  const handleSaveConfig = () => {
    const next: UpdateChannelConfig = {
      ...config,
      releaseRepo: repoInput.trim(),
    };
    setConfig(next);
    saveUpdateConfig(next);
    setConfigSavedHint(
      next.releaseRepo
        ? t(
            `已保存更新源仓库：${next.releaseRepo}`,
            `Update source saved: ${next.releaseRepo}`,
          )
        : t("已清空分发仓库配置", "Distribution repository configuration cleared"),
    );
  };

  const handleCheckUpdate = async () => {
    const next: UpdateChannelConfig = {
      ...config,
      releaseRepo: repoInput.trim(),
    };
    setConfig(next);
    saveUpdateConfig(next);
    setConfigSavedHint(null);
    setChecking(true);
    try {
      const checker = onCheckUpdate ?? checkForAppUpdate;
      const res = await checker(next);
      setResult(res);
    } finally {
      setChecking(false);
    }
  };

  const handleInstallUpdate = async () => {
    if (!installer || !result?.downloadUrl || installing) return;
    const isDirectExe = /\.exe$/i.test(result.downloadUrl);
    if (!result.sha256 && !isDirectExe) {
      setInstallError(
        t(
          "当前发布版本缺少校验信息，暂无法自动安装。",
          "Missing checksum for this release; automatic install is unavailable.",
        ),
      );
      return;
    }
    setInstalling(true);
    setInstallError(null);
    setInstallProgress({
      phase: "downloading",
      downloaded: 0,
      total: 0,
      percent: 0,
    });
    try {
      await installer.install({
        url: result.downloadUrl,
        fallbackUrl: result.fallbackUrl,
        sha256: result.sha256 ?? "",
        fileName: result.installerFileName ?? DESKTOP_INSTALLER.windowsFileName,
        onProgress: setInstallProgress,
      });
      setInstallProgress({
        phase: "done",
        downloaded: 0,
        total: 0,
        percent: 100,
      });
    } catch (error) {
      setInstallError(error instanceof Error ? error.message : String(error));
    } finally {
      setInstalling(false);
    }
  };

  const handleCopyDiagnostics = async () => {
    const report = buildDiagnosticsReport({
      appVersion: APP_VERSION,
      osInfo: diagnosticsContext?.osInfo,
      runtimeInfo: diagnosticsContext?.runtimeInfo,
      isPortable,
      isCustomDataDir,
      dataDir,
      deviceSettings,
      recentErrors: diagnosticsContext?.recentErrors,
      locale,
    });
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(report);
        setDiagNotice(
          t(
            "已复制，可粘贴到问题反馈中",
            "Copied — ready to paste into an issue report",
          ),
        );
      } else {
        setDiagNotice(
          t("当前环境不支持自动写入剪贴板", "Clipboard write unavailable"),
        );
      }
    } catch {
      setDiagNotice(
        t("复制失败，请检查剪贴板权限", "Copy failed — check clipboard permissions"),
      );
    }
  };

  const releasesUrl = `${PROJECT_REPOSITORY_URL}/releases`;
  const licenseUrl = `${PROJECT_REPOSITORY_URL}/blob/master/LICENSE`;

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-4 pb-6">
      {/* 1. 顶部概览卡片：软件名、版本号、一句话简介 + 右侧「检查更新」主按钮 + 3 条要点 */}
      <section className="qp-panel qp-about-section flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/mamekeynote-icon.svg"
              alt=""
              aria-hidden="true"
              className="h-10 w-10 shrink-0 rounded-lg"
              draggable={false}
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="qp-page-title m-0">{APP_BRAND_NAME}</h1>
                <button
                  type="button"
                  onClick={() => setReleaseNotesOpen(true)}
                  title={t("查看当前版本更新内容", "View release notes")}
                  className="qp-titlebar-version-pill"
                >
                  v{APP_VERSION}
                </button>
              </div>
              <p className="qp-caption m-0 truncate">
                {t(
                  "快捷键可视化记录与速查工具 · 本地优先",
                  "Visual keyboard shortcut organizer · Local-first",
                )}
              </p>
            </div>
          </div>

          <QuietButton
            size="sm"
            variant="primary"
            loading={checking}
            icon={<RefreshCw size={13} />}
            onClick={() => void handleCheckUpdate()}
          >
            {t("检查更新", "Check for Updates")}
          </QuietButton>
        </div>

        <ul
          className="m-0 grid list-none grid-cols-1 gap-2 p-0 pt-3 text-xs sm:grid-cols-3"
          style={{ borderTop: "1px solid var(--qp-border-subtle)" }}
        >
          <li className="qp-feature-card flex min-w-0 flex-col gap-1 p-3">
            <span className="qp-feature-card-title font-semibold">
              {t("可视化记录", "Visual Recording")}
            </span>
            <span className="qp-caption leading-relaxed">
              {t(
                "在键盘图上点选按键，按软件整理操作名、简称与备注。",
                "Click keys on the visual board to record actions and notes per app.",
              )}
            </span>
          </li>
          <li className="qp-feature-card flex min-w-0 flex-col gap-1 p-3">
            <span className="qp-feature-card-title font-semibold">
              {t("分层搜索与导出", "Layers, Search & Export")}
            </span>
            <span className="qp-caption leading-relaxed">
              {t(
                "支持修饰键分层、多层配列、拼音搜索与高清图片导出。",
                "Modifier layers, custom layouts, instant search, and crisp SVG/PNG export.",
              )}
            </span>
          </li>
          <li className="qp-feature-card flex min-w-0 flex-col gap-1 p-3">
            <span className="qp-feature-card-title font-semibold">
              {t("本地存储与 Obsidian", "Local JSON & Obsidian")}
            </span>
            <span className="qp-caption leading-relaxed">
              {t(
                "数据以纯 JSON 保存在本地目录，也可直接内嵌到 Obsidian 笔记。",
                "Stored as plain JSON on disk and embeddable inside Obsidian notes.",
              )}
            </span>
          </li>
        </ul>
      </section>

      {/* 2. 更新卡片：版本通道 + 更新结果/进度 + 折叠「高级」更新源 */}
      <QuietSubpanel
        title={t("软件更新", "Software Updates")}
        className="qp-about-section"
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="qp-body font-medium">
                {t("当前版本", "Installed version")}
                {t("：", ": ")}v{APP_VERSION}
                {isPortable
                  ? t("（便携模式）", " (Portable)")
                  : ""}
              </span>
              <span className="qp-caption">
                {isPortable
                  ? t(
                      "便携模式下发现新版本后可下载绿色压缩包覆盖更新。",
                      "In portable mode, download the portable ZIP to update.",
                    )
                  : t(
                      "自动下载、校验 SHA-256 并静默安装新版本。",
                      "Downloads, verifies SHA-256, and installs updates silently.",
                    )}
              </span>
            </div>
            <QuietSegmented<UpdateChannel>
              ariaLabel={t("更新通道", "Update channel")}
              value={config.channel}
              onChange={(channel) => {
                const next = { ...config, channel };
                setConfig(next);
                saveUpdateConfig(next);
              }}
              options={[
                { value: "stable", label: t("稳定版", "Stable") },
                { value: "beta", label: t("测试版", "Beta") },
              ]}
            />
          </div>

          {result ? (
            <div
              role="status"
              className="qp-subpanel-inset flex flex-col gap-2"
              style={{
                borderColor:
                  result.status === "available" ||
                  result.status === "up-to-date"
                    ? "var(--qp-status-ready)"
                    : result.status === "error"
                      ? "var(--qp-status-danger)"
                      : "var(--qp-border-strong)",
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  {result.status === "available" ? (
                    <Download
                      size={14}
                      style={{ color: "var(--qp-status-ready)" }}
                    />
                  ) : result.status === "up-to-date" ? (
                    <CheckCircle2
                      size={14}
                      style={{ color: "var(--qp-status-ready)" }}
                    />
                  ) : null}
                  <span>{result.message}</span>
                </div>
                {result.latestVersion ? (
                  <QuietBadge
                    tone={result.status === "available" ? "ready" : "neutral"}
                  >
                    v{result.latestVersion}
                  </QuietBadge>
                ) : null}
              </div>

              {result.releaseNotes ? (
                <p className="qp-caption m-0 whitespace-pre-wrap">
                  {result.releaseNotes}
                </p>
              ) : null}

              {result.downloadUrl ? (
                <div className="flex flex-col gap-2">
                  {isPortable && result.status === "available" ? (
                    <div
                      className="flex flex-col gap-1.5"
                      data-testid="portable-update-guide"
                    >
                      <p className="qp-caption m-0 text-xs">
                        {t(
                          "当前为便携模式：请下载新版绿色压缩包覆盖 exe（保留 Data 文件夹即可保留全部配置）。",
                          "Portable mode active: download the new portable ZIP and replace the exe (keep your Data folder).",
                        )}
                      </p>
                      <QuietButton
                        size="sm"
                        variant="primary"
                        icon={<Download size={12} />}
                        onClick={() => {
                          const portableUrl = `${OFFICIAL_DOWNLOAD_BASE_URL}/MameKeyNote_${result.latestVersion}_x64-portable.zip`;
                          openExternal(portableUrl);
                        }}
                      >
                        {t("下载新版便携压缩包 (.zip)", "Download Portable ZIP")}
                      </QuietButton>
                    </div>
                  ) : installer ? (
                    <div className="flex flex-col gap-1.5">
                      <QuietButton
                        size="sm"
                        variant="primary"
                        loading={installing}
                        disabled={installing || result.status !== "available"}
                        icon={<Download size={12} />}
                        onClick={() => void handleInstallUpdate()}
                      >
                        {result.status === "available"
                          ? t("下载并安装更新", "Download & Install")
                          : t("已是最新版本", "Up to date")}
                      </QuietButton>
                      {installProgress ? (
                        <div className="qp-caption m-0 flex flex-col gap-1">
                          <span>
                            {installProgress.phase === "downloading"
                              ? installProgress.percent >= 0
                                ? `${t("正在下载更新…", "Downloading update…")} ${installProgress.percent}%`
                                : t("正在下载更新…", "Downloading update…")
                              : installProgress.phase === "verifying"
                                ? t("正在校验文件…", "Verifying package…")
                                : installProgress.phase === "installing"
                                  ? t(
                                      "正在静默安装并启动…",
                                      "Installing silently and launching…",
                                    )
                                  : t(
                                      "更新已启动，正在打开新版本。",
                                      "Update started, launching now.",
                                    )}
                          </span>
                          {installProgress.phase === "downloading" &&
                          installProgress.percent >= 0 ? (
                            <div
                              role="progressbar"
                              aria-valuenow={installProgress.percent}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              className="qp-subpanel-inset"
                              style={{
                                height: 6,
                                padding: 0,
                                overflow: "hidden",
                              }}
                            >
                              <div
                                style={{
                                  width: `${installProgress.percent}%`,
                                  height: "100%",
                                  backgroundColor: "var(--qp-accent-default)",
                                }}
                              />
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                      {installError ? (
                        <div
                          role="alert"
                          className="qp-caption m-0"
                          style={{ color: "var(--qp-status-danger)" }}
                        >
                          {installError}
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <QuietButton
                      size="sm"
                      variant="primary"
                      disabled={result.status !== "available"}
                      icon={<Download size={12} />}
                      onClick={() => {
                        if (result.downloadUrl) {
                          openExternal(result.downloadUrl);
                        }
                      }}
                    >
                      {result.status === "available"
                        ? t("下载更新", "Download Update")
                        : t("已是最新版本", "Up to date")}
                    </QuietButton>
                  )}
                  {result.sha256 ? (
                    <div className="qp-caption m-0 flex flex-wrap items-center gap-1.5">
                      <ShieldCheck size={12} aria-hidden="true" />
                      <span>SHA256</span>
                      <code className="qp-mono break-all select-all">
                        {result.sha256}
                      </code>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          <div
            className="flex flex-col gap-2 pt-2"
            style={{ borderTop: "1px solid var(--qp-border-subtle)" }}
          >
            <button
              type="button"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((v) => !v)}
              className="qp-btn qp-btn-ghost qp-btn-sm flex items-center gap-1.5 self-start font-semibold"
            >
              <span>{advancedOpen ? "▾" : "▸"}</span>
              <span>{t("高级", "Advanced")}</span>
              <span className="qp-caption font-normal">
                {t("· 更新源设置", "· Update source")}
              </span>
            </button>
            {advancedOpen ? (
              <>
                <div className="flex flex-wrap items-end gap-2">
                  <QuietInput
                    label={t(
                      "公开分发仓库（格式 owner/repo）",
                      "Public release repo (owner/repo)",
                    )}
                    placeholder={t(
                      "例如：owner/mamekeynote-releases（留空使用官方源）",
                      "e.g. owner/mamekeynote-releases (blank for official)",
                    )}
                    value={repoInput}
                    onChange={(e) => {
                      setRepoInput(e.target.value);
                      setConfigSavedHint(null);
                    }}
                    className="min-w-[200px] flex-1"
                  />
                  <QuietButton
                    size="md"
                    variant="secondary"
                    onClick={handleSaveConfig}
                  >
                    {t("保存配置", "Save config")}
                  </QuietButton>
                </div>
                {configSavedHint ? (
                  <div
                    className="qp-caption"
                    style={{ color: "var(--qp-status-ready)" }}
                  >
                    {configSavedHint}
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </QuietSubpanel>

      {/* 3. 诊断、目录、更新内容与外链 / 许可证 */}
      <QuietSubpanel
        title={t("诊断与资源", "Diagnostics & Resources")}
        className="qp-about-section"
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <QuietButton
              size="sm"
              variant="secondary"
              icon={
                diagNotice ? (
                  <Check size={13} aria-hidden="true" />
                ) : (
                  <ClipboardCopy size={13} aria-hidden="true" />
                )
              }
              onClick={() => void handleCopyDiagnostics()}
            >
              {t("复制诊断信息", "Copy Diagnostics")}
            </QuietButton>
            {onOpenDataDir ? (
              <QuietButton
                size="sm"
                variant="secondary"
                icon={<FolderOpen size={13} aria-hidden="true" />}
                onClick={() => void onOpenDataDir()}
              >
                {t("打开数据目录", "Open Data Folder")}
              </QuietButton>
            ) : null}
            <QuietButton
              size="sm"
              variant="secondary"
              icon={<Sparkles size={13} aria-hidden="true" />}
              onClick={() => setReleaseNotesOpen(true)}
            >
              {t("更新内容", "What's New")}
            </QuietButton>
            {onOpenOnboarding ? (
              <QuietButton
                size="sm"
                variant="secondary"
                icon={<Sparkles size={13} aria-hidden="true" />}
                onClick={onOpenOnboarding}
              >
                {t("首次启动引导", "First-Run Guide")}
              </QuietButton>
            ) : null}
          </div>

          {diagNotice ? (
            <div
              role="status"
              data-testid="diagnostics-copied-notice"
              className="qp-caption m-0"
              style={{ color: "var(--qp-status-ready)" }}
            >
              {diagNotice}
            </div>
          ) : null}

          <div
            className="flex flex-wrap items-center gap-1.5 pt-2"
            style={{ borderTop: "1px solid var(--qp-border-subtle)" }}
          >
            <a
              href={PROJECT_REPOSITORY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="qp-btn qp-btn-ghost qp-btn-sm no-underline"
            >
              <GitHubIcon size={13} />
              <span>GitHub</span>
            </a>
            <a
              href={PROJECT_ISSUES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="qp-btn qp-btn-ghost qp-btn-sm no-underline"
            >
              <MessageSquare size={13} aria-hidden="true" />
              <span>{t("问题反馈", "Feedback")}</span>
            </a>
            <a
              href={releasesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="qp-btn qp-btn-ghost qp-btn-sm no-underline"
            >
              <ExternalLink size={13} aria-hidden="true" />
              <span>{t("更新日志", "Changelog")}</span>
            </a>
            <QuietButton
              size="sm"
              variant="ghost"
              icon={<Users size={13} />}
              onClick={() => setCommunityDialogOpen(true)}
            >
              {t("交流社群（QQ / Discord）", "Community")}
            </QuietButton>
            <QuietButton
              size="sm"
              variant="ghost"
              icon={<HeartHandshake size={13} />}
              onClick={() => setSupportDialogOpen(true)}
            >
              {t("赞助项目", "Sponsor")}
            </QuietButton>
          </div>

          <div
            className="qp-caption m-0 flex flex-wrap items-center gap-x-2 gap-y-1 pt-2"
            style={{ borderTop: "1px solid var(--qp-border-subtle)" }}
          >
            <span>{t("许可协议：", "Licenses: ")}</span>
            <a
              href={licenseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
              style={{ color: "var(--qp-text-secondary)" }}
            >
              {t("软件开源协议 (MIT)", "Software License (MIT)")}
            </a>
            <span aria-hidden="true">·</span>
            <a
              href={KEYMAPS_REPOSITORY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
              style={{ color: "var(--qp-text-secondary)" }}
            >
              {t("商店键位数据 (CC BY 4.0)", "Store Keymaps (CC BY 4.0)")}
            </a>
          </div>
        </div>
      </QuietSubpanel>

      <ReleaseNotesModal
        open={releaseNotesOpen}
        onClose={() => setReleaseNotesOpen(false)}
        onOpenExternalUrl={onOpenExternalUrl}
      />

      {communityDialogOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.42)" }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCommunityDialogOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("加入 MameKeyNote 交流社群", "Join MameKeyNote Community")}
            className="qp-panel flex w-full max-w-lg flex-col gap-4 p-5"
            style={{ boxShadow: "var(--qp-shadow-overlay)" }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="qp-section-title m-0">
                  {t("加入官方交流社群", "Official Community")}
                </h2>
                <p className="qp-caption mt-1 mb-0">
                  {t(
                    "交流快捷键配置、分享 KLE/VIA/QMK 配列或提交新软件收录建议。",
                    "Share keymaps, custom KLE/VIA/QMK layouts, or request new apps.",
                  )}
                </p>
              </div>
              <button
                type="button"
                aria-label={t("关闭社群弹窗", "Close community dialog")}
                onClick={() => setCommunityDialogOpen(false)}
                className="qp-btn qp-btn-ghost qp-btn-sm px-1.5"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="mkn-sponsor-wrap">
              <div className="mkn-sponsor-grid">
                <article className="mkn-sponsor-card">
                  <h4 className="m-0 text-sm font-semibold">
                    {t(`QQ 交流群 · ${COMMUNITY_QQ_GROUP_NUMBER}`, `QQ Group · ${COMMUNITY_QQ_GROUP_NUMBER}`)}
                  </h4>
                  <div className="mkn-sponsor-qr-frame">
                    <img
                      src={
                        isDarkTheme
                          ? COMMUNITY_QQ_QR_DARK_URL
                          : COMMUNITY_QQ_QR_LIGHT_URL
                      }
                      loading="lazy"
                      decoding="async"
                      alt={t("MameKeyNote 官方 QQ 交流群二维码", "MameKeyNote QQ Group QR")}
                      draggable={false}
                      className="mkn-sponsor-qr"
                    />
                  </div>
                  <a
                    href={COMMUNITY_QQ_GROUP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mkn-sponsor-kofi-btn"
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                    <span>{t("直达 QQ 群", "Open QQ Group")}</span>
                  </a>
                </article>

                <article className="mkn-sponsor-card">
                  <h4 className="m-0 text-sm font-semibold">Discord</h4>
                  <div className="mkn-sponsor-qr-frame">
                    <img
                      src={
                        isDarkTheme
                          ? COMMUNITY_DISCORD_QR_DARK_URL
                          : COMMUNITY_DISCORD_QR_LIGHT_URL
                      }
                      loading="lazy"
                      decoding="async"
                      alt={t("MameKeyNote 官方 Discord 社区二维码", "MameKeyNote Discord QR")}
                      draggable={false}
                      className="mkn-sponsor-qr"
                    />
                  </div>
                  <a
                    href={COMMUNITY_DISCORD_INVITE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mkn-sponsor-kofi-btn"
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                    <span>{t("加入 Discord", "Join Discord")}</span>
                  </a>
                </article>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {supportDialogOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.42)" }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSupportDialogOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("赞助项目", "Sponsor")}
            className="qp-panel flex w-full max-w-lg flex-col gap-4 p-5"
            style={{ boxShadow: "var(--qp-shadow-overlay)" }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="qp-section-title m-0">
                  {t("赞助项目", "Sponsor")}
                </h2>
                <p className="qp-caption mt-1 mb-0">
                  {t(
                    "MameKeyNote 是免费的开源工具，赞助完全自愿，不影响任何功能。",
                    "MameKeyNote is free and open source. Sponsoring is entirely voluntary and does not affect any feature.",
                  )}
                </p>
              </div>
              <button
                type="button"
                aria-label={t("关闭赞助弹窗", "Close sponsor dialog")}
                onClick={() => setSupportDialogOpen(false)}
                className="qp-btn qp-btn-ghost qp-btn-sm px-1.5"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="mkn-sponsor-wrap">
              <div className="mkn-sponsor-grid">
                {(() => {
                  const wechatCard = (
                    <article key="wechat" className="mkn-sponsor-card">
                      <div className="flex items-center justify-center gap-2">
                        <img
                          src={WECHAT_REWARD_MARK_URL}
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                          className="h-4 w-4 object-contain"
                        />
                        <h4 className="m-0 text-sm font-semibold">
                          {t("微信赞赏", "WeChat Reward")}
                        </h4>
                      </div>
                      <div className="mkn-sponsor-qr-frame">
                        <img
                          src={WECHAT_REWARD_IMAGE_URL}
                  loading="lazy"
                  decoding="async"
                          alt={t(
                            "微信赞赏码，扫码支持 MameKeyNote",
                            "WeChat reward QR code",
                          )}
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
                      <h4 className="m-0 text-sm font-semibold">Ko-fi</h4>
                      <img
                        src={KOFI_MARK_URL}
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
                        href={KOFI_SUPPORT_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mkn-sponsor-kofi-btn"
                      >
                        <ExternalLink size={14} aria-hidden="true" />
                        <span>{t("前往 Ko-fi 支持", "Support on Ko-fi")}</span>
                      </a>
                    </article>
                  );

                  return locale === "en"
                    ? [kofiCard, wechatCard]
                    : [wechatCard, kofiCard];
                })()}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
