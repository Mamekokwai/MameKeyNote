import { useEffect, useState } from "react";
import { History, RotateCcw, X } from "lucide-react";
import type { KeymapSnapshotMeta, SnapshotReason } from "@mamekeynote/core";
import { QuietButton } from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";

export interface HistorySnapshotModalProps {
  readonly open: boolean;
  readonly appName: string;
  readonly snapshots: readonly KeymapSnapshotMeta[];
  readonly loading: boolean;
  readonly error: string | null;
  readonly restoringId: string | null;
  readonly onRestore: (snapshotId: string) => Promise<void> | void;
  readonly onClose: () => void;
}

function formatSnapshotReason(
  reason: SnapshotReason,
  locale: "zh" | "en",
): string {
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  switch (reason) {
    case "before-clear-layer":
      return t("清空修饰层前", "Before clearing layer");
    case "before-delete":
      return t("删除快捷键前", "Before deleting shortcut");
    case "before-import":
      return t("导入/合并前", "Before import/merge");
    case "before-delete-app":
      return t("删除软件前", "Before deleting app");
    case "before-restore":
      return t("恢复版本前", "Before restoring version");
    case "before-switch":
      return t("切换软件前", "Before switching app");
    case "before-exit":
      return t("退出应用前", "Before app exit");
    case "periodic":
    default:
      return t("定时自动快照", "Periodic auto-snapshot");
  }
}

function formatSnapshotTime(iso: string, locale: "zh" | "en"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return date.toLocaleString(locale === "zh" ? "zh-CN" : "en-US", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return iso;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function HistorySnapshotModal({
  open,
  appName,
  snapshots,
  loading,
  error,
  restoringId,
  onRestore,
  onClose,
}: HistorySnapshotModalProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setConfirmId(null);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "var(--qp-backdrop)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(`历史版本：${appName}`, `Version History: ${appName}`)}
        data-testid="history-snapshot-modal"
        className="qp-panel flex max-h-[80vh] w-full max-w-lg flex-col gap-3 p-5"
        style={{ boxShadow: "var(--qp-shadow-overlay)" }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History size={16} aria-hidden="true" />
            <h2 className="m-0 text-sm font-semibold">
              {t(`历史版本 · ${appName}`, `Version History · ${appName}`)}
            </h2>
          </div>
          <button
            type="button"
            aria-label={t("关闭历史版本", "Close version history")}
            onClick={onClose}
            className="qp-icon-hit-btn"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <p className="qp-caption m-0 text-xs leading-relaxed">
          {t(
            "快照保存在数据目录的 .mamekeynote-history 隐藏文件夹内。恢复任意历史版本前，系统会自动为当前状态额外保存一份快照。",
            "Snapshots are stored in .mamekeynote-history inside your data folder. A safety snapshot of the current state is saved automatically before restoring.",
          )}
        </p>

        {error ? (
          <div role="alert" className="qp-alert qp-alert-danger text-xs">
            {error}
          </div>
        ) : null}

        <div className="flex min-h-[160px] flex-1 flex-col gap-2 overflow-y-auto pr-1">
          {loading ? (
            <div className="qp-caption py-8 text-center text-xs">
              {t("正在加载历史快照...", "Loading snapshots...")}
            </div>
          ) : snapshots.length === 0 ? (
            <div className="qp-caption py-8 text-center text-xs">
              {t(
                "暂无历史快照。在删除、导入或编辑后将自动生成。",
                "No snapshots yet. They are created automatically before destructive edits and periodically.",
              )}
            </div>
          ) : (
            snapshots.map((snap) => {
              const isConfirming = confirmId === snap.id;
              const isRestoring = restoringId === snap.id;
              return (
                <div
                  key={snap.id}
                  data-testid={`snapshot-item-${snap.id}`}
                  className="qp-subpanel-inset flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                      <span className="qp-mono">
                        {formatSnapshotTime(snap.createdAt, locale)}
                      </span>
                      <span>{formatSnapshotReason(snap.reason, locale)}</span>
                    </div>
                    <span className="qp-caption qp-mono text-[11px]">
                      {t(
                        `${snap.bindingCount} 条快捷键 · ${formatBytes(snap.bytes)}`,
                        `${snap.bindingCount} shortcuts · ${formatBytes(snap.bytes)}`,
                      )}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {isConfirming ? (
                      <>
                        <QuietButton
                          size="sm"
                          variant="secondary"
                          disabled={Boolean(restoringId)}
                          onClick={() => setConfirmId(null)}
                        >
                          {t("取消", "Cancel")}
                        </QuietButton>
                        <QuietButton
                          size="sm"
                          variant="primary"
                          loading={isRestoring}
                          disabled={Boolean(restoringId)}
                          onClick={() => void onRestore(snap.id)}
                        >
                          {t("确认恢复", "Confirm Restore")}
                        </QuietButton>
                      </>
                    ) : (
                      <QuietButton
                        size="sm"
                        variant="secondary"
                        icon={<RotateCcw size={12} />}
                        disabled={Boolean(restoringId)}
                        onClick={() => setConfirmId(snap.id)}
                      >
                        {t("恢复此版本", "Restore")}
                      </QuietButton>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
