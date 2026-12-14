import { useCallback, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Plus } from "lucide-react";
import { MarkdownRenderChild, normalizePath, Platform, TFile, type App } from "obsidian";
import {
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
  KeyBindingPopover,
  StackedKeymapView,
  type StackedKeyClickContext,
} from "@mamekeynote/ui";
import {
  getObsidianDeviceSettings,
  updateObsidianDeviceSettings,
} from "./deviceSettingsStore.js";
import {
  ensureDataDirExists,
  loadVaultCustomLayouts,
} from "./vaultManager.js";
import { mutateVaultBinding } from "./vaultStore.js";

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
  const [activeEdit, setActiveEdit] = useState<ActiveEditState | null>(null);
  const [customLayouts, setCustomLayouts] = useState<
    Record<string, KeyboardLayout>
  >({});
  const [corruptedLayoutErrors, setCorruptedLayoutErrors] = useState<
    Record<string, string>
  >({});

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

  const handleToggleComboMod = (mod: Modifier) => {
    setComboDraft((prev) =>
      prev.includes(mod)
        ? prev.filter((item) => item !== mod)
        : normalizeModifiers([...prev, mod]),
    );
  };

  const handleConfirmAddLayer = () => {
    const normalized = normalizeModifiers(comboDraft);
    setExtraLayers((prev) => [...prev, normalized]);
    setComboDraft([]);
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

  const deviceSettings = getObsidianDeviceSettings(app);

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
        defaultExportScale={deviceSettings.exportScale}
        defaultExportTheme={deviceSettings.exportTheme}
        showNotes={deviceSettings.showNotes}
        customLayouts={customLayouts}
        corruptedLayoutErrors={corruptedLayoutErrors}
        keyLabelFont={deviceSettings.keyLabelFont}
        keyActionFont={deviceSettings.keyActionFont}
        listFont={deviceSettings.listFont}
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
              onClick={() => setAddingCombo((prev) => !prev)}
            >
              <Plus size={12} aria-hidden="true" />
              添加组合
            </button>
          ) : null
        }
      />

      {addingCombo ? (
        <div
          className="mkn-embed-root"
          style={{ marginTop: 6 }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mkn-embed-add-layer-bar">
            <span>选择修饰键组合：</span>
            {MODIFIER_ORDER.map((mod) => {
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
                  {mod}
                </button>
              );
            })}
            <button
              type="button"
              className="mkn-embed-btn mkn-embed-btn-primary"
              onClick={handleConfirmAddLayer}
            >
              添加空键盘
            </button>
            <button
              type="button"
              className="mkn-embed-btn"
              onClick={() => {
                setAddingCombo(false);
                setComboDraft([]);
              }}
            >
              取消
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
          isMobile={Platform.isMobile}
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
                  action: payload.action,
                  category: payload.category,
                  note: payload.note,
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

    let parsed: ParsedCodeBlock;
    try {
      parsed = parseCodeBlockContent(this.source);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.root.render(
        <div className="mkn-embed-root">
          <div className="mkn-embed-error" role="alert">
            <div className="mkn-embed-error-title">mamehotkey 代码块解析失败</div>
            <div>{detail}</div>
          </div>
        </div>,
      );
      return;
    }

    if (parsed.kind === "inline") {
      const deviceSettings = getObsidianDeviceSettings(this.app);
      const inlineLayouts = parsed.customLayout
        ? { [parsed.customLayout.id]: parsed.customLayout }
        : undefined;
      this.root.render(
        <StackedKeymapView
          keymap={parsed.keymap}
          mode="inline"
          filterLayer={parsed.layer}
          defaultView={deviceSettings.defaultView}
          defaultCompactMode={deviceSettings.compactMode}
          defaultExportScale={deviceSettings.exportScale}
          defaultExportTheme={deviceSettings.exportTheme}
          showNotes={deviceSettings.showNotes}
          customLayouts={inlineLayouts}
          keyLabelFont={deviceSettings.keyLabelFont}
          keyActionFont={deviceSettings.keyActionFont}
          listFont={deviceSettings.listFont}
          onExportPrefsChange={(prefs) =>
            updateObsidianDeviceSettings(this.app, prefs)
          }
          onSaveImageFallback={(bytes, suggested) =>
            savePngFallbackToVault(this.app, bytes, suggested)
          }
        />,
      );
      return;
    }

    this.root.render(
      <ReferenceBlockView
        app={this.app}
        filePath={parsed.file}
        filterLayer={parsed.layer}
      />,
    );
  }

  override onunload(): void {
    if (this.root) {
      this.root.unmount();
      this.root = null;
    }
  }
}
