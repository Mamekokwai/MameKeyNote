import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Github,
  HeartHandshake,
  Keyboard,
  Layers,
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
  loadUpdateConfig,
  saveUpdateConfig,
  type UpdateChannel,
  type UpdateChannelConfig,
  type UpdateCheckResult,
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
}

export function AboutView({ onCheckUpdate }: AboutViewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [config, setConfig] = useState<UpdateChannelConfig>(() =>
    loadUpdateConfig(),
  );
  const [repoInput, setRepoInput] = useState(config.releaseRepo);
  const [checking, setChecking] = useState(false);
  const [configSavedHint, setConfigSavedHint] = useState<string | null>(null);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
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
        ? `已保存更新源仓库：${next.releaseRepo}`
        : "已清空分发仓库配置",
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

  return (
    <div className="flex flex-col gap-4">
      <header className="qp-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <h1 className="qp-page-title m-0">{t("关于与更新", "About & Updates")}</h1>
          <QuietBadge tone="ready">v{APP_VERSION}</QuietBadge>
        </div>
        <span className="qp-caption">
          {t(
            "本地优先 · 零数据库 · 可复用架构",
            "Local-first · Zero database · Reusable architecture",
          )}
        </span>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        {/* Left Column: Product info & v1 scope */}
        <div className="flex min-w-0 flex-col gap-4">
          <QuietSubpanel title="软件信息与架构边界">
            <div className="flex flex-col gap-3 text-xs leading-relaxed">
              <div className="flex flex-wrap items-center gap-2">
                <span className="qp-section-title">{APP_BRAND_NAME}</span>
                <QuietBadge tone="neutral">v{APP_VERSION}</QuietBadge>
                <span className="qp-caption">{APP_SUBTITLE}</span>
              </div>

              <div className="qp-subpanel-inset flex items-start gap-2.5">
                <Keyboard
                  size={16}
                  className="mt-0.5 shrink-0"
                  style={{ color: "var(--qp-accent-default)" }}
                />
                <div className="min-w-0">
                  <div className="font-semibold">可视化 ANSI-87 键盘记录</div>
                  <p className="qp-caption mt-0.5 mb-0">
                    按软件独立保存为标准 JSON 文件，支持修饰键分层、跨层搜索与一键跳转定位。
                  </p>
                </div>
              </div>

              <div className="qp-subpanel-inset flex items-start gap-2.5">
                <Layers
                  size={16}
                  className="mt-0.5 shrink-0"
                  style={{ color: "var(--qp-accent-default)" }}
                />
                <div className="min-w-0">
                  <div className="font-semibold">为 Obsidian 插件预留分层</div>
                  <p className="qp-caption mt-0.5 mb-0">
                    核心逻辑（packages/core）零 DOM 依赖，界面层（packages/ui）零 Tauri 依赖且关闭 Tailwind preflight。
                  </p>
                </div>
              </div>

              <div className="qp-subpanel-inset flex items-start gap-2.5">
                <ShieldCheck
                  size={16}
                  className="mt-0.5 shrink-0"
                  style={{ color: "var(--qp-status-ready)" }}
                />
                <div className="min-w-0">
                  <div className="font-semibold">数据安全保护</div>
                  <p className="qp-caption mt-0.5 mb-0">
                    采用临时文件原子替换写入；保存前检测外部修改并提示选择重新载入或覆盖；损坏文件只读保护绝不覆盖。
                  </p>
                </div>
              </div>
            </div>
          </QuietSubpanel>

          <QuietSubpanel title="功能范围与项目支持">
            <ul className="m-0 flex flex-col gap-2 pl-4 text-xs leading-relaxed">
              <li>
                内置 ANSI 87 键（TKL）配列，支持导入 KLE 自定义配列（ISO 回车、旋转键、装饰键）并双端共享。
              </li>
              <li>
                支持纯核心 SVG / PNG 图片复制与导出（1x / 2x / 3x、浅色与深色背景），以及设备级独立字体设置。
              </li>
              <li>
                Obsidian 插件支持独立管理软件文件、引用/内嵌代码块与双向安全合并；暂不支持连续按键（和弦）与鼠标操作。
              </li>
            </ul>

            <div className="mt-3 flex flex-wrap items-center gap-2 pt-2">
              <a
                href={PROJECT_REPOSITORY_URL}
                target="_blank"
                rel="noreferrer"
                className="qp-btn qp-btn-secondary qp-btn-sm no-underline"
              >
                <Github size={13} aria-hidden="true" />
                <span>GitHub Star</span>
              </a>
              <a
                href={PROJECT_ISSUES_URL}
                target="_blank"
                rel="noreferrer"
                className="qp-btn qp-btn-secondary qp-btn-sm no-underline"
              >
                <MessageSquare size={13} aria-hidden="true" />
                <span>{t("问题反馈", "Feedback")}</span>
              </a>
              <QuietButton
                size="sm"
                variant="primary"
                icon={<HeartHandshake size={13} />}
                onClick={() => setSupportDialogOpen(true)}
              >
                {t("赞助项目", "Sponsor")}
              </QuietButton>
            </div>
          </QuietSubpanel>
        </div>

        {/* Right Column: GitHub Releases Update Check */}
        <div className="flex min-w-0 flex-col gap-4">
          <QuietSubpanel
            title="软件更新（GitHub Releases 公开仓库）"
            action={
              <QuietButton
                size="sm"
                variant="primary"
                loading={checking}
                icon={<RefreshCw size={12} />}
                onClick={() => void handleCheckUpdate()}
              >
                检查更新
              </QuietButton>
            }
          >
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-col">
                  <span className="qp-body font-medium">
                    当前安装版本：v{APP_VERSION}
                  </span>
                  <span className="qp-caption">
                    通过 GitHub Releases API 比对最新版本，支持私有开发仓构建后推送至公开分发仓。
                  </span>
                </div>
                <QuietSegmented<UpdateChannel>
                  ariaLabel="更新通道"
                  value={config.channel}
                  onChange={(channel) => {
                    const next = { ...config, channel };
                    setConfig(next);
                    saveUpdateConfig(next);
                  }}
                  options={[
                    { value: "stable", label: "稳定版" },
                    { value: "beta", label: "测试版" },
                  ]}
                />
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <QuietInput
                  label="公开分发仓库（格式 owner/repo）"
                  placeholder="例如：owner/mamekeynote-releases（暂未配置可留空）"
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
                  保存配置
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
            aria-label="赞助项目"
            className="qp-panel flex w-full max-w-lg flex-col gap-4 p-5"
            style={{ boxShadow: "var(--qp-shadow-overlay)" }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="qp-section-title m-0">赞助项目</h2>
                <p className="qp-caption mt-1 mb-0">
                  MameKeyNote 是免费的开源工具，赞助完全自愿，不影响任何功能。
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭赞助弹窗"
                onClick={() => setSupportDialogOpen(false)}
                className="qp-btn qp-btn-ghost qp-btn-sm px-1.5"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <section className="qp-subpanel-inset flex flex-col items-center gap-2.5 p-3">
                <div className="flex items-center gap-2">
                  <img
                    src={WECHAT_REWARD_MARK_URL}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-4 w-4 object-contain"
                  />
                  <h4 className="m-0 text-xs font-semibold">微信赞赏</h4>
                </div>
                <div className="overflow-hidden rounded-lg p-1.5">
                  <img
                    src={WECHAT_REWARD_IMAGE_URL}
                    alt="微信赞赏码，扫码支持 MameKeyNote"
                    draggable={false}
                    className="block max-h-48 w-auto max-w-full rounded object-contain"
                  />
                </div>
              </section>

              <section className="qp-subpanel-inset flex flex-col justify-between gap-3 p-3">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <img
                      src={KOFI_MARK_URL}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="h-4 w-4 object-contain"
                    />
                    <h4 className="m-0 text-xs font-semibold">Ko-fi</h4>
                  </div>
                  <p className="qp-caption m-0 leading-relaxed">
                    如果 MameKeyNote 帮到了你，也可以在 Ko-fi 上请我喝一杯咖啡。
                  </p>
                </div>
                <a
                  href={KOFI_SUPPORT_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="qp-btn qp-btn-primary qp-btn-sm justify-center no-underline"
                >
                  <ExternalLink size={12} aria-hidden="true" />
                  <span>Open Ko-fi</span>
                </a>
              </section>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
