import { Check, Trash2 } from "lucide-react";
import {
  formatLayerLabel,
  formatShortcut,
  type Binding,
  type KeyDef,
  type Modifier,
} from "@mamekeynote/core";
import { QuietButton, QuietInput, QuietTooltip } from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";
import type { SaveStatus } from "./TopBar.js";

export interface BindingSidebarProps {
  selectedKey: KeyDef | null;
  activeMods: readonly Modifier[];
  binding: Binding | undefined;
  saveStatus: SaveStatus;
  disabled?: boolean;
  onChangeBinding: (next: {
    action: string;
    category: string;
    note: string;
  }) => void;
  onDeleteBinding: () => void;
}

function getSaveStatusView(
  status: SaveStatus,
  locale: "zh" | "en",
): {
  text: string;
  color: string;
  showCheck?: boolean;
} {
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  switch (status) {
    case "dirty":
      return { text: t("待保存...", "Unsaved changes..."), color: "var(--qp-status-warning)" };
    case "saving":
      return { text: t("正在保存...", "Saving..."), color: "var(--qp-status-busy)" };
    case "saved":
      return {
        text: t("已自动保存", "Auto-saved"),
        color: "var(--qp-status-ready)",
        showCheck: true,
      };
    case "error":
      return { text: t("写入失败", "Save failed"), color: "var(--qp-status-danger)" };
    case "conflict":
      return { text: t("检测到外部修改", "External change detected"), color: "var(--qp-status-warning)" };
    case "corrupted":
      return {
        text: t("文件损坏（只读保护）", "Corrupted file (read-only)"),
        color: "var(--qp-status-danger)",
      };
    default:
      return {
        text: t("已就绪", "Ready"),
        color: "var(--qp-text-secondary)",
        showCheck: true,
      };
  }
}

export function BindingSidebar({
  selectedKey,
  activeMods,
  binding,
  saveStatus,
  disabled = false,
  onChangeBinding,
  onDeleteBinding,
}: BindingSidebarProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const statusView = getSaveStatusView(saveStatus, locale);
  const action = binding?.action ?? "";
  const category = binding?.category ?? "";
  const note = binding?.note ?? "";

  return (
    <aside
      className="qp-inspector-rail"
      aria-label={t("快捷键编辑侧栏", "Shortcut inspector")}
    >
      {!selectedKey ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <p className="qp-group-title m-0">
            {t("点击键盘上的任意按键", "Click any key on the keyboard")}
          </p>
          <p className="qp-caption mt-1.5 mb-0">
            {t(
              `为「${formatLayerLabel(activeMods, locale)}」编辑或删除快捷键说明`,
              `Edit or delete shortcut bindings for ${formatLayerLabel(activeMods, locale)}`,
            )}
          </p>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto pr-0.5">
          <div>
            <div className="truncate text-2xl font-bold tracking-tight">
              {formatShortcut(activeMods, selectedKey.label)}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="qp-kbd">{selectedKey.code}</span>
              <span className="qp-caption">
                {formatLayerLabel(activeMods, locale)}
              </span>
            </div>
          </div>

          <QuietInput
            label={t("操作名 (action)", "Action")}
            disabled={disabled}
            value={action}
            placeholder={t("例如：保存、重建模型、命令面板", "e.g. Save, Extrude, Command Palette")}
            onChange={(e) =>
              onChangeBinding({
                action: e.target.value,
                category,
                note,
              })
            }
          />

          <QuietInput
            label={t("分类 (category)", "Category")}
            disabled={disabled}
            value={category}
            placeholder={t("例如：文件、编辑、视图", "e.g. File, Edit, View")}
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
              {t("备注 (note)", "Note")}
            </label>
            <textarea
              id="mkn-binding-note"
              rows={5}
              disabled={disabled}
              value={note}
              placeholder={t("触发条件、使用技巧", "Usage context or tips")}
              onChange={(e) =>
                onChangeBinding({
                  action,
                  category,
                  note: e.target.value,
                })
              }
              className="qp-textarea resize-none"
            />
          </div>
        </div>
      )}

      {/* Pinned footer: Save status + Delete action */}
      <div
        className="mt-auto flex shrink-0 flex-col gap-2.5 pt-3"
        style={{ borderTop: "1px solid var(--qp-border-subtle)" }}
      >
        <div
          data-testid="save-status"
          className="flex items-center gap-1.5 text-xs font-medium"
          style={{ color: statusView.color }}
        >
          {statusView.showCheck ? (
            <Check size={14} aria-hidden="true" />
          ) : null}
          <span>{statusView.text}</span>
        </div>

        <div className="flex items-center gap-2">
          <QuietTooltip
            label={t("删除该快捷键绑定", "Delete this binding")}
            actionId="app.deleteBinding"
            className="flex-1"
          >
            <QuietButton
              size="md"
              variant="danger"
              icon={<Trash2 size={14} />}
              disabled={disabled || !selectedKey || !binding}
              onClick={onDeleteBinding}
              className="w-full"
            >
              {t("删除绑定", "Delete Binding")}
            </QuietButton>
          </QuietTooltip>
        </div>
      </div>
    </aside>
  );
}
