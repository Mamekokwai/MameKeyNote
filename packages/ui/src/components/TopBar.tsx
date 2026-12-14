import { useState, type FormEvent } from "react";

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
  onSelectApp: (fileName: string) => void;
  onCreateApp: (rawName: string) => Promise<string | null>;
  onChooseDataDir: () => void;
  onResetDataDir: () => void;
}

function getStatusBadge(status: SaveStatus): { text: string; className: string } {
  switch (status) {
    case "dirty":
      return { text: "待保存...", className: "bg-amber-100 text-amber-800" };
    case "saving":
      return { text: "保存中...", className: "bg-sky-100 text-sky-800" };
    case "saved":
      return { text: "已保存", className: "bg-emerald-100 text-emerald-800" };
    case "error":
      return { text: "写入失败", className: "bg-rose-100 text-rose-800" };
    case "conflict":
      return { text: "检测到外部修改", className: "bg-amber-200 text-amber-950" };
    case "corrupted":
      return { text: "文件损坏（只读保护）", className: "bg-rose-200 text-rose-950" };
    default:
      return { text: "就绪", className: "bg-slate-100 text-slate-600" };
  }
}

export function TopBar({
  apps,
  currentAppFile,
  saveStatus,
  dataDir,
  canChooseDataDir,
  canResetDataDir,
  onSelectApp,
  onCreateApp,
  onChooseDataDir,
  onResetDataDir,
}: TopBarProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [newAppName, setNewAppName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const badge = getStatusBadge(saveStatus);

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
        setIsCreating(false);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <header className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="m-0 text-base font-bold tracking-tight text-slate-900">
            MameKeyNote
          </h1>

          <div className="flex items-center gap-2">
            <label htmlFor="mkn-app-select" className="text-xs text-slate-500">
              软件：
            </label>
            <select
              id="mkn-app-select"
              aria-label="选择软件"
              value={currentAppFile ?? ""}
              onChange={(e) => {
                if (e.target.value) {
                  onSelectApp(e.target.value);
                }
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 outline-none focus:border-indigo-500"
            >
              {apps.length === 0 ? (
                <option value="">暂无软件</option>
              ) : (
                apps.map((appFile) => (
                  <option key={appFile} value={appFile}>
                    {appFile}
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              onClick={() => {
                setIsCreating((prev) => !prev);
                setCreateError(null);
              }}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
            >
              {isCreating ? "取消" : "+ 新建软件"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="save-status"
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badge.className}`}
          >
            {badge.text}
          </span>
        </div>
      </div>

      {isCreating ? (
        <form
          onSubmit={handleSubmit}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/50 p-2.5"
        >
          <input
            type="text"
            autoFocus
            value={newAppName}
            onChange={(e) => {
              setNewAppName(e.target.value);
              setCreateError(null);
            }}
            placeholder="输入软件名称（支持中文，如：剪映专业版）"
            aria-label="新软件名称"
            className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            确认创建
          </button>
          {createError ? (
            <div
              role="alert"
              className="w-full text-xs font-medium text-rose-600"
            >
              {createError}
            </div>
          ) : null}
        </form>
      ) : null}

      {dataDir !== null || canChooseDataDir ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-500">
          <div className="min-w-0 truncate" title={dataDir ?? ""}>
            数据目录：
            <span
              data-testid="data-dir-path"
              className="font-mono text-[11px] text-slate-700"
            >
              {dataDir ?? "默认应用数据目录"}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {canChooseDataDir ? (
              <button
                type="button"
                onClick={onChooseDataDir}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                选择数据目录
              </button>
            ) : null}
            {canResetDataDir ? (
              <button
                type="button"
                onClick={onResetDataDir}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
              >
                恢复默认目录
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </header>
  );
}
