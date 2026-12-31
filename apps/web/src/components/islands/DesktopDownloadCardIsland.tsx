import { useEffect, useState } from "react";
import {
  DESKTOP_INSTALLER,
  OFFICIAL_DOWNLOAD_BASE_URL,
  type ResolvedLocale,
} from "@mamekeynote/core";
import { Check, Copy, Download, Monitor } from "lucide-react";

interface DownloadStats {
  readonly total: number;
  readonly installer: number;
  readonly portable: number;
  readonly byVersion?: Readonly<Record<string, { readonly total: number }>>;
}

export interface DesktopDownloadCardIslandProps {
  readonly locale: ResolvedLocale;
}

type DesktopPlatform = "windows" | "macos" | "linux";

interface PlatformAsset {
  readonly id: string;
  readonly labelZh: string;
  readonly labelEn: string;
  readonly fileName: string;
  readonly sha256: string;
  readonly primary?: boolean;
  readonly alwaysAvailable?: boolean;
}

const PLATFORM_ASSETS: Readonly<Record<DesktopPlatform, readonly PlatformAsset[]>> = {
  windows: [
    {
      id: "win-setup",
      labelZh: `下载 Windows 安装包 (v${DESKTOP_INSTALLER.version})`,
      labelEn: `Download Windows Installer (v${DESKTOP_INSTALLER.version})`,
      fileName: DESKTOP_INSTALLER.windowsFileName,
      sha256: DESKTOP_INSTALLER.sha256,
      primary: true,
      alwaysAvailable: true,
    },
    {
      id: "win-portable",
      labelZh: "便携免安装版 (.zip)",
      labelEn: "Portable ZIP (.zip)",
      fileName: `MameKeyNote_${DESKTOP_INSTALLER.version}_x64-portable.zip`,
      sha256: "",
      alwaysAvailable: true,
    },
  ],
  macos: [
    {
      id: "mac-arm",
      labelZh: `macOS Apple Silicon (M 系列 · .dmg)`,
      labelEn: `macOS Apple Silicon (.dmg)`,
      fileName: DESKTOP_INSTALLER.macosArmFileName,
      sha256: DESKTOP_INSTALLER.macosArmSha256,
      primary: true,
    },
    {
      id: "mac-intel",
      labelZh: `macOS Intel (x64 · .dmg)`,
      labelEn: `macOS Intel (x64 · .dmg)`,
      fileName: DESKTOP_INSTALLER.macosIntelFileName,
      sha256: DESKTOP_INSTALLER.macosIntelSha256,
    },
  ],
  linux: [
    {
      id: "linux-appimage",
      labelZh: `Linux AppImage (x86_64)`,
      labelEn: `Linux AppImage (x86_64)`,
      fileName: DESKTOP_INSTALLER.linuxAppImageFileName,
      sha256: DESKTOP_INSTALLER.linuxAppImageSha256,
      primary: true,
    },
    {
      id: "linux-deb",
      labelZh: `Debian / Ubuntu (.deb)`,
      labelEn: `Debian / Ubuntu (.deb)`,
      fileName: DESKTOP_INSTALLER.linuxDebFileName,
      sha256: DESKTOP_INSTALLER.linuxDebSha256,
    },
  ],
};

