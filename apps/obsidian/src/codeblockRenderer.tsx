import { useCallback, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Plus } from "lucide-react";
import { MarkdownRenderChild, normalizePath, Platform, TFile, type App } from "obsidian";
import {
  allocateCategorySlots,
  collectCustomModifiers,
  CUSTOM_MODIFIER_PRESETS,
  formatModifierLabel,
  isValidCustomModifierCode,
  MODIFIER_ORDER,
  normalizeModifiers,
  parseCodeBlockContent,
  parseKeymapJson,
  type Binding,
  type KeyboardLayout,
  type KeyDef,
  type Keymap,
  type Modifier,
  type ParsedCodeBlock,
} from "@mamekeynote/core";
import {
  getResolvedLocale,
  KeyBindingPopover,
  pickText,
  StackedKeymapView,
  type StackedKeyClickContext,
} from "@mamekeynote/ui";
import {
  DEVICE_SETTINGS_CHANGED_EVENT,
  getObsidianDeviceSettings,
  updateObsidianDeviceSettings,
} from "./deviceSettingsStore.js";
import { DeviceSettingsModal } from "./settingsTab.js";
import {
  ensureDataDirExists,
  loadVaultCustomLayouts,
} from "./vaultManager.js";
import {
  mutateVaultBinding,
  mutateVaultCategoryColor,
  mutateVaultCategoryLabel,
} from "./vaultStore.js";

async function savePngFallbackToVault(
  app: App,
  pngBytes: Uint8Array,
  suggestedFileName: string,
): Promise<string> {
  const { dataDir } = getObsidianDeviceSettings(app);
  const exportsDir = await ensureDataDirExists(app, `${dataDir}/exports`);
  const baseName = suggestedFileName.replace(/\.png$/i, "");
  let targetPath = normalizePath(`${exportsDir}/${baseName}.png`);
  let idx = 2;
  while (app.vault.getAbstractFileByPath(targetPath)) {
    targetPath = normalizePath(`${exportsDir}/${baseName} (${idx}).png`);
    idx += 1;
  }
  const buffer = pngBytes.buffer.slice(
    pngBytes.byteOffset,
    pngBytes.byteOffset + pngBytes.byteLength,
  ) as ArrayBuffer;
  await app.vault.createBinary(targetPath, buffer);
  return targetPath;
}

interface ReferenceBlockViewProps {
  readonly app: App;
  readonly filePath: string;
  readonly filterLayer?: ParsedCodeBlock["layer"];
}

interface ActiveEditState {
  readonly anchorEl: HTMLButtonElement;
  readonly layer: readonly Modifier[];
  readonly keyDef: KeyDef;
  readonly baseBinding: Binding | undefined;
}

const STANDARD_MODIFIER_KEY_CODES = new Set([
  "ControlLeft",
  "ControlRight",
  "ShiftLeft",
  "ShiftRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
]);

