import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { ChevronDown, ChevronRight, Code2, Keyboard, Layers, Upload, X } from "lucide-react";
import {
  applyQmkKeymapJsonToLayout,
  applyViaBackupToLayout,
  buildKleImportDraft,
  ensureLayoutKeyIds,
  finalizeKleLayoutForSave,
  importQmkLayoutPair,
  importViaLayoutPair,
  inferModifierFromCode,
  parseKleJson,
  parseQmkInfoJson,
  parseRelaxedJson,
  parseViaDefinitionJson,
  projectLayoutForLayer,
  sanitizeAppFileName,
  type ApplyBackupResult,
  type KeyboardLayout,
  type KeyboardLayoutLayer,
  type KeyDef,
  type KleImportDraft,
  type ManualKeyMapping,
  type ViaLayoutMeta,
  type ViaLayoutOptionDef,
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

type ImportMode = "kle" | "via-qmk";

function decodeFileBytes(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  }
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf
  ) {
    return new TextDecoder("utf-8").decode(bytes.subarray(3));
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder("gb18030").decode(bytes);
    } catch {
      return new TextDecoder("utf-8").decode(bytes);
    }
  }
}

async function readTextFromFile(file: File): Promise<string> {
  if (typeof file.arrayBuffer === "function") {
    const buf = await file.arrayBuffer();
    return decodeFileBytes(new Uint8Array(buf));
  }
  if (typeof file.text === "function") {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = reader.result;
      if (res instanceof ArrayBuffer) {
        resolve(decodeFileBytes(new Uint8Array(res)));
      } else {
        resolve(typeof res === "string" ? res : "");
      }
    };
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsArrayBuffer(file);
  });
}

