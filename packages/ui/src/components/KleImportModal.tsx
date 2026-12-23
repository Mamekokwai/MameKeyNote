import { useEffect, useState, type ChangeEvent } from "react";
import { Keyboard, Upload, X } from "lucide-react";
import {
  buildKleImportDraft,
  finalizeKleLayoutForSave,
  inferModifierFromCode,
  parseKleJson,
  sanitizeAppFileName,
  type KeyboardLayout,
  type KeyDef,
  type KleImportDraft,
} from "@mamekeynote/core";
import { QuietButton, QuietInput, QuietSwitch } from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";

export interface KleImportModalProps {
  readonly busy?: boolean;
  readonly editingLayout?: KeyboardLayout | null;
  readonly onSaveLayout: (
    layout: KeyboardLayout,
    applyToCurrent: boolean,
  ) => Promise<void> | void;
  readonly onClose: () => void;
  readonly showApplyCheckbox?: boolean;
}

export function KleImportModal({
  busy = false,
  editingLayout = null,
  onSaveLayout,
  onClose,
  showApplyCheckbox = true,
}: KleImportModalProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const isEditing = Boolean(editingLayout);
  const initialEntries = editingLayout
    ? editingLayout.keys.map((keyDef) => ({
        keyDef,
        rawLegend: keyDef.label,
      }))
    : [];
  const [rawJson, setRawJson] = useState("");
  const [layoutName, setLayoutName] = useState(editingLayout?.name ?? "");
  const [draft, setDraft] = useState<KleImportDraft | null>(() =>
    editingLayout
      ? buildKleImportDraft(editingLayout.id, editingLayout.name, initialEntries)
      : null,
  );
  const [rawEntries, setRawEntries] =
    useState<Array<{ keyDef: KeyDef; rawLegend: string }>>(initialEntries);
  const [parseError, setParseError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(
    editingLayout && initialEntries.length > 0 ? 0 : null,
  );
  const [recordingPhysical, setRecordingPhysical] = useState(false);
  const [applyToCurrent, setApplyToCurrent] = useState(!isEditing);

  const rebuildDraft = (
    nextName: string,
    nextEntries: Array<{ keyDef: KeyDef; rawLegend: string }>,
  ) => {
    const cleanName = nextName.trim() || "自定义 KLE 配列";
    const safeId = editingLayout
      ? editingLayout.id
      : sanitizeAppFileName(cleanName).toLowerCase().replace(/\s+/g, "-") ||
        "custom-layout";
    const rebuilt = buildKleImportDraft(safeId, cleanName, nextEntries);
    setDraft(rebuilt);
  };

  const handleParse = (jsonText: string, fileHint?: string) => {
    setRawJson(jsonText);
    setParseError(null);
    if (!jsonText.trim()) {
      setDraft(null);
      setRawEntries([]);
      setSelectedIndex(null);
      return;
    }
    try {
      const parsed = parseKleJson(jsonText, fileHint || layoutName || undefined);
      setLayoutName(parsed.layout.name);
      const entries = parsed.keys.map((k) => ({
        keyDef: k.keyDef,
        rawLegend: k.rawLegend,
      }));
      setRawEntries(entries);
      setDraft(parsed);
      // 自动选中第一个未识别或重复的按键方便立即修正
      const firstIssue =
        parsed.unmatchedIndices[0] ??
        Object.values(parsed.duplicateCodes)[0]?.[0] ??
        null;
      setSelectedIndex(firstIssue);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setParseError(detail);
      setDraft(null);
      setRawEntries([]);
      setSelectedIndex(null);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const stem = file.name.replace(/\.json$/i, "");
    const reader = new FileReader();
    reader.onload = () => {
      handleParse(String(reader.result ?? ""), stem);
    };
    reader.readAsText(file, "utf-8");
  };

  const updateKeyAt = (index: number, patch: Partial<KeyDef>) => {
    setRawEntries((prev) => {
      const next = prev.map((entry, idx) => {
        if (idx !== index) return entry;
        const nextCode = patch.code !== undefined ? patch.code : entry.keyDef.code;
        const inferredMod = inferModifierFromCode(nextCode);
        const merged: KeyDef = {
          ...entry.keyDef,
          ...patch,
          isModifier: inferredMod ? true : undefined,
          modifier: inferredMod,
        };
        return { ...entry, keyDef: merged };
      });
      rebuildDraft(layoutName, next);
      return next;
    });
  };

  useEffect(() => {
    if (!recordingPhysical || selectedIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape" && !e.ctrlKey && !e.shiftKey && !e.altKey) {
        setRecordingPhysical(false);
        return;
      }
      updateKeyAt(selectedIndex, { code: e.code });
      setRecordingPhysical(false);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingPhysical, selectedIndex, layoutName]);

  const selectedKey =
    draft && selectedIndex !== null ? draft.keys[selectedIndex] ?? null : null;
  const duplicateCount = draft ? Object.keys(draft.duplicateCodes).length : 0;
  const unmatchedCount = draft ? draft.unmatchedIndices.length : 0;
  const hasBlockingIssues = duplicateCount > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.42)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          isEditing
            ? t("编辑自定义配列", "Edit custom layout")
            : t("导入 KLE 配列", "Import KLE layout")
        }
        className="qp-panel flex max-h-[90vh] w-full max-w-4xl flex-col gap-3 overflow-y-auto p-5"
        style={{ boxShadow: "var(--qp-shadow-overlay)" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="qp-section-title m-0">
              {isEditing
                ? t("编辑自定义配列", "Edit custom layout")
                : t(
                    "导入 KLE 配列（keyboard-layout-editor.com）",
                    "Import KLE layout (keyboard-layout-editor.com)",
                  )}
            </h2>
            <p className="qp-caption mt-1 mb-0">
              {isEditing
                ? t(
                    "修改配列名称或点击任意按键调整显示名、KeyboardEvent.code 与装饰键状态，保存后将保留原配列 ID。",
                    "Edit layout name or click any key to adjust label, KeyboardEvent.code, or decal flag while preserving layout ID.",
                  )
                : t(
                    "自动解析几何坐标、ISO 回车、旋转与装饰键，忽略原外观颜色；未识别或重复键可点击后按实体键录入。",
                    "Auto-parses geometry, ISO enter, rotation and decals; original colors are ignored. Click unmatched or duplicate keys to record physical keys.",
                  )}
            </p>
          </div>
          <button
            type="button"
            aria-label={t("关闭弹窗", "Close dialog")}
            disabled={busy}
            onClick={onClose}
            className="qp-btn qp-btn-ghost qp-btn-sm px-1.5"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isEditing ? (
            <label className="qp-btn qp-btn-secondary qp-btn-sm cursor-pointer">
              <Upload size={13} aria-hidden="true" />
              <span>{t("选择 KLE JSON 文件", "Choose KLE JSON file")}</span>
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleFileChange}
              />
            </label>
          ) : null}
          <div className="min-w-[200px] flex-1">
            <QuietInput
              aria-label={t("配列名称", "Layout name")}
              placeholder={t("输入配列名称（保存至 layouts 子目录）", "Layout name (saved to layouts folder)")}
              value={layoutName}
              onChange={(e) => {
                setLayoutName(e.target.value);
                if (rawEntries.length > 0) {
                  rebuildDraft(e.target.value, rawEntries);
                }
              }}
            />
          </div>
        </div>

        {!isEditing ? (
          <textarea
            aria-label={t("粘贴 KLE JSON", "Paste KLE JSON")}
            rows={3}
            value={rawJson}
            onChange={(e) => handleParse(e.target.value)}
            placeholder={t(
              '也可以直接粘贴从 keyboard-layout-editor.com 下载的 JSON 内容，例如：[["Esc","1","2"],[{"w":1.25},"Ctrl","Space"]]',
              'Or paste JSON downloaded from keyboard-layout-editor.com, e.g.: [["Esc","1","2"],[{"w":1.25},"Ctrl","Space"]]',
            )}
            className="qp-textarea w-full max-w-full min-h-[96px] max-h-[45vh] resize-y font-mono text-xs"
          />
        ) : null}

        {parseError ? (
          <div role="alert" className="qp-alert qp-alert-danger">
            {parseError}
          </div>
        ) : null}

        {draft ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                {t("共解析 ", "Parsed ")}<strong>{draft.keys.length}</strong>{t(" 键 · 未识别 ", " keys · unmatched ")}
                <strong
                  style={{
                    color:
                      unmatchedCount > 0
                        ? "var(--qp-status-warning-fg)"
                        : "var(--qp-status-ready-fg)",
                  }}
                >
                  {unmatchedCount}
                </strong>
                {t(" · 重复 code ", " · duplicate codes ")}
                <strong
                  style={{
                    color:
                      duplicateCount > 0
                        ? "var(--qp-status-danger-fg)"
                        : "var(--qp-status-ready-fg)",
                  }}
                >
                  {duplicateCount}
                </strong>
              </span>
              <span className="qp-caption">
                {unmatchedCount > 0
                  ? t(
                      "未识别键保存时将自动作为空白占位，也可点击单独按实体键录入",
                      "Unmatched keys will be saved as blank slots automatically, or click to map",
                    )
                  : t(
                      "点击任意按键可手动指定 KeyboardEvent.code 或按实体键录入",
                      "Click any key to set KeyboardEvent.code or record a physical key",
                    )}
              </span>
            </div>

            {/* Interactive Geometry Preview */}
            <div
              className="qp-subpanel-inset overflow-x-auto p-3"
              aria-label={t("KLE 配列预览", "KLE layout preview")}
            >
              <div
                className="relative mx-auto"
                style={{
                  width: `${Math.min(820, Math.max(320, draft.layout.width * 44))}px`,
                  aspectRatio: `${draft.layout.width} / ${draft.layout.height}`,
                }}
              >
                {draft.keys.map((item) => {
                  const k = item.keyDef;
                  const isSel = selectedIndex === item.index;
                  const leftPct = (k.x / draft.layout.width) * 100;
                  const topPct = (k.y / draft.layout.height) * 100;
                  const widthPct = (k.w / draft.layout.width) * 100;
                  const heightPct = (k.h / draft.layout.height) * 100;

                  const hasRot = typeof k.r === "number" && k.r !== 0;
                  const originX =
                    hasRot && k.rx !== undefined
                      ? `${((k.rx - k.x) / k.w) * 100}%`
                      : "0% 0%";
                  const originY =
                    hasRot && k.ry !== undefined
                      ? `${((k.ry - k.y) / k.h) * 100}%`
                      : "0%";

                  let borderColor = "var(--qp-border-default)";
                  let bgColor = "var(--qp-bg-surface)";
                  if (item.matchStatus === "unmatched") {
                    borderColor = "var(--qp-status-warning-fg)";
                    bgColor = "var(--qp-status-warning-bg)";
                  } else if (item.matchStatus === "duplicate") {
                    borderColor = "var(--qp-status-danger-fg)";
                    bgColor = "var(--qp-status-danger-bg)";
                  } else if (item.matchStatus === "decal") {
                    bgColor = "transparent";
                  }
                  if (isSel) {
                    borderColor = "var(--qp-accent-default)";
                  }

                  return (
                    <button
                      key={item.index}
                      type="button"
                      onClick={() => {
                        setSelectedIndex(item.index);
                        setRecordingPhysical(false);
                      }}
                      title={`${k.label} → ${k.code || t("未识别", "unmatched")}`}
                      style={{
                        position: "absolute",
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                        width: `${widthPct}%`,
                        height: `${heightPct}%`,
                        padding: "2px",
                        border: "none",
                        background: "transparent",
                        transform: hasRot ? `rotate(${k.r}deg)` : undefined,
                        transformOrigin: hasRot ? `${originX} ${originY}` : undefined,
                      }}
                    >
                      <span
                        className="flex h-full w-full flex-col items-center justify-center overflow-hidden rounded text-[10px]"
                        style={{
                          border: `${isSel ? 2 : 1}px ${
                            k.d ? "dashed" : "solid"
                          } ${borderColor}`,
                          backgroundColor: bgColor,
                          color: "var(--qp-text-primary)",
                        }}
                      >
                        <span className="max-w-full truncate font-semibold">
                          {k.label || "?"}
                        </span>
                        <span
                          className="max-w-full truncate text-[9px]"
                          style={{ color: "var(--qp-text-muted)" }}
                        >
                          {k.d ? t("装饰", "decal") : k.code || t("未识别", "unmatched")}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedKey ? (
              <div className="qp-subpanel-inset flex flex-wrap items-end gap-2.5 p-3">
                <div className="min-w-[140px] flex-1">
                  <label className="qp-label mb-1 block">{t("键帽显示名", "Keycap label")}</label>
                  <QuietInput
                    value={selectedKey.keyDef.label}
                    onChange={(e) =>
                      updateKeyAt(selectedKey.index, { label: e.target.value })
                    }
                  />
                </div>
                <div className="min-w-[170px] flex-1">
                  <label className="qp-label mb-1 block">
                    KeyboardEvent.code
                  </label>
                  <QuietInput
                    value={selectedKey.keyDef.code}
                    placeholder={t("如 KeyA / Fn / MO1 / TT2", "e.g. KeyA / Fn / MO1 / TT2")}
                    disabled={Boolean(selectedKey.keyDef.d)}
                    onChange={(e) =>
                      updateKeyAt(selectedKey.index, { code: e.target.value })
                    }
                  />
                </div>
                <QuietButton
                  size="sm"
                  variant={recordingPhysical ? "primary" : "secondary"}
                  disabled={Boolean(selectedKey.keyDef.d)}
                  onClick={() => setRecordingPhysical((prev) => !prev)}
                >
                  <Keyboard size={13} aria-hidden="true" />
                  {recordingPhysical
                    ? t("请按实体键（Esc 取消）", "Press a key (Esc to cancel)")
                    : t("按实体键录入", "Record physical key")}
                </QuietButton>
                <div className="flex items-center gap-2 pb-1">
                  <QuietSwitch
                    checked={Boolean(selectedKey.keyDef.d)}
                    label={t("装饰键", "Decal key")}
                    onChange={(next) =>
                      updateKeyAt(selectedKey.index, { d: next })
                    }
                  />
                  <span className="text-xs">{t("装饰键", "Decal key")}</span>
                </div>
              </div>
            ) : null}
          </>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {showApplyCheckbox && !isEditing ? (
            <div className="flex items-center gap-2">
              <QuietSwitch
                checked={applyToCurrent}
                label={t("保存后立即切换当前软件使用此配列", "Apply layout to current app after saving")}
                onChange={setApplyToCurrent}
              />
              <span className="text-xs">
                {t("保存后立即切换当前软件使用此配列", "Apply layout to current app after saving")}
              </span>
            </div>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <QuietButton size="sm" variant="ghost" disabled={busy} onClick={onClose}>
              {t("取消", "Cancel")}
            </QuietButton>
            <QuietButton
              size="sm"
              variant="primary"
              disabled={busy || !draft || hasBlockingIssues}
              onClick={() => {
                if (!draft || hasBlockingIssues) return;
                void onSaveLayout(finalizeKleLayoutForSave(draft), applyToCurrent);
              }}
            >
              {hasBlockingIssues
                ? t("请先修正重复键", "Fix duplicate keys first")
                : isEditing
                  ? t("保存修改", "Save changes")
                  : t("保存配列", "Save layout")}
            </QuietButton>
          </div>
        </div>
      </div>
    </div>
  );
}
