import { Code2, Download, FolderOpen, X } from "lucide-react";
import { QuietButton } from "../shared/index.js";

export interface CopyFallbackModalProps {
  readonly reason: string;
  readonly busy?: boolean;
  readonly canPickVaultDir: boolean;
  readonly canExportFile: boolean;
  readonly onPickVaultDir: () => void;
  readonly onCopyInline: () => void;
  readonly onExportFile: () => void;
  readonly onClose: () => void;
}

export function CopyFallbackModal({
  reason,
  busy = false,
  canPickVaultDir,
  canExportFile,
  onPickVaultDir,
  onCopyInline,
  onExportFile,
  onClose,
}: CopyFallbackModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.38)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="未找到 Obsidian 仓库目录"
        className="qp-panel flex w-full max-w-md flex-col gap-4 p-5"
        style={{ boxShadow: "var(--qp-shadow-overlay)" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="qp-section-title m-0">未找到 Obsidian 仓库</h2>
            <p className="qp-caption mt-1 mb-0">{reason}</p>
          </div>
          <button
            type="button"
            aria-label="关闭弹窗"
            disabled={busy}
            onClick={onClose}
            className="qp-btn qp-btn-ghost qp-btn-sm px-1.5"
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex flex-col gap-2">
          {canPickVaultDir ? (
            <button
              type="button"
              disabled={busy}
              onClick={onPickVaultDir}
              className="qp-subpanel-inset flex items-start gap-3 text-left transition-colors"
            >
              <FolderOpen
                size={16}
                className="mt-0.5 shrink-0"
                style={{ color: "var(--qp-accent-default)" }}
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold">
                  指定其他保存目录（仓库内）
                </div>
                <div className="qp-caption">
                  选择一个位于 Obsidian 仓库内的文件夹，将当前软件写入该目录并复制引用代码块
                </div>
              </div>
            </button>
          ) : null}

          <button
            type="button"
            disabled={busy}
            onClick={onCopyInline}
            className="qp-subpanel-inset flex items-start gap-3 text-left transition-colors"
          >
            <Code2
              size={16}
              className="mt-0.5 shrink-0"
              style={{ color: "var(--qp-accent-default)" }}
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold">改为复制内嵌</div>
              <div className="qp-caption">
                直接复制包含完整数据的只读内嵌代码块，无需依赖外部文件路径
              </div>
            </div>
          </button>

          {canExportFile ? (
            <button
              type="button"
              disabled={busy}
              onClick={onExportFile}
              className="qp-subpanel-inset flex items-start gap-3 text-left transition-colors"
            >
              <Download
                size={16}
                className="mt-0.5 shrink-0"
                style={{ color: "var(--qp-accent-default)" }}
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold">导出文件到任意位置</div>
                <div className="qp-caption">
                  将当前软件快捷键 JSON 另存为独立文件，方便手动迁移或备份
                </div>
              </div>
            </button>
          ) : null}
        </div>

        <div className="flex justify-end">
          <QuietButton
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={onClose}
          >
            取消
          </QuietButton>
        </div>
      </div>
    </div>
  );
}
