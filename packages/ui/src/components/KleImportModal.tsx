import { useEffect, useState, type ChangeEvent } from "react";
import { Keyboard, Upload, X } from "lucide-react";
import {
  buildKleImportDraft,
  inferModifierFromCode,
  parseKleJson,
  sanitizeAppFileName,
  type KeyboardLayout,
  type KeyDef,
  type KleImportDraft,
} from "@mamekeynote/core";
import { QuietButton, QuietInput } from "../shared/index.js";

export interface KleImportModalProps {
  readonly busy?: boolean;
  readonly onSaveLayout: (
    layout: KeyboardLayout,
    applyToCurrent: boolean,
  ) => Promise<void> | void;
  readonly onClose: () => void;
  readonly showApplyCheckbox?: boolean;
}

export function KleImportModal({
  busy = false,
  onSaveLayout,
  onClose,
  showApplyCheckbox = true,
}: KleImportModalProps) {
  const [rawJson, setRawJson] = useState("");
  const [layoutName, setLayoutName] = useState("");
  const [draft, setDraft] = useState<KleImportDraft | null>(null);
  const [rawEntries, setRawEntries] = useState<
    Array<{ keyDef: KeyDef; rawLegend: string }>
  >([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [recordingPhysical, setRecordingPhysical] = useState(false);
  const [applyToCurrent, setApplyToCurrent] = useState(true);

  const rebuildDraft = (
    nextName: string,
    nextEntries: Array<{ keyDef: KeyDef; rawLegend: string }>,
  ) => {
    const cleanName = nextName.trim() || "自定义 KLE 配列";
    const safeId =
      sanitizeAppFileName(cleanName).toLowerCase().replace(/\s+/g, "-") ||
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
  const hasBlockingIssues = unmatchedCount > 0 || duplicateCount > 0;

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
        aria-label="导入 KLE 配列"
        className="qp-panel flex max-h-[90vh] w-full max-w-4xl flex-col gap-3 overflow-y-auto p-5"
        style={{ boxShadow: "var(--qp-shadow-overlay)" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="qp-section-title m-0">导入 KLE 配列（keyboard-layout-editor.com）</h2>
            <p className="qp-caption mt-1 mb-0">
              自动解析几何坐标、ISO 回车、旋转与装饰键，忽略原外观颜色；未识别或重复键可点击后按实体键录入。
            </p>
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

        <div className="flex flex-wrap items-center gap-2">
          <label className="qp-btn qp-btn-secondary qp-btn-sm cursor-pointer">
            <Upload size={13} aria-hidden="true" />
            <span>选择 KLE JSON 文件</span>
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleFileChange}
            />
          </label>
          <div className="min-w-[200px] flex-1">
            <QuietInput
              aria-label="配列名称"
              placeholder="输入配列名称（保存至 layouts 子目录）"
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

        <textarea
          aria-label="粘贴 KLE JSON"
          rows={3}
          value={rawJson}
          onChange={(e) => handleParse(e.target.value)}
          placeholder='也可以直接粘贴从 keyboard-layout-editor.com 下载的 JSON 内容，例如：[["Esc","1","2"],[{"w":1.25},"Ctrl","Space"]]'
          className="qp-textarea font-mono text-xs"
        />

        {parseError ? (
          <div role="alert" className="qp-alert qp-alert-danger">
            {parseError}
          </div>
        ) : null}

        {draft ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                共解析 <strong>{draft.keys.length}</strong> 键 · 未识别{" "}
                <strong
                  style={{
                    color:
                      unmatchedCount > 0
                        ? "var(--qp-status-warning-fg)"
                        : "var(--qp-status-ready-fg)",
                  }}
                >
                  {unmatchedCount}
                </strong>{" "}
                · 重复 code{" "}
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
                点击任意按键可手动指定 KeyboardEvent.code 或按实体键录入
              </span>
            </div>

            {/* Interactive Geometry Preview */}
            <div
              className="qp-subpanel-inset overflow-x-auto p-3"
              aria-label="KLE 配列预览"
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
                      title={`${k.label} → ${k.code || "未识别"}`}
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
                          {k.d ? "装饰" : k.code || "未识别"}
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
                  <label className="qp-label mb-1 block">键帽显示名</label>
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
                    placeholder="如 KeyA / Enter / F13"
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
                  {recordingPhysical ? "请按实体键（Esc 取消）" : "按实体键录入"}
                </QuietButton>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedKey.keyDef.d)}
                    onChange={(e) =>
                      updateKeyAt(selectedKey.index, { d: e.target.checked })
                    }
                  />
                  <span>装饰键</span>
                </label>
              </div>
            ) : null}
          </>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {showApplyCheckbox ? (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
              <input
                type="checkbox"
                checked={applyToCurrent}
                onChange={(e) => setApplyToCurrent(e.target.checked)}
              />
              <span>保存后立即切换当前软件使用此配列</span>
            </label>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <QuietButton size="sm" variant="ghost" disabled={busy} onClick={onClose}>
              取消
            </QuietButton>
            <QuietButton
              size="sm"
              variant="primary"
              disabled={busy || !draft || hasBlockingIssues}
              onClick={() => {
                if (!draft || hasBlockingIssues) return;
                void onSaveLayout(draft.layout, applyToCurrent);
              }}
            >
              {hasBlockingIssues ? "请先修正未识别或重复键" : "保存配列"}
            </QuietButton>
          </div>
        </div>
      </div>
    </div>
  );
}