export function DesktopDownloadCardIsland({
  locale,
}: DesktopDownloadCardIslandProps) {
  const isEn = locale === "en";
  const [platform, setPlatform] = useState<DesktopPlatform>("windows");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [stats, setStats] = useState<DownloadStats | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/downloads/stats.json", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((raw: unknown) => {
        if (!raw || typeof raw !== "object") return;
        const obj = raw as Record<string, unknown>;
        const total = typeof obj.total === "number" ? Math.floor(obj.total) : 0;
        if (total <= 0) return;
        setStats({
          total,
          installer: typeof obj.installer === "number" ? Math.floor(obj.installer) : total,
          portable: typeof obj.portable === "number" ? Math.floor(obj.portable) : 0,
          byVersion:
            obj.byVersion && typeof obj.byVersion === "object"
              ? (obj.byVersion as Record<string, { total: number }>)
              : undefined,
        });
      })
      .catch(() => {
        // 统计接口不可达时静默降级
      });
    return () => controller.abort();
  }, []);

  const handleCopySha = (id: string, sha: string) => {
    if (!sha || typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard
      .writeText(sha)
      .then(() => {
        setCopiedId(id);
        setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
      })
      .catch(() => {});
  };

  const fmt = (n: number) => n.toLocaleString(isEn ? "en-US" : "zh-CN");
  const curVerTotal = stats?.byVersion?.[DESKTOP_INSTALLER.version]?.total ?? 0;

  const assets = PLATFORM_ASSETS[platform];
  const primaryShaAsset = assets.find((a) => a.sha256.length === 64);
  const hasAnyReady = assets.some((a) => a.alwaysAvailable || a.sha256.length === 64);

  const platformTabs: readonly { id: DesktopPlatform; label: string }[] = [
    { id: "windows", label: "Windows" },
    { id: "macos", label: "macOS" },
    { id: "linux", label: "Linux" },
  ];

  return (
    <div className="space-y-3">
      {/* 平台切换标签 */}
      <div
        role="tablist"
        aria-label={isEn ? "Select operating system" : "选择操作系统平台"}
        className="inline-flex items-center gap-1 rounded border p-0.5"
        style={{
          borderColor: "var(--qp-border-subtle)",
          backgroundColor: "var(--qp-bg-subpanel)",
        }}
      >
        {platformTabs.map((tab) => {
          const active = platform === tab.id;
          const tabReady = PLATFORM_ASSETS[tab.id].some(
            (a) => a.alwaysAvailable || a.sha256.length === 64,
          );
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPlatform(tab.id)}
              className="inline-flex cursor-pointer items-center gap-1 rounded px-2.5 py-1 text-xs font-medium"
              style={{
                backgroundColor: active ? "var(--qp-bg-control)" : "transparent",
                color: active ? "var(--qp-text-primary)" : "var(--qp-text-secondary)",
                border: active
                  ? "1px solid var(--qp-border-default)"
                  : "1px solid transparent",
              }}
            >
              <span>{tab.label}</span>
              {!tabReady ? (
                <span
                  className="rounded px-1 py-0 text-[10px]"
                  style={{
                    backgroundColor: "var(--qp-bg-panel)",
                    color: "var(--qp-text-muted)",
                  }}
                >
                  {isEn ? "Next" : "下版"}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* 下载按钮组 */}
      <div className="flex flex-wrap items-center gap-2.5">
        {assets.map((asset) => {
          const ready = asset.alwaysAvailable || asset.sha256.length === 64;
          const href = `${OFFICIAL_DOWNLOAD_BASE_URL}/${asset.fileName}`;
          const label = isEn ? asset.labelEn : asset.labelZh;
          if (!ready) {
            return (
              <span
                key={asset.id}
                aria-disabled="true"
                className="inline-flex cursor-not-allowed items-center gap-1.5 rounded border px-4 py-2 text-xs font-semibold opacity-65"
                style={{
                  borderColor: "var(--qp-border-default)",
                  backgroundColor: "var(--qp-bg-control)",
                  color: "var(--qp-text-secondary)",
                }}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span>
                  {label} · {isEn ? "Coming next release" : "随下个版本发布"}
                </span>
              </span>
            );
          }
          return (
            <a
              key={asset.id}
              href={href}
              download
              className={`inline-flex items-center gap-1.5 rounded px-4 py-2 text-xs font-semibold no-underline ${
                asset.primary ? "" : "border"
              }`}
              style={
                asset.primary
                  ? {
                      backgroundColor: "var(--qp-accent-default)",
                      color: "var(--qp-text-on-accent)",
                    }
                  : {
                      borderColor: "var(--qp-border-default)",
                      backgroundColor: "var(--qp-bg-control)",
                      color: "var(--qp-text-primary)",
                    }
              }
            >
              <Download className="h-3.5 w-3.5" />
              <span>{label}</span>
            </a>
          );
        })}

        {primaryShaAsset ? (
          <button
            type="button"
            onClick={() => handleCopySha(primaryShaAsset.id, primaryShaAsset.sha256)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border px-3 py-2 text-xs font-medium"
            style={{
              borderColor: "var(--qp-border-default)",
              backgroundColor: "var(--qp-bg-control)",
              color: "var(--qp-text-secondary)",
            }}
          >
            {copiedId === primaryShaAsset.id ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>
              {copiedId === primaryShaAsset.id
                ? isEn
                  ? "SHA-256 Copied"
                  : "已复制 SHA-256"
                : isEn
                  ? "Copy SHA-256"
                  : "复制 SHA-256"}
            </span>
          </button>
        ) : null}
      </div>

      {/* 校验值与平台说明 */}
      <div className="space-y-1 text-xs" style={{ color: "var(--qp-text-secondary)" }}>
        {assets
          .filter((a) => a.sha256.length === 64)
          .map((a) => (
            <div key={a.id} className="flex flex-wrap items-center gap-1.5">
              <span>{a.fileName} SHA256:</span>
              <code className="qp-mono break-all select-all">{a.sha256}</code>
            </div>
          ))}

        {!hasAnyReady ? (
          <div>
            {platform === "macos"
              ? isEn
                ? "macOS Apple Silicon (.dmg) and Intel (.dmg) builds are wired into CI and will go live on the next release. Note: WinRT GPU glass & Win32 foreground auto-switch are Windows-only enhancements."
                : "macOS Apple Silicon（M 系列）与 Intel（x64）双架构 .dmg 构建流水线已就绪，将随下个版本同步上线（注：WinRT 电子玻璃与 Win32 全局热键/前台追踪为 Windows 专属增强）。"
              : isEn
                ? "Linux AppImage and Debian/Ubuntu (.deb) x86_64 builds are wired into CI and will go live on the next release. Note: WinRT GPU glass & Win32 foreground auto-switch are Windows-only enhancements."
                : "Linux AppImage 与 Debian/Ubuntu（.deb）构建流水线已就绪，将随下个版本同步上线（注：WinRT 电子玻璃与 Win32 全局热键/前台追踪为 Windows 专属增强）。"}
          </div>
        ) : platform !== "windows" ? (
          <div>
            {isEn
              ? "Full workbench, Shortcut Store, muscle-memory practice, QMK/VIA layers, and 1x–3x SVG/PNG export. WinRT GPU glass & Win32 foreground auto-switch remain Windows-specific."
              : "完整支持编辑工作台、官方快捷键商店、肌肉记忆练习、QMK/VIA 多层与 1x–3x 导出；WinRT 电子玻璃与 Win32 前台追踪为 Windows 专属增强。"}
          </div>
        ) : null}

        {platform === "windows" && stats ? (
          <div>
            {curVerTotal > 0
              ? isEn
                ? `${fmt(stats.total)} direct downloads (${fmt(stats.installer)} installer · ${fmt(stats.portable)} portable · ${fmt(curVerTotal)} for v${DESKTOP_INSTALLER.version})`
                : `官网直链累计下载 ${fmt(stats.total)} 次（安装包 ${fmt(stats.installer)} · 便携版 ${fmt(stats.portable)} · v${DESKTOP_INSTALLER.version} ${fmt(curVerTotal)} 次）`
              : isEn
                ? `${fmt(stats.total)} direct downloads (${fmt(stats.installer)} installer · ${fmt(stats.portable)} portable)`
                : `官网直链累计下载 ${fmt(stats.total)} 次（安装包 ${fmt(stats.installer)} · 便携版 ${fmt(stats.portable)}）`}
          </div>
        ) : null}
      </div>
    </div>
  );
}
