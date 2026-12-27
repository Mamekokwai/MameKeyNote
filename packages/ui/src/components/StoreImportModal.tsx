import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, Layers, X } from "lucide-react";
import {
  formatShortcut,
  hasCaseInsensitiveDuplicate,
  mergeStoreKeymap,
  resolveBindingFullAction,
  resolveUniqueFileName,
  sanitizeAppFileName,
  validateNewAppName,
  type Keymap,
  type StoreKeymapMeta,
} from "@mamekeynote/core";
import {
  QuietBadge,
  QuietButton,
  QuietInput,
  QuietSelect,
  QuietSwitch,
} from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";

export interface StoreImportSourceMeta {
  readonly storeId: string;
  readonly appId: string;
  readonly appVersion: string;
  readonly revision: number;
  readonly updatedAt: string;
}

export interface StoreImportConfirmPayload {
  readonly fileName: string;
  readonly keymap: Keymap;
  readonly mode: "create" | "merge";
  readonly addedCount: number;
  readonly overwrittenCount: number;
  readonly keptLocalCount: number;
  readonly storeMeta?: StoreImportSourceMeta;
}

export interface StoreImportModalProps {
  readonly open: boolean;
  readonly incomingKeymap: Keymap;
  readonly meta: StoreKeymapMeta;
  readonly existingApps: readonly string[];
  readonly loadExistingApp: (fileName: string) => Promise<Keymap>;
  readonly onConfirmImport: (
    payload: StoreImportConfirmPayload,
  ) => Promise<string | null>;
  readonly onClose: () => void;
}

function findMatchingExistingApp(
  rawAppName: string,
  existingApps: readonly string[],
): string | null {
  const sanitized = sanitizeAppFileName(rawAppName);
  if (!sanitized) return null;
  const target = sanitized.toLocaleLowerCase();
  return (
    existingApps.find((item) => item.toLocaleLowerCase() === target) ?? null
  );
}

