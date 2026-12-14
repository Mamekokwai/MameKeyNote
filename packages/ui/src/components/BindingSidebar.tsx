import {
  formatLayerLabel,
  formatShortcut,
  type Binding,
  type KeyDef,
  type Modifier,
} from "@mamekeynote/core";

export interface BindingSidebarProps {
  selectedKey: KeyDef | null;
  activeMods: readonly Modifier[];
  binding: Binding | undefined;
  disabled?: boolean;
  onChangeBinding: (next: {
    action: string;
    category: string;
    note: string;
  }) => void;
  onDeleteBinding: () => void;
}

export function BindingSidebar({
  selectedKey,
  activeMods,
  binding,
  disabled = false,
  onChangeBinding,
  onDeleteBinding,
}: BindingSidebarProps) {
  if (!selectedKey) {
    return (
      <aside
        className="flex h-full flex-col justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500"
        aria-label="快捷键编辑侧栏"
      >
        <p className="font-medium text-slate-700">点击左侧键盘上的任意按键</p>
        <p className="mt-1 text-xs text-slate-400">
          即可为「{formatLayerLabel(activeMods)}」编辑或删除快捷键说明
        </p>
      </aside>
    );
  }

  const action = binding?.action ?? "";
  const category = binding?.category ?? "";
  const note = binding?.note ?? "";

  return (
    <aside
      className="flex h-full flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      aria-label="快捷键编辑侧栏"
    >
      <div className="border-b border-slate-100 pb-3">
        <div className="text-xs font-medium text-slate-400">当前选中快捷键</div>
        <div className="mt-1 text-lg font-bold text-slate-900">
          {formatShortcut(activeMods, selectedKey.label)}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px]">
            {selectedKey.code}
          </span>
          <span>层：{formatLayerLabel(activeMods)}</span>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-700">
            操作名 (action)
          </span>
          <input
            type="text"
            disabled={disabled}
            value={action}
            placeholder="例如：保存、重建模型、命令面板"
            onChange={(e) =>
              onChangeBinding({
                action: e.target.value,
                category,
                note,
              })
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-700">
            分类 (category)
          </span>
          <input
            type="text"
            disabled={disabled}
            value={category}
            placeholder="例如：文件、视图、草图、编辑"
            onChange={(e) =>
              onChangeBinding({
                action,
                category: e.target.value,
                note,
              })
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-700">
            备注 (note)
          </span>
          <textarea
            rows={4}
            disabled={disabled}
            value={note}
            placeholder="补充触发条件、模式限制或使用技巧"
            onChange={(e) =>
              onChangeBinding({
                action,
                category,
                note: e.target.value,
              })
            }
            className="resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100"
          />
        </label>
      </div>

      <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3">
        <span className="text-xs text-slate-400">修改后自动保存</span>
        {binding ? (
          <button
            type="button"
            disabled={disabled}
            onClick={onDeleteBinding}
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50"
          >
            删除绑定
          </button>
        ) : (
          <span className="text-xs text-slate-400">尚未绑定</span>
        )}
      </div>
    </aside>
  );
}