export function ReferenceBlockView({
  app,
  filePath,
  filterLayer,
}: ReferenceBlockViewProps) {
  const [keymap, setKeymap] = useState<Keymap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [extraLayers, setExtraLayers] = useState<Modifier[][]>([]);
  const [addingCombo, setAddingCombo] = useState(false);
  const [comboDraft, setComboDraft] = useState<Modifier[]>([]);
  const [recordingCustomMod, setRecordingCustomMod] = useState(false);
  const [activeEdit, setActiveEdit] = useState<ActiveEditState | null>(null);
  const [customLayouts, setCustomLayouts] = useState<
    Record<string, KeyboardLayout>
  >({});
  const [corruptedLayoutErrors, setCorruptedLayoutErrors] = useState<
    Record<string, string>
  >({});
  const [deviceSettings, setDeviceSettings] = useState(() =>
    getObsidianDeviceSettings(app),
  );

  useEffect(() => {
    const onSettingsChanged = () => {
      setDeviceSettings(getObsidianDeviceSettings(app));
    };
    window.addEventListener(DEVICE_SETTINGS_CHANGED_EVENT, onSettingsChanged);
    return () => {
      window.removeEventListener(
        DEVICE_SETTINGS_CHANGED_EVENT,
        onSettingsChanged,
      );
    };
  }, [app]);

  const loadFile = useCallback(async () => {
    const { dataDir } = getObsidianDeviceSettings(app);
    try {
      const loadedLayouts = await loadVaultCustomLayouts(app, dataDir);
      setCustomLayouts(loadedLayouts.layouts);
      setCorruptedLayoutErrors(loadedLayouts.errors);
    } catch {
      // ignore layout scan failure
    }
    const abstractFile = app.vault.getAbstractFileByPath(filePath);
    if (!(abstractFile instanceof TFile)) {
      setKeymap(null);
      setError(
        `找不到引用的快捷键文件：${filePath}（请确认路径相对于仓库根目录且文件存在）`,
      );
      setLoading(false);
      return;
    }

    try {
      const raw = await app.vault.read(abstractFile);
      const parsed = parseKeymapJson(raw);
      setKeymap(parsed);
      setError(null);
      setLoading(false);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setKeymap(null);
      setError(`读取或解析「${filePath}」失败：${detail}`);
      setLoading(false);
    }
  }, [app, filePath]);

  useEffect(() => {
    void loadFile();

    const modifyRef = app.vault.on("modify", (modified) => {
      if (modified instanceof TFile && modified.path === filePath) {
        // 仅刷新后台 keymap 状态，不关闭/清空正在输入中的编辑弹窗
        void loadFile();
      }
    });

    const deleteRef = app.vault.on("delete", (deleted) => {
      if (deleted.path === filePath) {
        setActiveEdit(null);
        void loadFile();
      }
    });

    const renameRef = app.vault.on("rename", (renamed, oldPath) => {
      if (oldPath === filePath || renamed.path === filePath) {
        if (oldPath === filePath && renamed.path !== filePath) {
          setActiveEdit(null);
        }
        void loadFile();
      }
    });

    return () => {
      app.vault.offref(modifyRef);
      app.vault.offref(deleteRef);
      app.vault.offref(renameRef);
    };
  }, [app, filePath, loadFile]);

  const handleKeyClick = useCallback((ctx: StackedKeyClickContext) => {
    setActiveEdit({
      anchorEl: ctx.anchorEl,
      layer: [...ctx.layer],
      keyDef: ctx.keyDef,
      baseBinding: ctx.binding ? structuredClone(ctx.binding) : undefined,
    });
  }, []);

  const handleToggleComboMod = useCallback((mod: Modifier) => {
    setComboDraft((prev) =>
      prev.includes(mod)
        ? prev.filter((item) => item !== mod)
        : normalizeModifiers([...prev, mod]),
    );
  }, []);

  // 点击进入录制态后，在 window 捕获阶段截获实体按键，彻底避免 Obsidian / CodeMirror 抢走焦点或截胡事件
  useEffect(() => {
    if (!addingCombo || !recordingCustomMod) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (e.code === "Escape") {
        setRecordingCustomMod(false);
        return;
      }
      if (STANDARD_MODIFIER_KEY_CODES.has(e.code)) {
        return;
      }
      if (isValidCustomModifierCode(e.code)) {
        handleToggleComboMod(e.code);
        setRecordingCustomMod(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [addingCombo, recordingCustomMod, handleToggleComboMod]);

  const handleConfirmAddLayer = () => {
    const normalized = normalizeModifiers(comboDraft);
    setExtraLayers((prev) => [...prev, normalized]);
    setComboDraft([]);
    setRecordingCustomMod(false);
    setAddingCombo(false);
  };

  if (loading) {
    return (
      <div className="mkn-embed-root">
        <div className="mkn-embed-empty">正在加载 {filePath}...</div>
      </div>
    );
  }

  if (error || !keymap) {
    return (
      <div className="mkn-embed-root">
        <div className="mkn-embed-error" role="alert">
          <div className="mkn-embed-error-title">MameKeyNote 引用加载失败</div>
          <div>{error ?? "未知错误"}</div>
        </div>
      </div>
    );
  }

  const resolvedLocale = getResolvedLocale(deviceSettings.locale);
  const t = (zh: string, en: string) => pickText(resolvedLocale, zh, en);

  return (
    <>
      <StackedKeymapView
        keymap={keymap}
        mode="reference"
        filterLayer={filterLayer}
        extraLayers={extraLayers}
        onKeyClick={handleKeyClick}
        defaultView={deviceSettings.defaultView}
        defaultCompactMode={deviceSettings.compactMode}
        sparseLayerCompact={deviceSettings.sparseLayerCompact}
        sparseLayerThreshold={deviceSettings.sparseLayerThreshold}
        defaultExportScale={deviceSettings.exportScale}
        defaultExportTheme={deviceSettings.exportTheme}
        compactList={deviceSettings.compactList}
        listColumns={deviceSettings.listColumns}
        listViewOptions={deviceSettings.listViewOptions}
        showNotes={deviceSettings.showNotes}
        fourCharMode={deviceSettings.fourCharMode}
        locale={resolvedLocale}
        customLayouts={customLayouts}
        corruptedLayoutErrors={corruptedLayoutErrors}
        keyLabelFont={deviceSettings.keyLabelFont}
        keyActionFont={deviceSettings.keyActionFont}
        listFont={deviceSettings.listFont}
        keyboardScale={deviceSettings.keyboardScale}
        keycapGrid={deviceSettings.keycapGrid}
        showSubLabels={deviceSettings.showSubLabels}
        showTransparentBindings={deviceSettings.showTransparentBindings}
        showMouseIcons={deviceSettings.showMouseIcons}
        omitModifierPrefix={deviceSettings.omitModifierPrefix}
        keycapStyle={deviceSettings.keycapStyle}
        boundKeyStyle={deviceSettings.boundKeyStyle}
        keycapRadius={deviceSettings.keycapRadius}
        keyGap={deviceSettings.keyGap}
        listItemStyle={deviceSettings.listItemStyle}
        showCategoryDot={deviceSettings.showCategoryDot}
        showLayerCounts={deviceSettings.showLayerCounts}
        hideRadarAndPractice
        onOpenSettings={() => new DeviceSettingsModal(app).open()}
        onExportPrefsChange={(prefs) =>
          updateObsidianDeviceSettings(app, prefs)
        }
        onSaveImageFallback={(bytes, suggested) =>
          savePngFallbackToVault(app, bytes, suggested)
        }
        headerActions={
          filterLayer === undefined ? (
            <button
              type="button"
              className="mkn-embed-btn"
              onClick={() => {
                setRecordingCustomMod(false);
                setAddingCombo((prev) => !prev);
              }}
            >
              <Plus size={12} aria-hidden="true" />
              {t("添加组合", "Add layer")}
            </button>
          ) : null
        }
      />

      {addingCombo ? (
        <div
          className="mkn-embed-root mkn-embed-combo-wrap"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mkn-embed-add-layer-bar">
            <span>{t("选择修饰键组合：", "Select modifier combo:")}</span>
            {Array.from(
              new Set<Modifier>([
                ...MODIFIER_ORDER,
                ...collectCustomModifiers(keymap),
                ...CUSTOM_MODIFIER_PRESETS,
                ...comboDraft,
              ]),
            ).map((mod) => {
              const active = comboDraft.includes(mod);
              return (
                <button
                  key={mod}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleToggleComboMod(mod)}
                  className={`mkn-embed-mod-chip ${
                    active ? "mkn-embed-mod-chip-active" : ""
                  }`}
                >
                  {formatModifierLabel(mod)}
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={recordingCustomMod}
              className={`mkn-embed-btn ${
                recordingCustomMod ? "mkn-embed-mod-chip-active" : ""
              }`}
              title={t(
                "点击后按下任意实体键（如 G / 空格）作为自定义修饰键",
                "Click and press any key (e.g. G / Space) as a custom modifier",
              )}
              onClick={() => setRecordingCustomMod((prev) => !prev)}
            >
              {recordingCustomMod
                ? t("请按下实体键… (Esc 取消)", "Press a key... (Esc cancels)")
                : t("按键录入自定义键", "Record custom key")}
            </button>
            <button
              type="button"
              className="mkn-embed-btn mkn-embed-btn-primary"
              onClick={handleConfirmAddLayer}
            >
              {t("添加空键盘", "Add empty keyboard")}
            </button>
            <button
              type="button"
              className="mkn-embed-btn"
              onClick={() => {
                setRecordingCustomMod(false);
                setAddingCombo(false);
                setComboDraft([]);
              }}
            >
              {t("取消", "Cancel")}
            </button>
          </div>
        </div>
      ) : null}

      {activeEdit ? (
        <KeyBindingPopover
          key={`${activeEdit.layer.join("+")}::${activeEdit.keyDef.code}`}
          anchorEl={activeEdit.anchorEl}
          layer={activeEdit.layer}
          keyDef={activeEdit.keyDef}
          initialBinding={activeEdit.baseBinding}
          defaultLocale={keymap.defaultLocale}
          categoryLabels={keymap.categoryLabels}
          existingCategories={Array.from(
            new Set(
              keymap.bindings
                .map((b) => b.category.trim())
                .filter((c) => c.length > 0),
            ),
          )}
          locale={resolvedLocale}
          categoryColors={keymap.categoryColors}
          categorySlots={allocateCategorySlots(
            Array.from(
              new Set(
                keymap.bindings
                  .map((b) => b.category.trim())
                  .filter((c) => c.length > 0),
              ),
            ),
            keymap.app,
          )}
          isMobile={Platform.isMobile}
          onChangeCategoryColor={(cat, hex) => {
            void mutateVaultCategoryColor(app, filePath, cat, hex).then(
              (updated) => {
                if (updated) setKeymap(updated);
              },
            );
          }}
          onChangeCategoryLabel={(cat, targetLocale, label) => {
            void mutateVaultCategoryLabel(
              app,
              filePath,
              cat,
              targetLocale,
              label,
            ).then((updated) => {
              if (updated) setKeymap(updated);
            });
          }}
          onClose={() => setActiveEdit(null)}
          onDiscardAndRefresh={() => void loadFile()}
          onSave={async (payload, options) => {
            const { result, updatedKeymap } = await mutateVaultBinding(
              app,
              filePath,
              {
                mods: activeEdit.layer,
                code: activeEdit.keyDef.code,
                baseBinding: activeEdit.baseBinding,
                next: {
                  kind: "upsert",
                  locale: payload.locale,
                  action: payload.action,
                  short: payload.short,
                  category: payload.category,
                  note: payload.note,
                  otherLocale: payload.otherLocale,
                  otherEdited: payload.otherEdited,
                  otherAction: payload.otherAction,
                  otherShort: payload.otherShort,
                  otherNote: payload.otherNote,
                  otherCategoryLabel: payload.otherCategoryLabel,
                  defaultLocaleChoice: payload.defaultLocaleChoice,
                },
                force: options.force,
              },
            );
            if (result.ok && updatedKeymap) {
              setKeymap(updatedKeymap);
            }
            return result;
          }}
          onDelete={async (options) => {
            const { result, updatedKeymap } = await mutateVaultBinding(
              app,
              filePath,
              {
                mods: activeEdit.layer,
                code: activeEdit.keyDef.code,
                baseBinding: activeEdit.baseBinding,
                next: { kind: "delete" },
                force: options.force,
              },
            );
            if (result.ok && updatedKeymap) {
              setKeymap(updatedKeymap);
            }
            return result;
          }}
        />
      ) : null}
    </>
  );
}

function InlineBlockView({
  app,
  keymap,
  filterLayer,
  customLayout,
}: {
  readonly app: App;
  readonly keymap: Keymap;
  readonly filterLayer?: ParsedCodeBlock["layer"];
  readonly customLayout?: KeyboardLayout;
}) {
  const [deviceSettings, setDeviceSettings] = useState(() =>
    getObsidianDeviceSettings(app),
  );

  useEffect(() => {
    const onSettingsChanged = () => {
      setDeviceSettings(getObsidianDeviceSettings(app));
    };
    window.addEventListener(DEVICE_SETTINGS_CHANGED_EVENT, onSettingsChanged);
    return () => {
      window.removeEventListener(
        DEVICE_SETTINGS_CHANGED_EVENT,
        onSettingsChanged,
      );
    };
  }, [app]);

  const inlineLayouts = customLayout
    ? { [customLayout.id]: customLayout }
    : undefined;
  const resolvedLocale = getResolvedLocale(deviceSettings.locale);

  return (
    <StackedKeymapView
      keymap={keymap}
      mode="inline"
      filterLayer={filterLayer}
      defaultView={deviceSettings.defaultView}
      defaultCompactMode={deviceSettings.compactMode}
      sparseLayerCompact={deviceSettings.sparseLayerCompact}
      sparseLayerThreshold={deviceSettings.sparseLayerThreshold}
      defaultExportScale={deviceSettings.exportScale}
      defaultExportTheme={deviceSettings.exportTheme}
      compactList={deviceSettings.compactList}
      listColumns={deviceSettings.listColumns}
      listViewOptions={deviceSettings.listViewOptions}
      showNotes={deviceSettings.showNotes}
      fourCharMode={deviceSettings.fourCharMode}
      locale={resolvedLocale}
      customLayouts={inlineLayouts}
      keyLabelFont={deviceSettings.keyLabelFont}
      keyActionFont={deviceSettings.keyActionFont}
      listFont={deviceSettings.listFont}
      keyboardScale={deviceSettings.keyboardScale}
      keycapGrid={deviceSettings.keycapGrid}
      showSubLabels={deviceSettings.showSubLabels}
      showTransparentBindings={deviceSettings.showTransparentBindings}
      showMouseIcons={deviceSettings.showMouseIcons}
      omitModifierPrefix={deviceSettings.omitModifierPrefix}
      keycapStyle={deviceSettings.keycapStyle}
      boundKeyStyle={deviceSettings.boundKeyStyle}
      keycapRadius={deviceSettings.keycapRadius}
      keyGap={deviceSettings.keyGap}
      listItemStyle={deviceSettings.listItemStyle}
      showCategoryDot={deviceSettings.showCategoryDot}
      showLayerCounts={deviceSettings.showLayerCounts}
      hideRadarAndPractice
      onOpenSettings={() => new DeviceSettingsModal(app).open()}
      onExportPrefsChange={(prefs) => updateObsidianDeviceSettings(app, prefs)}
      onSaveImageFallback={(bytes, suggested) =>
        savePngFallbackToVault(app, bytes, suggested)
      }
    />
  );
}

export function renderMameHotkeyTree(app: App, source: string) {
  let parsed: ParsedCodeBlock;
  try {
    parsed = parseCodeBlockContent(source);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return (
      <div className="mkn-embed-root">
        <div className="mkn-embed-error" role="alert">
          <div className="mkn-embed-error-title">mamehotkey 代码块解析失败</div>
          <div>{detail}</div>
        </div>
      </div>
    );
  }

  if (parsed.kind === "inline") {
    return (
      <InlineBlockView
        app={app}
        keymap={parsed.keymap}
        filterLayer={parsed.layer}
        customLayout={parsed.customLayout}
      />
    );
  }

  return (
    <ReferenceBlockView
      app={app}
      filePath={parsed.file}
      filterLayer={parsed.layer}
    />
  );
}

export class MameHotkeyRenderChild extends MarkdownRenderChild {
  private root: Root | null = null;
  private readonly app: App;
  private readonly source: string;

  constructor(containerEl: HTMLElement, app: App, source: string) {
    super(containerEl);
    this.app = app;
    this.source = source;
  }

  override onload(): void {
    this.root = createRoot(this.containerEl);
    this.root.render(renderMameHotkeyTree(this.app, this.source));
  }

  override onunload(): void {
    if (this.root) {
      this.root.unmount();
      this.root = null;
    }
  }
}