export function StoreImportModal({
  open,
  incomingKeymap,
  meta,
  existingApps,
  loadExistingApp,
  onConfirmImport,
  onClose,
}: StoreImportModalProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  const matchedExisting = useMemo(
    () => findMatchingExistingApp(incomingKeymap.app, existingApps),
    [existingApps, incomingKeymap.app],
  );

  const [mode, setMode] = useState<"create" | "merge">(() =>
    matchedExisting ? "merge" : "create",
  );
  const [targetMergeApp, setTargetMergeApp] = useState<string>(
    () => matchedExisting ?? existingApps[0] ?? "",
  );
  const [newAppName, setNewAppName] = useState<string>(() =>
    matchedExisting
      ? resolveUniqueFileName(incomingKeymap.app, existingApps)
      : incomingKeymap.app,
  );
  /** 默认严格不覆盖本地绑定 */
  const [overwriteConflicts, setOverwriteConflicts] = useState(false);

  const [localKeymap, setLocalKeymap] = useState<Keymap | null>(null);
  const [loadingLocal, setLoadingLocal] = useState(false);
  const [localLoadError, setLocalLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode(matchedExisting ? "merge" : "create");
    setTargetMergeApp(matchedExisting ?? existingApps[0] ?? "");
    setNewAppName(
      matchedExisting
        ? resolveUniqueFileName(incomingKeymap.app, existingApps)
        : incomingKeymap.app,
    );
    setOverwriteConflicts(false);
    setSubmitError(null);
  }, [open, matchedExisting, existingApps, incomingKeymap.app, meta.id]);

  useEffect(() => {
    if (!open || mode !== "merge" || !targetMergeApp) {
      setLocalKeymap(null);
      setLocalLoadError(null);
      setLoadingLocal(false);
      return;
    }

    let cancelled = false;
    setLoadingLocal(true);
    setLocalLoadError(null);

    void loadExistingApp(targetMergeApp)
      .then((loaded) => {
        if (!cancelled) {
          setLocalKeymap(loaded);
          setLoadingLocal(false);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          const detail = error instanceof Error ? error.message : String(error);
          setLocalKeymap(null);
          setLocalLoadError(detail);
          setLoadingLocal(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, mode, targetMergeApp, loadExistingApp]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onClose]);

  const mergePreview = useMemo(() => {
    if (mode !== "merge" || !localKeymap) return null;
    return mergeStoreKeymap(localKeymap, incomingKeymap, {
      overwriteConflicts,
    });
  }, [mode, localKeymap, incomingKeymap, overwriteConflicts]);

  const createValidation = useMemo(() => {
    if (mode !== "create") return null;
    return validateNewAppName(newAppName, existingApps);
  }, [mode, newAppName, existingApps]);

  if (!open) return null;

  const canMerge = existingApps.length > 0;
  const mergeAppOptions = existingApps.map((file) => ({
    value: file,
    label: file,
  }));

  const isSubmitDisabled =
    submitting ||
    (mode === "create"
      ? !createValidation?.ok
      : !targetMergeApp || loadingLocal || Boolean(localLoadError) || !mergePreview);

  const handleConfirm = async () => {
    setSubmitError(null);
    setSubmitting(true);
    try {
      if (mode === "create") {
        const validation = validateNewAppName(newAppName, existingApps);
        if (!validation.ok) {
          setSubmitError(validation.error);
          return;
        }
        const cleanKeymap: Keymap = {
          version: 1,
          app: validation.appName,
          layout: incomingKeymap.layout,
          ...(incomingKeymap.defaultLocale
            ? { defaultLocale: incomingKeymap.defaultLocale }
            : {}),
          ...(incomingKeymap.customModifiers &&
          incomingKeymap.customModifiers.length > 0
            ? { customModifiers: [...incomingKeymap.customModifiers] }
            : {}),
          ...(incomingKeymap.categoryColors &&
          Object.keys(incomingKeymap.categoryColors).length > 0
            ? { categoryColors: { ...incomingKeymap.categoryColors } }
            : {}),
          ...(incomingKeymap.categoryLabels &&
          Object.keys(incomingKeymap.categoryLabels).length > 0
            ? {
                categoryLabels: Object.fromEntries(
                  Object.entries(incomingKeymap.categoryLabels).map(([k, v]) => [
                    k,
                    { ...v },
                  ]),
                ),
              }
            : {}),
          bindings: incomingKeymap.bindings.map((b) => ({
            ...b,
            mods: [...b.mods],
            ...(b.i18n
              ? {
                  i18n: {
                    ...(b.i18n.zh ? { zh: { ...b.i18n.zh } } : {}),
                    ...(b.i18n.en ? { en: { ...b.i18n.en } } : {}),
                  },
                }
              : {}),
          })),
        };
        const err = await onConfirmImport({
          fileName: validation.fileName,
          keymap: cleanKeymap,
          mode: "create",
          addedCount: cleanKeymap.bindings.length,
          overwrittenCount: 0,
          keptLocalCount: 0,
          storeMeta: { storeId: meta.id, appId: meta.appId, appVersion: meta.appVersion, revision: meta.revision, updatedAt: meta.updatedAt },
        });
        if (err) {
          setSubmitError(err);
        } else {
          onClose();
        }
      } else {
        if (!mergePreview || !targetMergeApp) return;
        const err = await onConfirmImport({
          fileName: targetMergeApp,
          keymap: mergePreview.merged,
          mode: "merge",
          addedCount: mergePreview.addedCount,
          overwrittenCount: mergePreview.overwrittenCount,
          keptLocalCount:
            mergePreview.conflicts.length - mergePreview.overwrittenCount,
          storeMeta: { storeId: meta.id, appId: meta.appId, appVersion: meta.appVersion, revision: meta.revision, updatedAt: meta.updatedAt },
        });
        if (err) {
          setSubmitError(err);
        } else {
          onClose();
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "var(--qp-backdrop)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="store-import-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="qp-panel flex max-h-[85vh] w-full max-w-2xl flex-col gap-4 overflow-hidden p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="store-import-modal-title"
              className="qp-section-title m-0 flex items-center gap-2"
            >
              <Download size={16} aria-hidden="true" />
              <span>
                {t(`导入「${meta.name}」到本地`, `Import "${meta.nameEn}"`)}
              </span>
            </h2>
            <p className="qp-caption mt-1 mb-0">
              {t(
                `共 ${incomingKeymap.bindings.length} 条快捷键 · 导入后自动剥离商店元数据，保持本地 JSON 纯净`,
                `${incomingKeymap.bindings.length} shortcuts · Store metadata is stripped automatically on import`,
              )}
            </p>
          </div>
          <QuietButton
            size="sm"
            variant="ghost"
            aria-label={t("关闭导入窗口", "Close import dialog")}
            disabled={submitting}
            onClick={onClose}
            icon={<X size={15} aria-hidden="true" />}
          />
        </div>

        {/* Mode Switch */}
        <div className="flex flex-wrap items-center gap-2">
          <QuietButton
            size="sm"
            variant={mode === "create" ? "primary" : "secondary"}
            disabled={submitting}
            onClick={() => setMode("create")}
          >
            {t("另存为新软件档案", "Save as new app")}
          </QuietButton>
          {canMerge ? (
            <QuietButton
              size="sm"
              variant={mode === "merge" ? "primary" : "secondary"}
              disabled={submitting}
              onClick={() => setMode("merge")}
            >
              {matchedExisting
                ? t(
                    `智能合并到已有「${matchedExisting}」`,
                    `Smart merge into "${matchedExisting}"`,
                  )
                : t("合并到已有本地软件", "Merge into existing app")}
            </QuietButton>
          ) : null}
        </div>

        {mode === "create" ? (
          <div className="flex flex-col gap-2">
            <label htmlFor="store-import-new-name" className="qp-caption">
              {t("本地软件名称", "Local app name")}
            </label>
            <QuietInput
              id="store-import-new-name"
              value={newAppName}
              onChange={(e) => setNewAppName(e.target.value)}
              disabled={submitting}
              placeholder={t("输入本地保存的软件名称", "Enter local app name")}
            />
            {createValidation && !createValidation.ok ? (
              <div role="alert" className="qp-alert qp-alert-danger">
                <span>{createValidation.error}</span>
              </div>
            ) : (
              <p className="qp-caption m-0">
                {hasCaseInsensitiveDuplicate(incomingKeymap.app, existingApps)
                  ? t(
                      "已自动避让同名本地软件；如需保留原文件并补全缺失快捷键，可切换到「智能合并」。",
                      "Auto-renamed to avoid collision; switch to Smart Merge to supplement the existing app.",
                    )
                  : t(
                      `将创建新档案「${createValidation?.ok ? createValidation.fileName : newAppName}.json」。`,
                      `Will create "${createValidation?.ok ? createValidation.fileName : newAppName}.json".`,
                    )}
              </p>
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="qp-caption">
                  {t("目标本地软件：", "Target local app:")}
                </span>
                <QuietSelect
                  ariaLabel={t("选择目标本地软件", "Select target local app")}
                  value={targetMergeApp}
                  options={mergeAppOptions}
                  onChange={setTargetMergeApp}
                  disabled={submitting}
                />
              </div>
              {mergePreview ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <QuietBadge tone="ready">
                    {t(
                      `新增 ${mergePreview.addedCount} 条`,
                      `+${mergePreview.addedCount} added`,
                    )}
                  </QuietBadge>
                  <QuietBadge
                    tone={mergePreview.conflicts.length > 0 ? "warning" : "neutral"}
                  >
                    {t(
                      `冲突 ${mergePreview.conflicts.length} 条`,
                      `${mergePreview.conflicts.length} conflicts`,
                    )}
                  </QuietBadge>
                </div>
              ) : null}
            </div>

            {loadingLocal ? (
              <div className="qp-panel qp-caption p-4">
                {t("正在读取本地文件并比对差异...", "Loading local file and comparing bindings...")}
              </div>
            ) : localLoadError ? (
              <div role="alert" className="qp-alert qp-alert-danger">
                <span>
                  {t(
                    `读取本地软件失败：${localLoadError}`,
                    `Failed to load local app: ${localLoadError}`,
                  )}
                </span>
              </div>
            ) : mergePreview ? (
              <>
                {mergePreview.conflicts.length === 0 ? (
                  <div className="qp-panel flex items-center gap-2 p-3">
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span className="qp-body">
                      {t(
                        `无按键冲突：将补充 ${mergePreview.addedCount} 条缺失快捷键，已有 ${mergePreview.skippedCount} 条完全一致的绑定保持不变。`,
                        `No conflicts: ${mergePreview.addedCount} missing shortcuts will be added; ${mergePreview.skippedCount} identical bindings remain unchanged.`,
                      )}
                    </span>
                  </div>
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
                    <div
                      role="status"
                      className="qp-alert qp-alert-warning flex-wrap"
                    >
                      <AlertTriangle size={15} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        {overwriteConflicts
                          ? t(
                              `注意：你已开启覆盖选项，以下 ${mergePreview.conflicts.length} 条本地绑定将被商店条目替换。`,
                              `Caution: Overwrite enabled. The ${mergePreview.conflicts.length} local bindings below will be replaced.`,
                            )
                          : t(
                              `发现 ${mergePreview.conflicts.length} 条按键冲突：默认保留你的本地绑定，不执行覆盖，仅补充 ${mergePreview.addedCount} 条缺失快捷键。`,
                              `${mergePreview.conflicts.length} conflicts found: your local bindings are preserved by default; only ${mergePreview.addedCount} missing shortcuts will be added.`,
                            )}
                      </span>
                    </div>

                    <div
                      className="qp-store-conflict-list"
                      data-testid="store-import-conflict-list"
                    >
                      {mergePreview.conflicts.map((conflict) => (
                        <div
                          key={conflict.id}
                          className="qp-store-conflict-row"
                        >
                          <div className="flex items-center gap-2">
                            <Layers size={13} aria-hidden="true" />
                            <span className="qp-mono qp-caption font-semibold">
                              {formatShortcut(
                                conflict.local.mods,
                                conflict.local.code,
                              )}
                            </span>
                            <QuietBadge
                              tone={overwriteConflicts ? "danger" : "ready"}
                            >
                              {overwriteConflicts
                                ? t("将被覆盖", "Will overwrite")
                                : t("保留本地", "Keep local")}
                            </QuietBadge>
                          </div>
                          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                            <div className="qp-caption">
                              <span className="font-medium">
                                {t("本地：", "Local: ")}
                              </span>
                              <span>
                                {resolveBindingFullAction(conflict.local, locale)}
                              </span>
                            </div>
                            <div className="qp-caption">
                              <span className="font-medium">
                                {t("商店：", "Store: ")}
                              </span>
                              <span>
                                {resolveBindingFullAction(conflict.incoming, locale)}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <label className="flex items-center justify-between gap-3 rounded-lg border border-[var(--qp-border-subtle)] px-3 py-2">
                      <span className="qp-caption">
                        {t(
                          "用商店快捷键覆盖上面重复的本地快捷键（默认关闭，保留你的本地修改）",
                          "Overwrite conflicting local bindings with store entries (off by default)",
                        )}
                      </span>
                      <QuietSwitch
                        checked={overwriteConflicts}
                        disabled={submitting}
                        label={t("覆盖冲突的本地绑定", "Overwrite conflicting local bindings")}
                        onChange={setOverwriteConflicts}
                      />
                    </label>
                  </div>
                )}
              </>
            ) : null}
          </div>
        )}

        {submitError ? (
          <div role="alert" className="qp-alert qp-alert-danger">
            <span>{submitError}</span>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 border-t border-[var(--qp-border-subtle)] pt-3">
          <QuietButton
            size="sm"
            variant="ghost"
            disabled={submitting}
            onClick={onClose}
          >
            {t("取消", "Cancel")}
          </QuietButton>
          <QuietButton
            size="sm"
            variant="primary"
            disabled={isSubmitDisabled}
            onClick={() => void handleConfirm()}
            icon={<Download size={14} aria-hidden="true" />}
          >
            {submitting
              ? t("正在导入...", "Importing...")
              : mode === "create"
                ? t("确认导入新档案", "Confirm Import")
                : overwriteConflicts
                  ? t("确认合并并覆盖冲突", "Merge & Overwrite Conflicts")
                  : t("确认合并（保留本地冲突项）", "Confirm Merge (Keep Local)")}
          </QuietButton>
        </div>
      </div>
    </div>
  );
}
