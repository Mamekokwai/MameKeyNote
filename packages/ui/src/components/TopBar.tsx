import { useState, type FormEvent } from "react";
import { FolderOpen, Plus, RotateCcw, X } from "lucide-react";
import {
  QuietBadge,
  QuietButton,
  QuietInput,
  QuietSelect,
  QuietTooltip,
  type QuietBadgeTone,
} from "../shared/index.js";

export type SaveStatus =
  | "idle"
  | "dirty"
  | "saving"
  | "saved"
  | "error"
  | "conflict"
  | "corrupted";

export interface TopBarProps {
  apps: readonly string[];
  currentAppFile: string | null;
  saveStatus: SaveStatus;
  dataDir: string | null;
  canChooseDataDir: boolean;
  canResetDataDir: boolean;
  isCreating: boolean;
  onToggleCreating: (next: boolean) => void;
  onSelectApp: (fileName: string) => void;
  onCreateApp: (rawName: string) => Promise<string | null>;
  onChooseDataDir: () => void;
  onResetDataDir: () => void;
}

function getStatusBadge(status: SaveStatus): {
  text: string;
  tone: QuietBadgeTone;
} {
  switch (status) {
    case "dirty":
      return { text: "待保存...", tone: "warning" };
    case "saving":
      return { text: "保存中...", tone: "busy" };
    case "saved":
      return { text: "已保存", tone: "ready" };
    case "error":
      return { text: "写入失败", tone: "danger" };
    case "conflict":
      return { text: "检测到外部修改", tone: "warning" };
    case "corrupted":
      return { text: "文件损坏（只读保护）", tone: "danger" };
    default:
      return { text: "就绪", tone: "neutral" };
  }
}

export function TopBar({
  apps,
  currentAppFile,
  saveStatus,
  dataDir,
  canChooseDataDir,
  canResetDataDir,
  isCreating,
  onToggleCreating,
  onSelectApp,
  onCreateApp,
  onChooseDataDir,
  onResetDataDir,
}: TopBarProps) {
  const [newAppName, setNewAppName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const badge = getStatusBadge(saveStatus);
  const appOptions = apps.map((appFile) => ({ value: appFile, label: appFile }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setCreateError(null);
    setIsSubmitting(true);
    try {
      const error = await onCreateApp(newAppName);
      if (error) {
        setCreateError(error);
      } else {
        setNewAppName("");
        onToggleCreating(false);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <header className="qp-panel flex flex-col gap-2.5 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="qp-caption shrink-0">当前软件</span>
          <QuietSelect
            ariaLabel="选择软件"
            value={currentAppFile ?? ""}
            options={appOptions}
            placeholder="暂无软件"
            searchable
            searchPlaceholder="筛选软件..."
            onChange={(value) => {
              if (value) onSelectApp(value);
            }}
            className="w-48"
          />

          <QuietTooltip
            label={isCreating ? "关闭新建表单" : "新建软件档案"}
            actionId="app.newSoftware"
          >
            <QuietButton
              variant={isCreating ? "secondary" : "primary"}
              size="md"
              icon={isCreating ? <X size={14} /> : <Plus size={14} />}
              onClick={() => {
                onToggleCreating(!isCreating);
                setCreateError(null);
              }}
            >
              {isCreating ? "取消" : "新建软件"}
            </QuietButton>
          </QuietTooltip>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <QuietBadge data-testid="save-status" tone={badge.tone}>
            {badge.text}
          </QuietBadge>
        </div>
      </div>

      {isCreating ? (
        <form
          onSubmit={handleSubmit}
          className="qp-subpanel-inset flex flex-wrap items-end gap-2"
        >
          <QuietInput
            autoFocus
            value={newAppName}
            onChange={(e) => {
              setNewAppName(e.target.value);
              setCreateError(null);
            }}
            placeholder="输入软件名称（支持中文，如：剪映专业版）"
            aria-label="新软件名称"
            className="min-w-[220px] flex-1"
          />
          <QuietButton type="submit" variant="primary" loading={isSubmitting}>
            确认创建
          </QuietButton>
          {createError ? (
            <div
              role="alert"
              className="w-full text-xs font-medium"
              style={{ color: "var(--qp-status-danger)" }}
            >
              {createError}
            </div>
          ) : null}
        </form>
      ) : null}

      {dataDir !== null || canChooseDataDir ? (
        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs"
          style={{ borderTop: "1px solid var(--qp-border-subtle)" }}
        >
          <div className="qp-caption min-w-0 truncate" title={dataDir ?? ""}>
            数据目录：
            <span data-testid="data-dir-path" className="qp-mono">
              {dataDir ?? "默认应用数据目录"}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {canChooseDataDir ? (
              <QuietButton
                size="sm"
                variant="secondary"
                icon={<FolderOpen size={13} />}
                onClick={onChooseDataDir}
              >
                选择数据目录
              </QuietButton>
            ) : null}
            {canResetDataDir ? (
              <QuietButton
                size="sm"
                variant="ghost"
                icon={<RotateCcw size={13} />}
                onClick={onResetDataDir}
              >
                恢复默认目录
              </QuietButton>
            ) : null}
          </div>
        </div>
      ) : null}
    </header>
  );
}
