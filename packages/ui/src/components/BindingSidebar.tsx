import { Trash2 } from "lucide-react";
import {
  formatLayerLabel,
  formatShortcut,
  type Binding,
  type KeyDef,
  type Modifier,
} from "@mamekeynote/core";
import {
  QuietBadge,
  QuietButton,
  QuietInput,
  QuietSubpanel,
  QuietTooltip,
} from "../shared/index.js";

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
      <aside aria-label="快捷键编辑侧栏" className="min-w-0">
        <QuietSubpanel className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
          <p className="qp-group-title m-0">点击左侧键盘上的任意按键</p>
          <p className="qp-caption mt-1.5 mb-0">
            为「{formatLayerLabel(activeMods)}」编辑或删除快捷键说明
          </p>
        </QuietSubpanel>
      </aside>
    );
  }

  const action = binding?.action ?? "";
  const category = binding?.category ?? "";
  const note = binding?.note ?? "";

  return (
    <aside aria-label="快捷键编辑侧栏" className="min-w-0">
      <QuietSubpanel className="flex h-full flex-col gap-4">
        <div
          className="pb-3"
          style={{ borderBottom: "1px solid var(--qp-border-subtle)" }}
        >
          <div className="qp-caption">当前选中快捷键</div>
          <div className="qp-page-title mt-1">
            {formatShortcut(activeMods, selectedKey.label)}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="qp-kbd">{selectedKey.code}</span>
            <QuietBadge tone="neutral">
              层：{formatLayerLabel(activeMods)}
            </QuietBadge>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <QuietInput
            label="操作名 (action)"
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
          />

          <QuietInput
            label="分类 (category)"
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
          />

          <div className="qp-field">
            <label htmlFor="mkn-binding-note" className="qp-field-label">
              备注 (note)
            </label>
            <textarea
              id="mkn-binding-note"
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
              className="qp-textarea resize-y"
            />
          </div>
        </div>

        <div
          className="mt-auto flex items-center justify-between pt-3"
          style={{ borderTop: "1px solid var(--qp-border-subtle)" }}
        >
          <span className="qp-caption">修改后自动保存</span>
          {binding ? (
            <QuietTooltip label="删除该快捷键绑定" actionId="app.deleteBinding">
              <QuietButton
                size="sm"
                variant="danger"
                icon={<Trash2 size={13} />}
                disabled={disabled}
                onClick={onDeleteBinding}
              >
                删除绑定
              </QuietButton>
            </QuietTooltip>
          ) : (
            <span className="qp-caption">尚未绑定</span>
          )}
        </div>
      </QuietSubpanel>
    </aside>
  );
}