function detectDefinitionKind(raw: string): "via" | "qmk" | null {
  try {
    const parsed = parseRelaxedJson(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const rec = parsed as Record<string, unknown>;
    const layouts = rec["layouts"];
    if (layouts && typeof layouts === "object" && !Array.isArray(layouts)) {
      const lRec = layouts as Record<string, unknown>;
      if (Array.isArray(lRec["keymap"]) && rec["matrix"]) {
        return "via";
      }
      const hasQmkLayout = Object.values(lRec).some(
        (v) =>
          v &&
          typeof v === "object" &&
          !Array.isArray(v) &&
          Array.isArray((v as Record<string, unknown>)["layout"]),
      );
      if (hasQmkLayout) {
        return "qmk";
      }
    }
    return null;
  } catch {
    return null;
  }
}

function detectExplicitBackupKind(raw: string): "via" | "qmk" | null {
  try {
    const parsed = parseRelaxedJson(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const rec = parsed as Record<string, unknown>;
    if (!Array.isArray(rec["layers"]) || rec["layers"].length === 0) {
      return null;
    }
    if (typeof rec["layout"] === "string" && rec["vendorProductId"] === undefined) {
      return "qmk";
    }
    if (rec["vendorProductId"] !== undefined || Array.isArray(rec["macros"]) || Array.isArray(rec["encoders"])) {
      return "via";
    }
    if (Array.isArray(rec["layers"][0])) {
      return "via";
    }
    return null;
  } catch {
    return null;
  }
}

function detectBackupKind(raw: string): "via" | "qmk" {
  return detectExplicitBackupKind(raw) ?? "via";
}

function formatPreviewKeySubtext(k: KeyDef, decalLabel: string, unmatchedLabel: string): string {
  if (k.d) return decalLabel;
  if (!k.code) return unmatchedLabel;
  if (k.code.startsWith("FW_")) return "";
  return k.code;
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

  // 新建模式切换：KLE 配列 | VIA / QMK 多层
  const [importMode, setImportMode] = useState<ImportMode>("kle");

  // --- KLE / 常规编辑状态 ---
  const [rawJson, setRawJson] = useState("");
  const [layoutName, setLayoutName] = useState(editingLayout?.name ?? "");
  const [draft, setDraft] = useState<KleImportDraft | null>(() =>
    editingLayout
      ? buildKleImportDraft(editingLayout.id, editingLayout.name, initialEntries)
      : null,
  );
  const [rawEntries, setRawEntries] =
    useState<Array<{ keyDef: KeyDef; rawLegend: string }>>(initialEntries);
  const [preservedLayers, setPreservedLayers] = useState<
    readonly KeyboardLayoutLayer[] | undefined
  >(editingLayout?.layers);
  const [preservedManualMappings] = useState<
    readonly ManualKeyMapping[] | undefined
  >(editingLayout?.manualMappings);
  const [preservedViaMeta, setPreservedViaMeta] = useState<
    ViaLayoutMeta | undefined
  >(editingLayout?.viaMeta);
  const [parseError, setParseError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(
    editingLayout && initialEntries.length > 0 ? 0 : null,
  );
  const [recordingPhysical, setRecordingPhysical] = useState(false);
  const [applyToCurrent, setApplyToCurrent] = useState(!isEditing);

  // --- 新建 VIA / QMK 多层状态 ---
  const [viaDefRaw, setViaDefRaw] = useState("");
  const [viaDefFileName, setViaDefFileName] = useState<string | null>(null);
  const [viaBackupRaw, setViaBackupRaw] = useState("");
  const [viaBackupFileName, setViaBackupFileName] = useState<string | null>(null);
  const [showViaPaste, setShowViaPaste] = useState(false);
  const [viaLayoutChoices, setViaLayoutChoices] = useState<Record<number, number>>({});
  const [qmkLayoutChoice, setQmkLayoutChoice] = useState<string>("");
  const [viaName, setViaName] = useState("");
  const [viaPreviewLayer, setViaPreviewLayer] = useState(0);

  // --- 编辑模式重导备份状态 ---
  const [reimportOpen, setReimportOpen] = useState(false);
  const [editKleSourceOpen, setEditKleSourceOpen] = useState(false);
  const [reimportRaw, setReimportRaw] = useState("");
  const [reimportFileName, setReimportFileName] = useState<string | null>(null);
  const [showReimportPaste, setShowReimportPaste] = useState(false);
  const [reimportError, setReimportError] = useState<string | null>(null);
  const [reimportResult, setReimportResult] = useState<ApplyBackupResult | null>(null);
  const [reimportAppliedNotice, setReimportAppliedNotice] = useState<string | null>(null);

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

  const handleParse = (jsonText: string, fileHint?: string, fileName?: string) => {
    setRawJson(jsonText);
    setParseError(null);
    if (!jsonText.trim()) {
      setDraft(null);
      setRawEntries([]);
      setSelectedIndex(null);
      return;
    }
    // 新建模式下智能分流：若用户在「KLE 配列」页直接导入了 VIA/QMK 定义或备份 JSON，自动切换至 VIA/QMK 标签页并填入对应槽位
    if (!isEditing) {
      const defKind = detectDefinitionKind(jsonText);
      if (defKind) {
        setImportMode("via-qmk");
        setViaDefFileName(fileName ?? null);
        setViaLayoutChoices({});
        setQmkLayoutChoice("");
        setViaName("");
        setViaDefRaw(jsonText);
        setRawJson("");
        setDraft(null);
        setRawEntries([]);
        return;
      }
      const backupKind = detectExplicitBackupKind(jsonText);
      if (backupKind) {
        setImportMode("via-qmk");
        setViaBackupFileName(fileName ?? null);
        setViaBackupRaw(jsonText);
        setRawJson("");
        setDraft(null);
        setRawEntries([]);
        return;
      }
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

  const handleReplaceKleSource = (jsonText: string) => {
    setRawJson(jsonText);
    setParseError(null);
    if (!jsonText.trim()) {
      return;
    }
    try {
      const keepName = layoutName.trim() || editingLayout?.name || "自定义 KLE 配列";
      const parsed = parseKleJson(jsonText, keepName);
      const entries = parsed.keys.map((k) => ({
        keyDef: k.keyDef,
        rawLegend: k.rawLegend,
      }));
      setRawEntries(entries);
      rebuildDraft(keepName, entries);
      const firstIssue =
        parsed.unmatchedIndices[0] ??
        Object.values(parsed.duplicateCodes)[0]?.[0] ??
        null;
      setSelectedIndex(firstIssue);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setParseError(detail);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const stem = file.name.replace(/\.(?:json|txt|kle)$/i, "");
    try {
      const text = await readTextFromFile(file);
      handleParse(text, stem, file.name);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : String(err));
    } finally {
      input.value = "";
    }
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

  // --- 新建 VIA / QMK 成对解析 ---
  const viaDefInfo = useMemo<{
    kind: "via" | "qmk" | null;
    layoutOptions: readonly ViaLayoutOptionDef[];
    qmkLayouts: readonly string[];
    defaultName: string;
    defError: string | null;
  }>(() => {
    if (!viaDefRaw.trim()) {
      return { kind: null, layoutOptions: [], qmkLayouts: [], defaultName: "", defError: null };
    }
    const kind = detectDefinitionKind(viaDefRaw);
    if (kind === "via") {
      try {
        const parsed = parseViaDefinitionJson(viaDefRaw, {
          layoutChoices: viaLayoutChoices,
        });
        return {
          kind: "via",
          layoutOptions: parsed.layoutOptions,
          qmkLayouts: [],
          defaultName: parsed.layout.name,
          defError: null,
        };
      } catch (err) {
        return {
          kind: "via",
          layoutOptions: [],
          qmkLayouts: [],
          defaultName: "",
          defError: err instanceof Error ? err.message : String(err),
        };
      }
    }
    if (kind === "qmk") {
      try {
        const parsed = parseQmkInfoJson(viaDefRaw);
        return {
          kind: "qmk",
          layoutOptions: [],
          qmkLayouts: parsed.availableLayoutNames,
          defaultName: parsed.keyboardName,
          defError: null,
        };
      } catch (err) {
        return {
          kind: "qmk",
          layoutOptions: [],
          qmkLayouts: [],
          defaultName: "",
          defError: err instanceof Error ? err.message : String(err),
        };
      }
    }
    return {
      kind: null,
      layoutOptions: [],
      qmkLayouts: [],
      defaultName: "",
      defError: t(
        "无法识别定义文件格式，请提供 VIA 键盘定义 JSON（含 matrix 与 layouts.keymap）或 QMK info.json",
        "Unrecognized definition file. Provide a VIA definition JSON (matrix + layouts.keymap) or QMK info.json.",
      ),
    };
  }, [viaDefRaw, viaLayoutChoices, locale]);

  useEffect(() => {
    if (viaDefInfo.defaultName && !viaName) {
      setViaName(viaDefInfo.defaultName);
    }
  }, [viaDefInfo.defaultName, viaName]);

  const viaPairEvaluation = useMemo<{
    result: ApplyBackupResult | null;
    error: string | null;
    missingHint: string | null;
  }>(() => {
    if (!viaDefRaw.trim() && !viaBackupRaw.trim()) {
      return {
        result: null,
        error: null,
        missingHint: t(
          "请同时提供「键盘定义文件」和「键位备份文件」以生成带完整键值的多层配列。",
          "Provide both a keyboard definition file and a keymap backup file to create a multi-layer layout.",
        ),
      };
    }
    if (!viaDefRaw.trim()) {
      return {
        result: null,
        error: null,
        missingHint: t(
          "还缺少「键盘定义文件」（VIA 定义 .json 或 QMK info.json），补齐后即可保存。",
          "Keyboard definition file is still required (VIA definition .json or QMK info.json).",
        ),
      };
    }
    if (viaDefInfo.defError) {
      return { result: null, error: viaDefInfo.defError, missingHint: null };
    }
    if (!viaBackupRaw.trim()) {
      return {
        result: null,
        error: null,
        missingHint: t(
          "已识别键盘定义，请继续提供「键位备份文件」（VIA .layout.json 或 QMK keymap.json）以填充键值。",
          "Definition loaded. Now provide a keymap backup file (VIA .layout.json or QMK keymap.json) to populate keycodes.",
        ),
      };
    }

    try {
      const applied =
        viaDefInfo.kind === "qmk"
          ? importQmkLayoutPair(viaDefRaw, viaBackupRaw, {
              layoutName: qmkLayoutChoice || undefined,
            })
          : importViaLayoutPair(viaDefRaw, viaBackupRaw, {
              layoutChoices: viaLayoutChoices,
            });
      return { result: applied, error: null, missingHint: null };
    } catch (err) {
      return {
        result: null,
        error: err instanceof Error ? err.message : String(err),
        missingHint: null,
      };
    }
  }, [viaDefRaw, viaBackupRaw, viaDefInfo, viaLayoutChoices, qmkLayoutChoice, locale]);

  useEffect(() => {
    setViaPreviewLayer(0);
  }, [viaPairEvaluation.result?.layout.id, viaPairEvaluation.result?.layerCount]);

  const viaProjectedPreview = useMemo(() => {
    if (!viaPairEvaluation.result) return null;
    return projectLayoutForLayer(viaPairEvaluation.result.layout, viaPreviewLayer);
  }, [viaPairEvaluation.result, viaPreviewLayer]);

  // --- 编辑模式重导备份解析 ---
  const evaluateReimportBackup = (
    rawText: string,
    confirmedAlignment = false,
  ): ApplyBackupResult | null => {
    if (!editingLayout || !draft) return null;
    setReimportError(null);
    setReimportAppliedNotice(null);
    if (!rawText.trim()) {
      setReimportResult(null);
      return null;
    }

    const currentBaseLayout: KeyboardLayout = ensureLayoutKeyIds({
      ...editingLayout,
      ...finalizeKleLayoutForSave(draft),
      id: editingLayout.id,
      name: layoutName.trim() || editingLayout.name,
      ...(preservedLayers ? { layers: preservedLayers } : {}),
      ...(preservedManualMappings ? { manualMappings: preservedManualMappings } : {}),
      ...(preservedViaMeta ? { viaMeta: preservedViaMeta } : {}),
    });

    try {
      const backupKind = detectBackupKind(rawText);
      const res =
        backupKind === "qmk"
          ? applyQmkKeymapJsonToLayout(currentBaseLayout, rawText, {
              confirmedAlignment,
            })
          : applyViaBackupToLayout(currentBaseLayout, rawText, {
              confirmedAlignment,
            });
      setReimportResult(res);
      return res;
    } catch (err) {
      setReimportResult(null);
      setReimportError(err instanceof Error ? err.message : String(err));
      return null;
    }
  };

  const commitReimportResult = (applied: ApplyBackupResult) => {
    const nextEntries = applied.layout.keys.map((k) => ({
      keyDef: k,
      rawLegend: k.label,
    }));
    setRawEntries(nextEntries);
    setPreservedLayers(applied.layout.layers);
    setPreservedViaMeta(applied.layout.viaMeta);
    rebuildDraft(layoutName, nextEntries);
    setReimportResult(null);
    setReimportOpen(false);
    setReimportAppliedNotice(
      t(
        `已刷新 ${applied.layerCount} 层键位数据（保留原稳定键位与手动映射），点击下方「保存修改」生效。`,
        `Refreshed ${applied.layerCount} layers (stable key IDs and manual mappings preserved). Click "Save changes" to persist.`,
      ),
    );
  };

  const selectedKey =
    draft && selectedIndex !== null ? draft.keys[selectedIndex] ?? null : null;
  const duplicateCount = draft ? Object.keys(draft.duplicateCodes).length : 0;
  const unmatchedCount = draft ? draft.unmatchedIndices.length : 0;
  // 多层固件配列（如分裂空格）允许合法同键码，编辑模式不再误拦保存
  const hasBlockingIssues =
    duplicateCount > 0 &&
    !(isEditing && Boolean(preservedLayers && preservedLayers.length > 0));

  const canSaveViaQmk = Boolean(
    viaPairEvaluation.result &&
      viaPairEvaluation.result.status === "applied" &&
      !viaPairEvaluation.error,
  );

  const handleSave = () => {
    if (!isEditing && importMode === "via-qmk") {
      if (!viaPairEvaluation.result || !canSaveViaQmk) return;
      const base = viaPairEvaluation.result.layout;
      const finalName = viaName.trim() || base.name;
      const safeId =
        sanitizeAppFileName(finalName).toLowerCase().replace(/\s+/g, "-") ||
        base.id;
      const finalLayout: KeyboardLayout = ensureLayoutKeyIds({
        ...base,
        id: safeId,
        name: finalName,
      });
      void onSaveLayout(finalLayout, applyToCurrent);
      return;
    }

    if (!draft || hasBlockingIssues) return;
    const finalized = finalizeKleLayoutForSave(draft);
    const mergedLayout: KeyboardLayout = isEditing && editingLayout
      ? ensureLayoutKeyIds({
          ...editingLayout,
          ...finalized,
          ...(preservedLayers && preservedLayers.length > 0
            ? { layers: preservedLayers }
            : {}),
          ...(preservedManualMappings && preservedManualMappings.length > 0
            ? { manualMappings: preservedManualMappings }
            : {}),
          ...(preservedViaMeta ? { viaMeta: preservedViaMeta } : {}),
        })
      : finalized;
    void onSaveLayout(mergedLayout, applyToCurrent);
  };

  const alignmentPreviewMap = useMemo(() => {
    const map = new Map<string, string>();
    if (reimportResult?.status === "needs-confirmation") {
      for (const item of reimportResult.alignmentPreview) {
        map.set(item.keyId, item.nextLabel);
      }
    }
    return map;
  }, [reimportResult]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "var(--qp-backdrop)" }}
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
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="qp-section-title m-0">
              {isEditing
                ? t("编辑自定义配列", "Edit custom layout")
                : importMode === "via-qmk"
                  ? t("导入 VIA / QMK 多层配列", "Import VIA / QMK multi-layer layout")
                  : t(
                      "导入 KLE 配列（keyboard-layout-editor.com）",
                      "Import KLE layout (keyboard-layout-editor.com)",
                    )}
            </h2>
            <p className="qp-caption mt-1 mb-0">
              {isEditing
                ? t(
                    "修改配列名称、调整单个键位，或重新导入 VIA / QMK 键位备份以刷新多层数据（保留原配列 ID 与手动映射）。",
                    "Edit layout name/keys, or re-import a VIA/QMK keymap backup to refresh layers while preserving layout ID and manual mappings.",
                  )
                : importMode === "via-qmk"
                  ? t(
                      "成对导入键盘定义（VIA 定义 JSON 或 QMK info.json）与键位备份（VIA .layout.json 或 QMK keymap.json），自动生成多层配列。",
                      "Import both keyboard definition (VIA JSON or QMK info.json) and keymap backup (VIA .layout.json or QMK keymap.json) to build a multi-layer layout.",
                    )
                  : t(
                      "自动解析几何坐标、ISO 回车、旋转与装饰键，忽略原外观颜色；未识别或重复键可点击后按实体键录入。",
                      "Auto-parses geometry, ISO enter, rotation and decals; original colors are ignored. Click unmatched or duplicate keys to record physical keys.",
                    )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!isEditing ? (
              <div
                role="tablist"
                aria-label={t("导入格式切换", "Import format")}
                data-testid="layout-import-mode-switcher"
                className="qp-layer-seg"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={importMode === "kle"}
                  className={`qp-layer-seg-btn ${
                    importMode === "kle" ? "qp-layer-seg-btn-active" : ""
                  }`}
                  onClick={() => setImportMode("kle")}
                >
                  {t("KLE 配列", "KLE Layout")}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={importMode === "via-qmk"}
                  className={`qp-layer-seg-btn ${
                    importMode === "via-qmk" ? "qp-layer-seg-btn-active" : ""
                  }`}
                  onClick={() => setImportMode("via-qmk")}
                >
                  {t("VIA / QMK 多层", "VIA / QMK Layers")}
                </button>
              </div>
            ) : null}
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
        </div>

        {/* === 新建 VIA / QMK 多层模式 === */}
        {!isEditing && importMode === "via-qmk" ? (
          <div className="flex flex-col gap-3" data-testid="viaqmk-import-panel">
            <div className="flex flex-wrap items-center gap-2">
              <label className="qp-btn qp-btn-secondary qp-btn-sm cursor-pointer">
                <Upload size={13} aria-hidden="true" />
                <span>
                  {viaDefFileName
                    ? `${t("定义", "Def")}: ${viaDefFileName}`
                    : t("1. 选择定义文件 (VIA / info.json)", "1. Choose definition (VIA / info.json)")}
                </span>
                <input
                  type="file"
                  accept=".json,.txt,.kle,application/json,text/plain"
                  className="hidden"
                  data-testid="viaqmk-def-file-input"
                  onChange={(e) => {
                    const input = e.currentTarget;
                    const file = input.files?.[0];
                    if (!file) return;
                    setViaDefFileName(file.name);
                    setViaLayoutChoices({});
                    setQmkLayoutChoice("");
                    setViaName("");
                    void readTextFromFile(file)
                      .then((text) => setViaDefRaw(text))
                      .catch((err: unknown) => {
                        setParseError(
                          err instanceof Error ? err.message : String(err),
                        );
                      })
                      .finally(() => {
                        input.value = "";
                      });
                  }}
                />
              </label>

              <label className="qp-btn qp-btn-secondary qp-btn-sm cursor-pointer">
                <Upload size={13} aria-hidden="true" />
                <span>
                  {viaBackupFileName
                    ? `${t("备份", "Backup")}: ${viaBackupFileName}`
                    : t("2. 选择键位备份 (.layout.json / keymap.json)", "2. Choose backup (.layout.json / keymap.json)")}
                </span>
                <input
                  type="file"
                  accept=".json,.txt,application/json,text/plain"
                  className="hidden"
                  data-testid="viaqmk-backup-file-input"
                  onChange={(e) => {
                    const input = e.currentTarget;
                    const file = input.files?.[0];
                    if (!file) return;
                    setViaBackupFileName(file.name);
                    void readTextFromFile(file)
                      .then((text) => setViaBackupRaw(text))
                      .catch((err: unknown) => {
                        setParseError(
                          err instanceof Error ? err.message : String(err),
                        );
                      })
                      .finally(() => {
                        input.value = "";
                      });
                  }}
                />
              </label>

              <button
                type="button"
                className="qp-btn qp-btn-ghost qp-btn-sm"
                data-testid="toggle-viaqmk-paste-btn"
                onClick={() => setShowViaPaste((v) => !v)}
              >
                {showViaPaste ? (
                  <ChevronDown size={13} aria-hidden="true" />
                ) : (
                  <ChevronRight size={13} aria-hidden="true" />
                )}
                <span>{t("粘贴 JSON", "Paste JSON")}</span>
              </button>
            </div>

            {showViaPaste ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <textarea
                  aria-label={t("粘贴键盘定义 JSON", "Paste keyboard definition JSON")}
                  data-testid="viaqmk-def-textarea"
                  rows={3}
                  value={viaDefRaw}
                  onChange={(e) => {
                    setViaDefFileName(null);
                    setViaLayoutChoices({});
                    setQmkLayoutChoice("");
                    setViaName("");
                    setViaDefRaw(e.target.value);
                  }}
                  placeholder={t(
                    "粘贴 VIA 键盘定义 JSON 或 QMK info.json",
                    "Paste VIA definition JSON or QMK info.json",
                  )}
                  className="qp-textarea w-full min-h-[84px] resize-y font-mono text-xs"
                />
                <textarea
                  aria-label={t("粘贴键位备份 JSON", "Paste keymap backup JSON")}
                  data-testid="viaqmk-backup-textarea"
                  rows={3}
                  value={viaBackupRaw}
                  onChange={(e) => {
                    setViaBackupFileName(null);
                    setViaBackupRaw(e.target.value);
                  }}
                  placeholder={t(
                    "粘贴 VIA 键位备份 .layout.json 或 QMK keymap.json",
                    "Paste VIA .layout.json or QMK keymap.json",
                  )}
                  className="qp-textarea w-full min-h-[84px] resize-y font-mono text-xs"
                />
              </div>
            ) : null}

            {/* 渐进披露：仅当 VIA 定义含 layouts.labels 时显示物理配列选项 */}
            {viaDefInfo.kind === "via" && viaDefInfo.layoutOptions.length > 0 ? (
              <div
                className="qp-subpanel-inset flex flex-wrap items-center gap-3 p-2.5"
                data-testid="via-layout-options-panel"
              >
                <span className="qp-caption font-medium">
                  {t("物理配列选项：", "Physical layout options:")}
                </span>
                {viaDefInfo.layoutOptions.map((opt) => (
                  <label key={opt.index} className="flex items-center gap-1.5 text-xs">
                    <span className="qp-caption">{opt.name}</span>
                    <select
                      value={viaLayoutChoices[opt.index] ?? 0}
                      onChange={(e) =>
                        setViaLayoutChoices((prev) => ({
                          ...prev,
                          [opt.index]: Number.parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      className="qp-input h-7 text-xs"
                    >
                      {opt.choices.map((choice, idx) => (
                        <option key={idx} value={idx}>
                          {choice}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            ) : null}

            {/* 渐进披露：仅当 QMK info.json 含多个布局时允许指定 */}
            {viaDefInfo.kind === "qmk" && viaDefInfo.qmkLayouts.length > 1 ? (
              <div className="qp-subpanel-inset flex flex-wrap items-center gap-2 p-2.5">
                <span className="qp-caption font-medium">
                  {t("QMK 物理布局（默认按 keymap.layout 自动匹配）：", "QMK layout (auto-matched by keymap.layout):")}
                </span>
                <select
                  value={qmkLayoutChoice}
                  onChange={(e) => setQmkLayoutChoice(e.target.value)}
                  className="qp-input h-7 text-xs"
                >
                  <option value="">{t("自动匹配", "Auto")}</option>
                  {viaDefInfo.qmkLayouts.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {viaPairEvaluation.error ? (
              <div
                role="alert"
                className="qp-alert qp-alert-danger"
                data-testid="viaqmk-error"
              >
                {viaPairEvaluation.error}
              </div>
            ) : null}

            {viaPairEvaluation.missingHint ? (
              <div
                className="qp-subpanel-inset qp-caption p-3"
                data-testid="viaqmk-pair-hint"
              >
                {viaPairEvaluation.missingHint}
              </div>
            ) : null}

            {viaPairEvaluation.result && viaProjectedPreview ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-[180px] flex-1">
                    <QuietInput
                      aria-label={t("配列名称", "Layout name")}
                      placeholder={t("输入配列名称", "Layout name")}
                      value={viaName}
                      onChange={(e) => setViaName(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span data-testid="viaqmk-summary">
                      <strong>{viaPairEvaluation.result.layout.keys.length}</strong>{" "}
                      {t("键", "keys")} ·{" "}
                      <strong>{viaPairEvaluation.result.layerCount}</strong>{" "}
                      {t("层", "layers")}
                      {viaPairEvaluation.result.skippedEmptySlots > 0
                        ? t(
                            ` · 跳过 ${viaPairEvaluation.result.skippedEmptySlots} 空槽`,
                            ` · ${viaPairEvaluation.result.skippedEmptySlots} empty slots skipped`,
                          )
                        : ""}
                    </span>
                    <div
                      role="tablist"
                      aria-label={t("预览层切换", "Preview layer")}
                      className="qp-layer-seg"
                    >
                      {(viaPairEvaluation.result.layout.layers ?? []).map((layer) => (
                        <button
                          key={layer.index}
                          type="button"
                          role="tab"
                          aria-selected={viaPreviewLayer === layer.index}
                          className={`qp-layer-seg-btn ${
                            viaPreviewLayer === layer.index
                              ? "qp-layer-seg-btn-active"
                              : ""
                          }`}
                          onClick={() => setViaPreviewLayer(layer.index)}
                        >
                          {layer.index === 0
                            ? t("基础层", "Base")
                            : layer.name ?? `L${layer.index}`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div
                  className="qp-subpanel-inset overflow-x-auto p-3"
                  aria-label={t("VIA/QMK 配列预览", "VIA/QMK layout preview")}
                  data-testid="viaqmk-preview-grid"
                >
                  <div
                    className="relative mx-auto"
                    style={{
                      width: `${Math.min(
                        820,
                        Math.max(320, viaProjectedPreview.layout.width * 46),
                      )}px`,
                      aspectRatio: `${viaProjectedPreview.layout.width} / ${viaProjectedPreview.layout.height}`,
                    }}
                  >
                    {viaProjectedPreview.layout.keys.map((k, idx) => {
                      const keyId = k.id ?? String(idx);
                      const isTrigger = keyId in viaProjectedPreview.triggerKeyStates;
                      const isTransparent = viaProjectedPreview.transparentKeyIds.has(keyId);
                      const isBlocked = viaProjectedPreview.blockedKeyIds.has(keyId);
                      const leftPct = (k.x / viaProjectedPreview.layout.width) * 100;
                      const topPct = (k.y / viaProjectedPreview.layout.height) * 100;
                      const widthPct = (k.w / viaProjectedPreview.layout.width) * 100;
                      const heightPct = (k.h / viaProjectedPreview.layout.height) * 100;
                      const subtext = formatPreviewKeySubtext(k, t("装饰", "decal"), "");

                      return (
                        <div
                          key={keyId}
                          style={{
                            position: "absolute",
                            left: `${leftPct}%`,
                            top: `${topPct}%`,
                            width: `${widthPct}%`,
                            height: `${heightPct}%`,
                            padding: "2px",
                          }}
                        >
                          <span
                            className={`flex h-full w-full flex-col items-center justify-center overflow-hidden rounded text-[10px] ${
                              isTrigger
                                ? "qp-keycap-layer-switch"
                                : isBlocked
                                  ? "qp-keycap-layer-blocked"
                                  : isTransparent
                                    ? "qp-keycap-layer-transparent"
                                    : ""
                            }`}
                            style={{
                              border: `1px ${k.d || isBlocked ? "dashed" : "solid"} ${
                                isTrigger
                                  ? "var(--qp-accent-default)"
                                  : "var(--qp-border-default)"
                              }`,
                              backgroundColor: isTrigger
                                ? undefined
                                : k.d || isBlocked
                                  ? "transparent"
                                  : "var(--qp-bg-control)",
                              color: isTrigger ? undefined : "var(--qp-text-primary)",
                            }}
                          >
                            <span className="max-w-full truncate font-semibold">
                              {isBlocked ? "" : k.label || "?"}
                            </span>
                            {subtext && subtext !== k.label && !isBlocked ? (
                              <span
                                className="max-w-full truncate text-[8px]"
                                style={{ color: "var(--qp-text-tertiary)" }}
                              >
                                {subtext}
                              </span>
                            ) : null}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        ) : (
          /* === 原有 KLE 导入 & 已有配列编辑模式 === */
          <>
            {/* 编辑模式：默认折叠的「导入 VIA / QMK 键位备份」与「替换 KLE 配列代码」入口 */}
            {isEditing ? (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="qp-btn qp-btn-secondary qp-btn-sm"
                      data-testid="toggle-edit-kle-source-btn"
                      onClick={() => {
                        setEditKleSourceOpen((v) => !v);
                        setReimportOpen(false);
                        setParseError(null);
                      }}
                    >
                      <Code2 size={13} aria-hidden="true" />
                      <span>
                        {t("替换 KLE 配列代码", "Replace KLE source")}
                      </span>
                      {editKleSourceOpen ? (
                        <ChevronDown size={13} aria-hidden="true" />
                      ) : (
                        <ChevronRight size={13} aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      className="qp-btn qp-btn-secondary qp-btn-sm"
                      data-testid="toggle-reimport-backup-btn"
                      onClick={() => {
                        setReimportOpen((v) => !v);
                        setEditKleSourceOpen(false);
                        setReimportError(null);
                      }}
                    >
                      <Layers size={13} aria-hidden="true" />
                      <span>
                        {t("导入 VIA / QMK 键位备份", "Import VIA / QMK keymap backup")}
                      </span>
                      {reimportOpen ? (
                        <ChevronDown size={13} aria-hidden="true" />
                      ) : (
                        <ChevronRight size={13} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {preservedLayers && preservedLayers.length > 0 ? (
                    <span className="qp-caption">
                      {t(
                        `当前已含 ${preservedLayers.length} 层键位数据`,
                        `Currently ${preservedLayers.length} layers`,
                      )}
                    </span>
                  ) : null}
                </div>

                {editKleSourceOpen ? (
                  <div
                    className="qp-subpanel-inset flex flex-col gap-2 p-3"
                    data-testid="edit-kle-source-panel"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="qp-btn qp-btn-secondary qp-btn-sm cursor-pointer">
                        <Upload size={13} aria-hidden="true" />
                        <span>
                          {t("选择新 KLE JSON 文件", "Choose new KLE JSON file")}
                        </span>
                        <input
                          type="file"
                          accept=".json,.txt,.kle,application/json,text/plain"
                          className="hidden"
                          data-testid="edit-kle-source-file-input"
                          onChange={(e) => {
                            const input = e.currentTarget;
                            const file = input.files?.[0];
                            if (!file) return;
                            void readTextFromFile(file)
                              .then((text) => handleReplaceKleSource(text))
                              .catch((err: unknown) => {
                                setParseError(
                                  err instanceof Error ? err.message : String(err),
                                );
                              })
                              .finally(() => {
                                input.value = "";
                              });
                          }}
                        />
                      </label>
                      <span className="qp-caption">
                        {t(
                          "保留原配列 ID 与名称，解析后实时刷新下方预览，点击「保存修改」生效。",
                          "Keeps layout ID and name. Preview refreshes live; click Save changes to apply.",
                        )}
                      </span>
                    </div>
                    <textarea
                      aria-label={t("替换 KLE 配列代码", "Replace KLE source")}
                      data-testid="edit-kle-source-textarea"
                      rows={3}
                      value={rawJson}
                      onChange={(e) => handleReplaceKleSource(e.target.value)}
                      placeholder={t(
                        '粘贴新的 KLE JSON 或 Raw Data，例如：[["Num","/","*","-"],["7","8","9","+"]]',
                        'Paste new KLE JSON or Raw Data, e.g.: [["Num","/","*","-"],["7","8","9","+"]]',
                      )}
                      className="qp-textarea w-full max-w-full min-h-[84px] max-h-[40vh] resize-y font-mono text-xs"
                    />
                  </div>
                ) : null}

                {reimportAppliedNotice ? (
                  <div
                    className="qp-alert qp-alert-ready text-xs"
                    data-testid="reimport-applied-notice"
                  >
                    {reimportAppliedNotice}
                  </div>
                ) : null}

                {reimportOpen ? (
                  <div
                    className="qp-subpanel-inset flex flex-col gap-2.5 p-3"
                    data-testid="reimport-backup-panel"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="qp-btn qp-btn-secondary qp-btn-sm cursor-pointer">
                        <Upload size={13} aria-hidden="true" />
                        <span>
                          {reimportFileName
                            ? reimportFileName
                            : t(
                                "选择 VIA .layout.json 或 QMK keymap.json",
                                "Choose VIA .layout.json or QMK keymap.json",
                              )}
                        </span>
                        <input
                          type="file"
                          accept=".json,.txt,application/json,text/plain"
                          className="hidden"
                          data-testid="reimport-backup-file-input"
                          onChange={(e) => {
                            const input = e.currentTarget;
                            const file = input.files?.[0];
                            if (!file) return;
                            setReimportFileName(file.name);
                            void readTextFromFile(file)
                              .then((text) => {
                                setReimportRaw(text);
                                evaluateReimportBackup(text, false);
                              })
                              .catch((err: unknown) => {
                                setReimportError(
                                  err instanceof Error ? err.message : String(err),
                                );
                              })
                              .finally(() => {
                                input.value = "";
                              });
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        className="qp-btn qp-btn-ghost qp-btn-sm"
                        onClick={() => setShowReimportPaste((v) => !v)}
                      >
                        {showReimportPaste ? (
                          <ChevronDown size={13} aria-hidden="true" />
                        ) : (
                          <ChevronRight size={13} aria-hidden="true" />
                        )}
                        <span>{t("粘贴 JSON", "Paste JSON")}</span>
                      </button>
                    </div>

                    {showReimportPaste ? (
                      <textarea
                        aria-label={t("粘贴备份 JSON", "Paste backup JSON")}
                        data-testid="reimport-backup-textarea"
                        rows={3}
                        value={reimportRaw}
                        onChange={(e) => {
                          setReimportFileName(null);
                          setReimportRaw(e.target.value);
                          evaluateReimportBackup(e.target.value, false);
                        }}
                        placeholder={t(
                          "粘贴 VIA 键位备份 .layout.json 或 QMK keymap.json",
                          "Paste VIA .layout.json or QMK keymap.json",
                        )}
                        className="qp-textarea w-full min-h-[76px] resize-y font-mono text-xs"
                      />
                    ) : null}

                    {reimportError ? (
                      <div
                        role="alert"
                        className="qp-alert qp-alert-danger text-xs"
                        data-testid="reimport-error"
                      >
                        {reimportError}
                      </div>
                    ) : null}

                    {reimportResult?.status === "applied" ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span data-testid="reimport-summary">
                          {t(
                            `校验通过：共 ${reimportResult.layerCount} 层${
                              reimportResult.skippedEmptySlots > 0
                                ? `（跳过 ${reimportResult.skippedEmptySlots} 个空槽）`
                                : ""
                            }，将刷新第 0 层键位并保留原有手动映射。`,
                            `Verified: ${reimportResult.layerCount} layers${
                              reimportResult.skippedEmptySlots > 0
                                ? ` (${reimportResult.skippedEmptySlots} empty slots skipped)`
                                : ""
                            }. Layer 0 and layers will refresh; manual mappings preserved.`,
                          )}
                        </span>
                        <QuietButton
                          size="sm"
                          variant="primary"
                          data-testid="reimport-apply-btn"
                          onClick={() => commitReimportResult(reimportResult)}
                        >
                          {t("应用到当前配列", "Apply to layout")}
                        </QuietButton>
                      </div>
                    ) : null}

                    {reimportResult?.status === "needs-confirmation" ? (
                      <div
                        className="flex flex-col gap-2"
                        data-testid="reimport-alignment-preview"
                      >
                        <div className="qp-alert qp-alert-warning text-xs">
                          {t(
                            `当前配列不含硬件矩阵坐标，已剔除 ${reimportResult.skippedEmptySlots} 个空槽并按顺序生成对齐预览（共 ${reimportResult.layerCount} 层）。请核对下方高亮键帽的第 0 层键值，确认无误后再导入：`,
                            `This layout has no matrix coordinates. Skipped ${reimportResult.skippedEmptySlots} empty slots (${reimportResult.layerCount} layers). Verify the highlighted Layer 0 labels below before confirming:`,
                          )}
                        </div>
                        <div className="flex justify-end">
                          <QuietButton
                            size="sm"
                            variant="primary"
                            data-testid="reimport-confirm-align-btn"
                            onClick={() => {
                              const confirmed = evaluateReimportBackup(reimportRaw, true);
                              if (confirmed?.status === "applied") {
                                commitReimportResult(confirmed);
                              }
                            }}
                          >
                            {t("确认对齐并导入", "Confirm alignment & import")}
                          </QuietButton>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              {!isEditing ? (
                <label className="qp-btn qp-btn-secondary qp-btn-sm cursor-pointer">
                  <Upload size={13} aria-hidden="true" />
                  <span>{t("选择 KLE JSON 文件", "Choose KLE JSON file")}</span>
                  <input
                    type="file"
                    accept=".json,.txt,.kle,application/json,text/plain"
                    className="hidden"
                    onChange={(e) => {
                      void handleFileChange(e);
                    }}
                  />
                </label>
              ) : null}
              <div className="min-w-[200px] flex-1">
                <QuietInput
                  aria-label={t("配列名称", "Layout name")}
                  placeholder={t(
                    "输入配列名称（保存至 layouts 子目录）",
                    "Layout name (saved to layouts folder)",
                  )}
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
                    {t("共解析 ", "Parsed ")}
                    <strong>{draft.keys.length}</strong>
                    {t(" 键 · 未识别 ", " keys · unmatched ")}
                    <strong
                      style={{
                        color:
                          unmatchedCount > 0
                            ? "var(--qp-status-warning)"
                            : "var(--qp-status-ready)",
                      }}
                    >
                      {unmatchedCount}
                    </strong>
                    {t(" · 重复 code ", " · duplicate codes ")}
                    <strong
                      style={{
                        color:
                          duplicateCount > 0
                            ? "var(--qp-status-danger)"
                            : "var(--qp-status-ready)",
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
                      const previewOverrideLabel = k.id
                        ? alignmentPreviewMap.get(k.id)
                        : undefined;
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
                      let bgColor = "var(--qp-bg-control)";
                      if (previewOverrideLabel !== undefined) {
                        borderColor = "var(--qp-status-warning)";
                        bgColor = "var(--qp-status-warning-bg)";
                      } else if (item.matchStatus === "unmatched") {
                        borderColor = "var(--qp-status-warning)";
                        bgColor = "var(--qp-status-warning-bg)";
                      } else if (item.matchStatus === "duplicate") {
                        borderColor = "var(--qp-status-danger)";
                        bgColor = "var(--qp-status-danger-bg)";
                      } else if (item.matchStatus === "decal") {
                        bgColor = "transparent";
                      }
                      if (isSel) {
                        borderColor = "var(--qp-accent-default)";
                      }

                      const subtext =
                        previewOverrideLabel !== undefined
                          ? t("预览", "preview")
                          : formatPreviewKeySubtext(
                              k,
                              t("装饰", "decal"),
                              t("未识别", "unmatched"),
                            );

                      return (
                        <button
                          key={item.index}
                          type="button"
                          onClick={() => {
                            setSelectedIndex(item.index);
                            setRecordingPhysical(false);
                          }}
                          title={`${previewOverrideLabel ?? k.label} → ${k.code || t("未识别", "unmatched")}`}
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
                              {previewOverrideLabel ?? (k.label || "?")}
                            </span>
                            {subtext ? (
                              <span
                                className="max-w-full truncate text-[9px]"
                                style={{ color: "var(--qp-text-tertiary)" }}
                              >
                                {subtext}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedKey ? (
                  <div className="qp-subpanel-inset flex flex-wrap items-end gap-2.5 p-3">
                    <div className="min-w-[140px] flex-1">
                      <label className="qp-label mb-1 block">
                        {t("键帽显示名", "Keycap label")}
                      </label>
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
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {showApplyCheckbox && !isEditing ? (
            <div className="flex items-center gap-2">
              <QuietSwitch
                checked={applyToCurrent}
                label={t(
                  "保存后立即切换当前软件使用此配列",
                  "Apply layout to current app after saving",
                )}
                onChange={setApplyToCurrent}
              />
              <span className="text-xs">
                {t(
                  "保存后立即切换当前软件使用此配列",
                  "Apply layout to current app after saving",
                )}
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
              data-testid="layout-import-save-btn"
              disabled={
                busy ||
                (!isEditing && importMode === "via-qmk"
                  ? !canSaveViaQmk
                  : !draft || hasBlockingIssues)
              }
              onClick={handleSave}
            >
              {!isEditing && importMode === "via-qmk"
                ? t("保存多层配列", "Save multi-layer layout")
                : hasBlockingIssues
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
