import { useEffect, useState } from "react";
import {
  DESKTOP_INSTALLER,
  OFFICIAL_DOWNLOAD_BASE_URL,
  type ResolvedLocale,
} from "@mamekeynote/core";
import { Check, Copy, Download } from "lucide-react";

interface DownloadStats {
  readonly total: number;
  readonly installer: number;
  readonly portable: number;
  readonly byVersion?: Readonly<Record<string, { readonly total: number }>>;
}

export interface DesktopDownloadCardIslandProps {
  readonly locale: ResolvedLocale;
}

const WIN_INSTALLER_URL = `${OFFICIAL_DOWNLOAD_BASE_URL}/${DESKTOP_INSTALLER.windowsFileName}`;
const WIN_PORTABLE_URL = `${OFFICIAL_DOWNLOAD_BASE_URL}/MameKeyNote_${DESKTOP_INSTALLER.version}_x64-portable.zip`;

export function DesktopDownloadCardIsland({
  locale,
}: DesktopDownloadCardIslandProps) {
  const isEn = locale === "en";
  const [shaCopied, setShaCopied] = useState(false);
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

  const handleCopySha = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard
      .writeText(DESKTOP_INSTALLER.sha256)
      .then(() => {
        setShaCopied(true);
        setTimeout(() => setShaCopied(false), 1800);
      })
      .catch(() => {});
  };

  const fmt = (n: number) => n.toLocaleString(isEn ? "en-US" : "zh-CN");
  const curVerTotal = stats?.byVersion?.[DESKTOP_INSTALLER.version]?.total ?? 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <a
          href={WIN_INSTALLER_URL}
          download
          className="inline-flex items-center gap-1.5 rounded px-4 py-2 text-xs font-semibold no-underline"
          style={{
            backgroundColor: "var(--qp-accent-default)",
            color: "var(--qp-text-on-accent)",
          }}
        >
          <Download className="h-3.5 w-3.5" />
          <span>
            {isEn
              ? `Download Windows Installer (v${DESKTOP_INSTALLER.version})`
              : `下载 Windows 安装包 (v${DESKTOP_INSTALLER.version})`}
          </span>
        </a>
        <a
          href={WIN_PORTABLE_URL}
          download
          className="inline-flex items-center gap-1.5 rounded border px-4 py-2 text-xs font-semibold no-underline"
          style={{
            borderColor: "var(--qp-border-default)",
            backgroundColor: "var(--qp-bg-control)",
            color: "var(--qp-text-primary)",
          }}
        >
          <Download className="h-3.5 w-3.5" />
          <span>{isEn ? "Portable ZIP (.zip)" : "便携免安装版 (.zip)"}</span>
        </a>
        <button
          type="button"
          onClick={handleCopySha}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded border px-3 py-2 text-xs font-medium"
          style={{
            borderColor: "var(--qp-border-default)",
            backgroundColor: "var(--qp-bg-control)",
            color: "var(--qp-text-secondary)",
          }}
        >
          {shaCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          <span>
            {shaCopied
              ? isEn
                ? "SHA-256 Copied"
                : "已复制 SHA-256"
              : isEn
                ? "Copy SHA-256"
                : "复制 SHA-256"}
          </span>
        </button>
      </div>

      <div className="space-y-1 text-xs" style={{ color: "var(--qp-text-secondary)" }}>
        <div className="flex flex-wrap items-center gap-1.5">
          <span>SHA256:</span>
          <code className="qp-mono break-all select-all">{DESKTOP_INSTALLER.sha256}</code>
        </div>
        {stats && (
          <div>
            {curVerTotal > 0
              ? isEn
                ? `${fmt(stats.total)} direct downloads (${fmt(stats.installer)} installer · ${fmt(stats.portable)} portable · ${fmt(curVerTotal)} for v${DESKTOP_INSTALLER.version})`
                : `官网直链累计下载 ${fmt(stats.total)} 次（安装包 ${fmt(stats.installer)} · 便携版 ${fmt(stats.portable)} · v${DESKTOP_INSTALLER.version} ${fmt(curVerTotal)} 次）`
              : isEn
                ? `${fmt(stats.total)} direct downloads (${fmt(stats.installer)} installer · ${fmt(stats.portable)} portable)`
                : `官网直链累计下载 ${fmt(stats.total)} 次（安装包 ${fmt(stats.installer)} · 便携版 ${fmt(stats.portable)}）`}
          </div>
        )}
      </div>
    </div>
  );
}
