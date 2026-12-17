import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Github,
  HeartHandshake,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  QuietBadge,
  QuietButton,
  QuietInput,
  QuietSegmented,
  QuietSubpanel,
} from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";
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

const PROJECT_REPOSITORY_URL = "https://github.com/Mamekokwai/MameKeyNote";
const PROJECT_ISSUES_URL =
  "https://github.com/Mamekokwai/MameKeyNote/issues/new/choose";
const KOFI_SUPPORT_URL = "https://ko-fi.com/nywerya";
const WECHAT_REWARD_IMAGE_URL = "/wechat-reward.png";
const WECHAT_REWARD_MARK_URL = "/wechat-mark.png";
const KOFI_MARK_URL = "/kofi-mark.avif";

export interface AboutViewProps {
  readonly onCheckUpdate?: (
    config: UpdateChannelConfig,
  ) => Promise<UpdateCheckResult>;
  /** 桌面端注入的应用内安装器；Web / Obsidian 不传则只显示下载链接。 */
  readonly installer?: UpdateInstaller;
}

export function AboutView({ onCheckUpdate, installer }: AboutViewProps) {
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
    if (!installer || !result?.downloadUrl || !result.sha256 || installing) return;
    setInstalling(true);
    setInstallError(null);
    setInstallProgress(null);
    try {
      await installer.install({
        url: result.downloadUrl,
        sha256: result.sha256,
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
                  <Github size={13} aria-hidden="true" />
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
                    {t("从官网下载最新版本，GitHub 作为备用。", "Download the latest from our site, with GitHub as a mirror.")}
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
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={result.downloadUrl}
                          download
                          className="qp-btn qp-btn-primary qp-btn-sm"
                          style={{ textDecoration: "none" }}
                        >
                          <Download size={12} />
                          {t("下载 Windows 安装包", "Download Windows installer")}
                        </a>
                        {result.fallbackUrl ? (
                          <a
                            href={result.fallbackUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="qp-btn qp-btn-secondary qp-btn-sm"
                            style={{ textDecoration: "none" }}
                          >
                            <Github size={12} />
                            {t("GitHub 备用", "GitHub mirror")}
                          </a>
                        ) : null}
                      </div>
                      {result.sha256 ? (
                        <div className="qp-caption m-0 flex flex-wrap items-center gap-1.5">
                          <ShieldCheck size={12} aria-hidden="true" />
                          <span>SHA256</span>
                          <code className="qp-mono break-all select-all">{result.sha256}</code>
                        </div>
                      ) : null}

                      {installer ? (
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
                              ? t("下载并安装（自动）", "Download & install")
                              : t("已是最新版本", "Up to date")}
                          </QuietButton>
                          {installProgress ? (
                            <div className="qp-caption m-0 flex flex-col gap-1">
                              <span>
                                {installProgress.phase === "downloading"
                                  ? t("正在下载安装包…", "Downloading installer…")
                                  : installProgress.phase === "verifying"
                                    ? t("正在校验 SHA256…", "Verifying SHA256…")
                                    : installProgress.phase === "installing"
                                      ? t("正在安装，完成后将自动重启…", "Installing, will restart shortly…")
                                      : t("安装已启动，应用即将重启。", "Install started, restarting soon.")}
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
