import { useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Keyboard,
  Layers,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  QuietBadge,
  QuietButton,
  QuietInput,
  QuietSegmented,
  QuietSubpanel,
} from "../shared/index.js";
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

export interface AboutViewProps {
  readonly onCheckUpdate?: (
    config: UpdateChannelConfig,
  ) => Promise<UpdateCheckResult>;
}

export function AboutView({ onCheckUpdate }: AboutViewProps) {
  const [config, setConfig] = useState<UpdateChannelConfig>(() =>
    loadUpdateConfig(),
  );
  const [repoInput, setRepoInput] = useState(config.releaseRepo);
  const [checking, setChecking] = useState(false);
  const [configSavedHint, setConfigSavedHint] = useState<string | null>(null);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);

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
          <h1 className="qp-page-title m-0">关于与更新</h1>
          <QuietBadge tone="ready">v{APP_VERSION}</QuietBadge>
        </div>
        <span className="qp-caption">本地优先 · 零数据库 · 可复用架构</span>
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

          <QuietSubpanel title="第一版范围与限制">
            <ul className="m-0 flex flex-col gap-2 pl-4 text-xs leading-relaxed">
              <li>
                支持内置 ANSI 87 键（TKL）配列，保留 x / y / w / h 字段供后续 KLE 导入扩展。
              </li>
              <li>
                支持自定义并记住数据目录（可直接指向 Obsidian 仓库内文件夹）。
              </li>
              <li>
                暂不支持连续按键（和弦快捷键，如 Ctrl+K Ctrl+S）与鼠标操作。
              </li>
              <li>暂不支持 PNG / SVG / HTML 导出与 USB / 蓝牙硬件监听。</li>
            </ul>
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
                    <div>
                      <a
                        href={result.downloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="qp-btn qp-btn-secondary qp-btn-sm"
                        style={{ textDecoration: "none" }}
                      >
                        <ExternalLink size={12} />
                        前往下载页面
                      </a>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </QuietSubpanel>
        </div>
      </div>
    </div>
  );
}
