import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  HeartHandshake,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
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
  KOFI_SUPPORT_URL,
  OFFICIAL_DOWNLOAD_BASE_URL,
  PROJECT_ISSUES_URL,
  PROJECT_REPOSITORY_URL,
} from "@mamekeynote/core";
import {
  APP_BRAND_NAME,
  APP_SUBTITLE,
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

const WECHAT_REWARD_IMAGE_URL = "/wechat-reward.png";
const WECHAT_REWARD_MARK_URL = "/wechat-mark.png";
const KOFI_MARK_URL = "/kofi-mark.avif";

export interface AboutViewProps {
  readonly onCheckUpdate?: (
    config: UpdateChannelConfig,
  ) => Promise<UpdateCheckResult>;
  /** 桌面端注入的应用内安装器；Web / Obsidian 不传则只显示下载链接。 */
  readonly installer?: UpdateInstaller;
  /** 是否运行在 exe 同级 Data 便携模式下（便携模式禁止自动运行 NSIS 安装包，改为下载便携压缩包）。 */
  readonly isPortable?: boolean;
  /** 可选外部链接打开器（桌面端通过系统浏览器打开 https:// 链接）。 */
  readonly onOpenExternalUrl?: (url: string) => Promise<void> | void;
}

export function AboutView({
  onCheckUpdate,
  installer,
  isPortable = false,
  onOpenExternalUrl,
}: AboutViewProps) {
  const openExternal = (url: string) => {
    if (onOpenExternalUrl) {
      void onOpenExternalUrl(url);
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };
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

  useEffect(() => {
    if (!supportDialogOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setSupportDialogOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [supportDialogOpen]);

  const handleSaveConfig = () => {
    const next: UpdateChannelConfig = {
      ...config,
      releaseRepo: repoInput.trim(),
    };
    setConfig(next);
    saveUpdateConfig(next);
    setConfigSavedHint(
      next.releaseRepo
        ? t(`已保存更新源仓库：${next.releaseRepo}`, `Update source saved: ${next.releaseRepo}`)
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
    setInstallProgress({ phase: "downloading", downloaded: 0, total: 0, percent: 0 });
    try {
      await installer.install({
        url: result.downloadUrl,
        fallbackUrl: result.fallbackUrl,
        sha256: result.sha256 ?? "",
        fileName: result.installerFileName ?? DESKTOP_INSTALLER.windowsFileName,
        onProgress: setInstallProgress,
      });
      setInstallProgress({ phase: "done", downloaded: 0, total: 0, percent: 100 });
    } catch (error) {
      setInstallError(error instanceof Error ? error.message : String(error));
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <header className="qp-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <h1 className="qp-page-title m-0">{t("关于与更新", "About & Updates")}</h1>
          <QuietBadge tone="ready">v{APP_VERSION}</QuietBadge>
        </div>
        <span className="qp-caption">
          {t(
            "本地优先 · 数据由你掌控",
            "Local-first · Your data stays yours",
          )}
        </span>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        {/* Left Column: Product info & v1 scope */}
        <div className="flex min-w-0 flex-col gap-4">
          <QuietSubpanel title={t("关于 MameKeyNote", "About MameKeyNote")}>
            <div className="flex flex-col gap-3 text-xs leading-relaxed">
              <div className="flex flex-wrap items-center gap-2">
                <span className="qp-section-title">{APP_BRAND_NAME}</span>
                <QuietBadge tone="neutral">v{APP_VERSION}</QuietBadge>
                <span className="qp-caption">{APP_SUBTITLE}</span>
              </div>
              <p className="qp-caption m-0">
                {t(
                  "在键盘图上点击按键，记录每个软件的操作名与备注，支持修饰键分层、快速搜索和一键导出高清图片。数据以 JSON 保存在你指定的目录，也可以作为 Obsidian 插件在笔记里直接使用。",
                  "Record actions on a visual keyboard per app, with modifier layers, search, and crisp image export. Data is stored as JSON in your own folder and works as an Obsidian plugin too.",
                )}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a href={PROJECT_REPOSITORY_URL} target="_blank" rel="noreferrer" className="qp-btn qp-btn-secondary qp-btn-sm no-underline">
                  <GitHubIcon size={13} />
                  <span>GitHub</span>
                </a>
                <a href={PROJECT_ISSUES_URL} target="_blank" rel="noreferrer" className="qp-btn qp-btn-secondary qp-btn-sm no-underline">
                  <MessageSquare size={13} aria-hidden="true" />
                  <span>{t("问题反馈", "Feedback")}</span>
                </a>
                <QuietButton size="sm" variant="primary" icon={<HeartHandshake size={13} />} onClick={() => setSupportDialogOpen(true)}>
                  {t("赞助项目", "Sponsor")}
                </QuietButton>
              </div>
            </div>
          </QuietSubpanel>
        </div>

        {/* Right Column: GitHub Releases Update Check */}
        <div className="flex min-w-0 flex-col gap-4">
          <QuietSubpanel
            title={t("检查更新", "Check for Updates")}
            action={
              <QuietButton
                size="sm"
                variant="primary"
                loading={checking}
                icon={<RefreshCw size={12} />}
                onClick={() => void handleCheckUpdate()}
              >
                {t("检查更新", "Check for Updates")}
              </QuietButton>
            }
          >
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-col">
                  <span className="qp-body font-medium">
                    {t("当前安装版本", "Installed version")}
                    {t("：", ": ")}v{APP_VERSION}
                  </span>
                  <span className="qp-caption">
                    {t("自动下载校验并静默安装新版本。", "Downloads, verifies, and installs updates silently.")}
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

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  aria-expanded={advancedOpen}
                  onClick={() => setAdvancedOpen((v) => !v)}
                  className="qp-btn qp-btn-ghost qp-btn-sm flex items-center gap-1.5 self-start"
                >
                  {advancedOpen ? "▾" : "▸"} {t("高级：更新源设置", "Advanced: update source")}
                </button>
                {advancedOpen ? (
                  <>
                    <div className="flex flex-wrap items-end gap-2">
                      <QuietInput
                        label={t("公开分发仓库（格式 owner/repo）", "Public release repo (owner/repo)")}
                        placeholder={t("例如：owner/mamekeynote-releases（暂未配置可留空）", "e.g. owner/mamekeynote-releases (leave blank if unconfigured)")}
                        value={repoInput}
                        onChange={(e) => {
                          setRepoInput(e.target.value);
                          setConfigSavedHint(null);
                        }}
                        className="min-w-[200px] flex-1"
                      />
                      <QuietButton size="md" variant="secondary" onClick={handleSaveConfig}>
                        {t("保存配置", "Save config")}
                      </QuietButton>
                    </div>
                    {configSavedHint ? (
                      <div className="qp-caption" style={{ color: "var(--qp-status-ready)" }}>
                        {configSavedHint}
                      </div>
                    ) : null}
                  </>
                ) : null}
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
                        tone={
                          result.status === "available" ? "ready" : "neutral"
                        }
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
                        <div className="flex flex-col gap-1.5" data-testid="portable-update-guide">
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
                              ? t("更新", "Update")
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
                                      ? t("正在静默安装并启动…", "Installing silently and launching…")
                                      : t("更新已启动，正在打开新版本。", "Update started, launching now.")}
                              </span>
                              {installProgress.phase === "downloading" &&
                              installProgress.percent >= 0 ? (
                                <div
                                  role="progressbar"
                                  aria-valuenow={installProgress.percent}
                                  aria-valuemin={0}
                                  aria-valuemax={100}
                                  className="qp-subpanel-inset"
                                  style={{ height: 6, padding: 0, overflow: "hidden" }}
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
                            <div role="alert" className="qp-caption m-0" style={{ color: "var(--qp-status-danger)" }}>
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
                            ? t("更新", "Update")
                            : t("已是最新版本", "Up to date")}
                        </QuietButton>
                      )}
                      {result.sha256 ? (
                        <div className="qp-caption m-0 flex flex-wrap items-center gap-1.5">
                          <ShieldCheck size={12} aria-hidden="true" />
                          <span>SHA256</span>
                          <code className="qp-mono break-all select-all">{result.sha256}</code>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </QuietSubpanel>
        </div>
      </div>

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
                <h2 className="qp-section-title m-0">{t("赞助项目", "Sponsor")}</h2>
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
                          alt={t("微信赞赏码，扫码支持 MameKeyNote", "WeChat reward QR code")}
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
                        {t("在 Ko-fi 上请作者喝一杯咖啡", "Buy the author a coffee on Ko-fi")}
                      </p>
                      <a
                        href={KOFI_SUPPORT_URL}
                        target="_blank"
                        rel="noreferrer"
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
