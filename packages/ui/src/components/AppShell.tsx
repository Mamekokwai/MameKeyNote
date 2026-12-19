import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Info, Keyboard, Moon, Search, Settings, Sun } from "lucide-react";
import {
  addCustomModifier,
  GlobalSearchIndex,
  type GlobalSearchAppResult,
  type GlobalSearchBindingResult,
  collectCustomModifiers,
  collectSortedLayers,
  createEmptyKeymap,
  duplicateKeymap,
  findBinding,
  findKeyDef,
  formatLayerLabel,
  generateInlineCodeBlock,
  getBindingsForLayer,
  listLayouts,
  normalizeModifiers,
  removeBinding,
  removeCustomModifier,
  renderKeymapSvg,
  resolveKeymapLayout,
  resolveUniqueFileName,
  searchBindings,
  setCategoryColor,
  StorageConflictError,
  upsertBinding,
  validateNewAppName,
  type KeyboardLayout,
  type Keymap,
  type Modifier,
  type SearchMatch,
  type Storage,
} from "@mamekeynote/core";
import { BindingSidebar } from "./BindingSidebar.js";
import type { ExportImageParams } from "./ExportImageModal.js";
import { KeyboardView } from "./KeyboardView.js";
import { LayerOverviewPanel } from "./LayerOverviewPanel.js";
import { ModifierBar } from "./ModifierBar.js";
import { TopBar, type CopyCodeBlockMode, type SaveStatus } from "./TopBar.js";

const LazyAboutView = /*#__PURE__*/ lazy(() =>
  import("./AboutView.js").then((mod) => ({ default: mod.AboutView })),
);
const LazySettingsView = /*#__PURE__*/ lazy(() =>
  import("./SettingsView.js").then((mod) => ({ default: mod.SettingsView })),
);
const LazyExportImageModal = /*#__PURE__*/ lazy(() =>
  import("./ExportImageModal.js").then((mod) => ({
    default: mod.ExportImageModal,
  })),
);
const LazyKleImportModal = /*#__PURE__*/ lazy(() =>
  import("./KleImportModal.js").then((mod) => ({
    default: mod.KleImportModal,
  })),
);
const LazyGlobalSearchModal = /*#__PURE__*/ lazy(() =>
  import("./GlobalSearchModal.js").then((mod) => ({
    default: mod.GlobalSearchModal,
  })),
);
import {
  QuietButton,
  QuietSelect,
  QuietSwitch,
  QuietTooltip,
} from "../shared/index.js";
import {
  applyThemePreferences,
  loadThemePreferences,
  saveThemePreferences,
  type ThemePreferences,
} from "../theme/themeController.js";
import type { ColorScheme, ThemeVariant } from "../theme/presets.js";
import { getResolvedLocale, LocaleContext, pickText } from "../i18n/index.js";
import {
  loadDeviceSettings,
  resetDeviceSettings,
  saveDeviceSettings,
  type DeviceSettings,
} from "../utils/deviceSettings.js";
import {
  findSettingsCatalogItem,
  type SettingsSection,
} from "../utils/settingsCatalog.js";
import {
  blobToUint8Array,
  copyPngBlobToClipboard,
  getBrowserTextMeasurer,
  svgToPngBlob,
} from "../utils/imageExport.js";
import { matchesShortcut, useShortcuts } from "../utils/shortcutStore.js";
import type {
  UpdateChannelConfig,
  UpdateCheckResult,
  UpdateInstaller,
} from "../utils/updateService.js";

export type AppViewTab = "workbench" | "settings" | "about";

export type ResolveObsidianPathResult =
  | { readonly ok: true; readonly relativePath: string }
  | { readonly ok: false; readonly reason: string };

export interface SaveToVaultOptions {
  readonly dirPath?: string;
  readonly conflictPolicy?: "check" | "overwrite" | "rename";
}

export type SaveToVaultResult =
  | { readonly ok: true; readonly relativePath: string }
  | {
      readonly ok: false;
      readonly reason: string;
      readonly conflictDir?: string;
    };

export interface AppShellProps {
  storage: Storage;
  autoSaveDelayMs?: number;
  /** 可选顶部标题栏插槽（桌面端用于无边框自定义标题栏，Obsidian 插件可留空） */
  titleBar?: ReactNode;
  /** 桌面端专有能力：查找当前文件相对于 Obsidian 仓库根的路径 */
  resolveObsidianPath?: (fileName: string) => Promise<ResolveObsidianPathResult>;
  /** 桌面端专有能力：弹窗选择仓库内目录并写入当前软件 JSON，返回仓库相对路径 */
  saveToPickedVaultDir?: (
    fileName: string,
    keymap: Keymap,
    options?: SaveToVaultOptions,
  ) => Promise<SaveToVaultResult | null>;
  /** 桌面端专有能力：导出当前软件 JSON 到任意位置 */
  exportKeymapToFile?: (
    fileName: string,
    keymap: Keymap,
  ) => Promise<string | null>;
  /** 桌面端专有能力：导出 PNG 文件到任意位置 */
  exportPngToFile?: (
    fileName: string,
    pngBytes: Uint8Array,
  ) => Promise<string | null>;
  /** 桌面端专有能力：导出 SVG 文件到任意位置 */
  exportSvgToFile?: (
    fileName: string,
    svgText: string,
  ) => Promise<string | null>;
  /** 读取数据目录 layouts/ 子目录下的自定义配列 */
  loadCustomLayouts?: () => Promise<{
    readonly layouts: Record<string, KeyboardLayout>;
    readonly errors: Record<string, string>;
  }>;
  /** 保存自定义 KLE 配列到 layouts/ 子目录 */
  saveCustomLayout?: (layout: KeyboardLayout) => Promise<void>;
  /** 可选系统字体列表读取函数（桌面端通过 Rust + 浏览器 API 读取） */
  listSystemFonts?: () => Promise<string[]>;
  /** 可选自定义更新检查器（默认使用 GitHub Releases fetch 检查） */
  onCheckUpdate?: (config: UpdateChannelConfig) => Promise<UpdateCheckResult>;
  /** 桌面端注入的应用内安装器；未注入时只显示下载链接 */
  installer?: UpdateInstaller;
  /**
   * 供宿主壳（如 Tauri 桌面端）注册窗口关闭前的落盘钩子。
   * 返回 true 表示可安全关闭，返回 false 表示保存失败或冲突需阻止关闭。
   */
  onRegisterBeforeClose?: (
    flush: () => Promise<boolean>,
  ) => (() => void) | void;
  /**
   * 供桌面端存储注册自动三方合并回传：自动合并完成后同步更新界面状态。
   */
  onRegisterAutoMerged?: (
    handler: (fileName: string, merged: Keymap) => void,
  ) => (() => void) | void;
}

interface PendingSave {
  fileName: string;
  keymap: Keymap;
}

export function AppShell({
  storage,
  autoSaveDelayMs = 400,
  titleBar,
  resolveObsidianPath,
  saveToPickedVaultDir,
  exportKeymapToFile,
  exportPngToFile,
  exportSvgToFile,
  loadCustomLayouts,
  saveCustomLayout,
  listSystemFonts,
  onCheckUpdate,
  installer,
  onRegisterBeforeClose,
  onRegisterAutoMerged,
}: AppShellProps) {
  const [activeTab, setActiveTab] = useState<AppViewTab>("workbench");
  const [themePrefs, setThemePrefs] = useState<ThemePreferences>(() =>
    loadThemePreferences(),
  );
  const shortcuts = useShortcuts();

  const [apps, setApps] = useState<string[]>([]);
  const [currentAppFile, setCurrentAppFile] = useState<string | null>(null);
  const [keymap, setKeymap] = useState<Keymap | null>(null);
  const [activeMods, setActiveMods] = useState<Modifier[]>([]);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [dataDir, setDataDir] = useState<string | null>(null);
  const [isCreatingApp, setIsCreatingApp] = useState(false);

  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<{
    tone: "ready" | "warning" | "danger";
    message: string;
  } | null>(null);
  const [exportImageOpen, setExportImageOpen] = useState(false);
  const [exportImageBusy, setExportImageBusy] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchSection, setGlobalSearchSection] =
    useState<SettingsSection>("appearance");
  const [highlightedSettingId, setHighlightedSettingId] = useState<
    string | null
  >(null);
  const globalSearchIndexRef = useRef<GlobalSearchIndex | null>(null);
  if (!globalSearchIndexRef.current) {
    globalSearchIndexRef.current = new GlobalSearchIndex(storage);
  }
  const openGlobalSearch = useCallback(() => {
    void globalSearchIndexRef.current?.ensureBuilt();
    setGlobalSearchOpen(true);
  }, []);
  const [deviceSettings, setDeviceSettings] = useState<DeviceSettings>(() =>
    loadDeviceSettings("desktop"),
  );

  const handleUpdateDeviceSettings = useCallback(
    (patch: Partial<DeviceSettings>) => {
      setDeviceSettings((prev) => {
        const next = { ...prev, ...patch };
        saveDeviceSettings(next, "desktop");
        return next;
      });
    },
    [],
  );

  const handleResetDeviceSettings = useCallback(() => {
    const next = resetDeviceSettings("desktop");
    setDeviceSettings(next);
  }, []);
  const [kleImportOpen, setKleImportOpen] = useState(false);
  const [kleImportBusy, setKleImportBusy] = useState(false);
  const [customLayouts, setCustomLayouts] = useState<
    Record<string, KeyboardLayout>
  >({});
  const [corruptedLayoutErrors, setCorruptedLayoutErrors] = useState<
    Record<string, string>
  >({});

  const refreshCustomLayouts = useCallback(async () => {
    if (!loadCustomLayouts) return;
    try {
      const loaded = await loadCustomLayouts();
      setCustomLayouts(loaded.layouts);
      setCorruptedLayoutErrors(loaded.errors);
    } catch {
      // 忽略读取异常，保持现有状态
    }
  }, [loadCustomLayouts]);

  useEffect(() => {
    void refreshCustomLayouts();
  }, [refreshCustomLayouts, dataDir]);

  const pendingSaveRef = useRef<PendingSave | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const inFlightSaveRef = useRef<Promise<boolean> | null>(null);
  const isCorruptedRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    applyThemePreferences(themePrefs);
    saveThemePreferences(themePrefs);
  }, [themePrefs]);

  const handleChangeVariant = useCallback((variant: ThemeVariant) => {
    setThemePrefs((prev) => ({ ...prev, variant }));
  }, []);

  const handleChangeScheme = useCallback((scheme: ColorScheme) => {
    setThemePrefs((prev) => ({ ...prev, scheme }));
  }, []);

  const clearDebounceTimer = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const executeSave = useCallback(
    async (
      target: PendingSave,
      options: { force?: boolean } = {},
    ): Promise<boolean> => {
      if (isCorruptedRef.current) {
        return false;
      }

      setSaveStatus("saving");
      setSaveError(null);
      setConflictMessage(null);

      try {
        if (options.force && storage.forceSave) {
          await storage.forceSave(target.fileName, target.keymap);
        } else {
          await storage.save(target.fileName, target.keymap);
        }

        if (
          pendingSaveRef.current &&
          pendingSaveRef.current.fileName === target.fileName &&
          pendingSaveRef.current.keymap === target.keymap
        ) {
          pendingSaveRef.current = null;
        }
        globalSearchIndexRef.current?.upsertApp(target.fileName, target.keymap);
        setSaveStatus("saved");
        return true;
      } catch (error) {
        if (error instanceof StorageConflictError) {
          setSaveStatus("conflict");
          setConflictMessage(error.message);
          return false;
        }

        const detail = error instanceof Error ? error.message : String(error);
        setSaveStatus("error");
        setSaveError(`保存失败：${detail}`);
        return false;
      }
    },
    [storage],
  );

  const flushPendingSave = useCallback(async (): Promise<boolean> => {
    clearDebounceTimer();

    if (inFlightSaveRef.current) {
      const prevOk = await inFlightSaveRef.current;
      if (!prevOk) {
        return false;
      }
    }

    const pending = pendingSaveRef.current;
    if (!pending) {
      return true;
    }

    const run = executeSave(pending);
    inFlightSaveRef.current = run;
    try {
      return await run;
    } finally {
      if (inFlightSaveRef.current === run) {
        inFlightSaveRef.current = null;
      }
    }
  }, [clearDebounceTimer, executeSave]);

  const scheduleAutoSave = useCallback(
    (fileName: string, nextKeymap: Keymap) => {
      if (isCorruptedRef.current) {
        return;
      }
      pendingSaveRef.current = { fileName, keymap: nextKeymap };
      setSaveStatus("dirty");
      setSaveError(null);
      setConflictMessage(null);

      clearDebounceTimer();
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        void flushPendingSave();
      }, autoSaveDelayMs);
    },
    [autoSaveDelayMs, clearDebounceTimer, flushPendingSave],
  );

  const loadAppFile = useCallback(
    async (fileName: string) => {
      clearDebounceTimer();
      pendingSaveRef.current = null;
      setCurrentAppFile(fileName);
      setSelectedCode(null);
      setSearchQuery("");
      setLoadError(null);
      setSaveError(null);
      setConflictMessage(null);
      isCorruptedRef.current = false;

      try {
        const loaded = await storage.load(fileName);
        setKeymap(loaded);
        setSaveStatus("idle");
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        isCorruptedRef.current = true;
        globalSearchIndexRef.current?.markCorrupted(fileName);
        setKeymap(null);
        setLoadError(
          `读取「${fileName}.json」失败，已进入只读保护模式且不会自动覆盖原文件：${detail}`,
        );
        setSaveStatus("corrupted");
      }
    },
    [clearDebounceTimer, storage],
  );

  const refreshDirectoryAndApps = useCallback(async () => {
    globalSearchIndexRef.current?.invalidate();
    if (storage.getDataDir) {
      try {
        const dir = await storage.getDataDir();
        setDataDir(dir);
      } catch {
        setDataDir(null);
      }
    }

    try {
      const list = await storage.list();
      setApps(list);
      if (list.length > 0 && list[0]) {
        await loadAppFile(list[0]);
      } else {
        setCurrentAppFile(null);
        setKeymap(null);
        setLoadError(null);
        setSaveStatus("idle");
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setLoadError(`无法读取软件列表：${detail}`);
      setSaveStatus("error");
    }
  }, [loadAppFile, storage]);

  useEffect(() => {
    void refreshDirectoryAndApps();
    return () => {
      clearDebounceTimer();
    };
  }, [clearDebounceTimer, refreshDirectoryAndApps]);

  useEffect(() => {
    if (!onRegisterBeforeClose) {
      return;
    }
    const cleanup = onRegisterBeforeClose(flushPendingSave);
    return () => {
      if (typeof cleanup === "function") {
        cleanup();
      }
    };
  }, [flushPendingSave, onRegisterBeforeClose]);

  useEffect(() => {
    if (!onRegisterAutoMerged) {
      return;
    }
    const cleanup = onRegisterAutoMerged((fileName, merged) => {
      if (fileName === currentAppFile) {
        setKeymap(merged);
        setCopyNotice({
          tone: "ready",
          message: "检测到外部修改了其他按键，已自动无损合并并保存",
        });
      }
    });
    return () => {
      if (typeof cleanup === "function") {
        cleanup();
      }
    };
  }, [currentAppFile, onRegisterAutoMerged]);

  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (pendingSaveRef.current) {
        void flushPendingSave();
        event.preventDefault();
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [flushPendingSave]);

  const handleToggleMod = useCallback((mod: Modifier) => {
    setActiveMods((prev) =>
      prev.includes(mod)
        ? prev.filter((item) => item !== mod)
        : normalizeModifiers([...prev, mod]),
    );
  }, []);

  const handleAddCustomModifier = useCallback(
    (code: string) => {
      if (!keymap || !currentAppFile) return;
      const nextKeymap = addCustomModifier(keymap, code);
      if (nextKeymap === keymap) return;
      setKeymap(nextKeymap);
      setActiveMods(normalizeModifiers([code]));
      scheduleAutoSave(currentAppFile, nextKeymap);
    },
    [currentAppFile, keymap, scheduleAutoSave],
  );

  const handleRemoveCustomModifier = useCallback(
    (code: string) => {
      if (!keymap || !currentAppFile) return;
      const nextKeymap = removeCustomModifier(keymap, code);
      if (nextKeymap === keymap) return;
      setKeymap(nextKeymap);
      setActiveMods((prev) => prev.filter((m) => m !== code));
      scheduleAutoSave(currentAppFile, nextKeymap);
    },
    [currentAppFile, keymap, scheduleAutoSave],
  );

  const handleChangeCategoryColor = useCallback(
    (category: string, hexColor: string | null) => {
      if (!keymap || !currentAppFile) return;
      const nextKeymap = setCategoryColor(keymap, category, hexColor);
      if (nextKeymap === keymap) return;
      setKeymap(nextKeymap);
      scheduleAutoSave(currentAppFile, nextKeymap);
    },
    [currentAppFile, keymap, scheduleAutoSave],
  );

  const handleDeleteBinding = useCallback(() => {
    if (!keymap || !currentAppFile || !selectedCode || isCorruptedRef.current) {
      return;
    }
    const nextKeymap = removeBinding(keymap, activeMods, selectedCode);
    setKeymap(nextKeymap);
    scheduleAutoSave(currentAppFile, nextKeymap);
  }, [activeMods, currentAppFile, keymap, scheduleAutoSave, selectedCode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable),
      );

      if (matchesShortcut(e, shortcuts["app.saveNow"])) {
        e.preventDefault();
        void flushPendingSave();
        return;
      }
      if (matchesShortcut(e, shortcuts["app.search"])) {
        e.preventDefault();
        setActiveTab("workbench");
        window.setTimeout(() => searchInputRef.current?.focus(), 0);
        return;
      }
      if (matchesShortcut(e, shortcuts["app.globalSearch"])) {
        e.preventDefault();
        if (globalSearchOpen) {
          setGlobalSearchOpen(false);
        } else {
          openGlobalSearch();
        }
        return;
      }
      if (matchesShortcut(e, shortcuts["app.openWorkbench"])) {
        e.preventDefault();
        setActiveTab("workbench");
        return;
      }
      if (matchesShortcut(e, shortcuts["app.openSettings"])) {
        e.preventDefault();
        setActiveTab("settings");
        return;
      }
      if (matchesShortcut(e, shortcuts["app.toggleTheme"])) {
        e.preventDefault();
        setThemePrefs((prev) => ({
          ...prev,
          variant: prev.variant === "light" ? "dark" : "light",
        }));
        return;
      }

      if (isEditable) return;

      if (matchesShortcut(e, shortcuts["app.newSoftware"])) {
        e.preventDefault();
        setActiveTab("workbench");
        setIsCreatingApp(true);
      } else if (matchesShortcut(e, shortcuts["app.clearLayer"])) {
        e.preventDefault();
        setActiveMods([]);
      } else if (matchesShortcut(e, shortcuts["app.toggleCtrl"])) {
        e.preventDefault();
        handleToggleMod("Ctrl");
      } else if (matchesShortcut(e, shortcuts["app.toggleShift"])) {
        e.preventDefault();
        handleToggleMod("Shift");
      } else if (matchesShortcut(e, shortcuts["app.toggleAlt"])) {
        e.preventDefault();
        handleToggleMod("Alt");
      } else if (matchesShortcut(e, shortcuts["app.toggleMeta"])) {
        e.preventDefault();
        handleToggleMod("Meta");
      } else if (matchesShortcut(e, shortcuts["app.deleteBinding"])) {
        e.preventDefault();
        handleDeleteBinding();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    flushPendingSave,
    globalSearchOpen,
    handleDeleteBinding,
    handleToggleMod,
    openGlobalSearch,
    shortcuts,
  ]);

  const handleSelectApp = useCallback(
    async (nextFileName: string) => {
      if (nextFileName === currentAppFile) {
        return;
      }
      const ok = await flushPendingSave();
      if (!ok) {
        return;
      }
      await loadAppFile(nextFileName);
    },
    [currentAppFile, flushPendingSave, loadAppFile],
  );

  const handleCreateApp = useCallback(
    async (rawName: string): Promise<string | null> => {
      const validation = validateNewAppName(rawName, apps);
      if (!validation.ok) {
        return validation.error;
      }

      const flushed = await flushPendingSave();
      if (!flushed) {
        return "当前文件尚未成功保存，请先处理保存错误或冲突后再新建软件";
      }

      const nextKeymap = createEmptyKeymap(validation.appName);
      try {
        await storage.save(validation.fileName, nextKeymap);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        return `创建软件失败：${detail}`;
      }
      globalSearchIndexRef.current?.upsertApp(validation.fileName, nextKeymap);

      const updatedApps = [...apps, validation.fileName].sort((a, b) =>
        a.localeCompare(b, "zh-Hans-CN"),
      );
      setApps(updatedApps);
      isCorruptedRef.current = false;
      setCurrentAppFile(validation.fileName);
      setKeymap(nextKeymap);
      setActiveMods([]);
      setSelectedCode(null);
      setSearchQuery("");
      setLoadError(null);
      setSaveError(null);
      setConflictMessage(null);
      setSaveStatus("saved");
      return null;
    },
    [apps, flushPendingSave, storage],
  );

  const handleRenameApp = useCallback(
    async (oldFileName: string, rawNewName: string): Promise<string | null> => {
      if (!storage.rename) {
        return "当前存储不支持重命名软件";
      }
      const otherApps = apps.filter((item) => item !== oldFileName);
      const validation = validateNewAppName(rawNewName, otherApps);
      if (!validation.ok) {
        return validation.error;
      }

      const flushed = await flushPendingSave();
      if (!flushed) {
        return "当前文件尚未成功保存，请先处理保存错误或冲突后再重命名";
      }

      let sourceKeymap: Keymap;
      try {
        sourceKeymap =
          oldFileName === currentAppFile && keymap
            ? keymap
            : await storage.load(oldFileName);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        return `读取原软件文件失败，无法重命名：${detail}`;
      }

      const updatedKeymap: Keymap = {
        ...sourceKeymap,
        app: validation.appName,
      };

      try {
        await storage.rename(oldFileName, validation.fileName, updatedKeymap);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        return `重命名失败：${detail}`;
      }
      globalSearchIndexRef.current?.renameApp(
        oldFileName,
        validation.fileName,
        updatedKeymap,
      );

      const updatedApps = [...otherApps, validation.fileName].sort((a, b) =>
        a.localeCompare(b, "zh-Hans-CN"),
      );
      setApps(updatedApps);

      if (oldFileName === currentAppFile) {
        setCurrentAppFile(validation.fileName);
        setKeymap(updatedKeymap);
        setSaveStatus("saved");
      }
      return null;
    },
    [apps, currentAppFile, flushPendingSave, keymap, storage],
  );

  const handleDuplicateApp = useCallback(
    async (sourceFileName: string): Promise<string | null> => {
      const flushed = await flushPendingSave();
      if (!flushed) {
        setSaveError("当前文件尚未成功保存，请先处理保存错误或冲突后再复制软件");
        return "保存未完成";
      }

      let sourceKeymap: Keymap;
      try {
        sourceKeymap =
          sourceFileName === currentAppFile && keymap
            ? keymap
            : await storage.load(sourceFileName);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        setSaveError(`读取原软件文件失败，无法复制：${detail}`);
        return detail;
      }

      const newFileName = resolveUniqueFileName(sourceFileName, apps);
      const copied = duplicateKeymap(sourceKeymap, newFileName);
      try {
        await storage.save(newFileName, copied);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        setSaveError(`复制软件失败：${detail}`);
        return detail;
      }
      globalSearchIndexRef.current?.upsertApp(newFileName, copied);

      const updatedApps = [...apps, newFileName].sort((a, b) =>
        a.localeCompare(b, "zh-Hans-CN"),
      );
      setApps(updatedApps);
      isCorruptedRef.current = false;
      setCurrentAppFile(newFileName);
      setKeymap(copied);
      setSelectedCode(null);
      setSearchQuery("");
      setLoadError(null);
      setSaveError(null);
      setConflictMessage(null);
      setSaveStatus("saved");
      setCopyNotice({
        tone: "ready",
        message: `已复制软件为「${newFileName}」`,
      });
      return null;
    },
    [apps, currentAppFile, flushPendingSave, keymap, storage],
  );

  const handleDeleteApp = useCallback(
    async (fileName: string): Promise<string | null> => {
      if (!storage.remove) {
        return "当前存储不支持删除软件";
      }

      if (fileName === currentAppFile) {
        clearDebounceTimer();
        pendingSaveRef.current = null;
      } else {
        const flushed = await flushPendingSave();
        if (!flushed) {
          return "当前文件尚未成功保存，请先处理保存错误或冲突后再删除";
        }
      }

      try {
        await storage.remove(fileName);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        return `删除失败：${detail}`;
      }
      globalSearchIndexRef.current?.removeApp(fileName);

      const nextApps = apps.filter((item) => item !== fileName);
      setApps(nextApps);

      if (fileName === currentAppFile) {
        if (nextApps.length > 0 && nextApps[0]) {
          await loadAppFile(nextApps[0]);
        } else {
          isCorruptedRef.current = false;
          setCurrentAppFile(null);
          setKeymap(null);
          setSelectedCode(null);
          setSearchQuery("");
          setLoadError(null);
          setSaveError(null);
          setConflictMessage(null);
          setSaveStatus("idle");
        }
      }
      return null;
    },
    [
      apps,
      clearDebounceTimer,
      currentAppFile,
      flushPendingSave,
      loadAppFile,
      storage,
    ],
  );

  const handleChooseDataDir = useCallback(async () => {
    if (!storage.chooseDataDir) {
      return;
    }
    const ok = await flushPendingSave();
    if (!ok) {
      return;
    }
    try {
      const chosen = await storage.chooseDataDir();
      if (chosen) {
        setDataDir(chosen);
        await refreshDirectoryAndApps();
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setSaveError(`切换数据目录失败：${detail}`);
    }
  }, [flushPendingSave, refreshDirectoryAndApps, storage]);

  const handleResetDataDir = useCallback(async () => {
    if (!storage.resetDataDir) {
      return;
    }
    const ok = await flushPendingSave();
    if (!ok) {
      return;
    }
    try {
      const dir = await storage.resetDataDir();
      setDataDir(dir);
      await refreshDirectoryAndApps();
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setSaveError(`恢复默认目录失败：${detail}`);
    }
  }, [flushPendingSave, refreshDirectoryAndApps, storage]);

  const handleChangeBinding = useCallback(
    (next: { action: string; category: string; note: string }) => {
      if (!keymap || !currentAppFile || !selectedCode || isCorruptedRef.current) {
        return;
      }
      const nextKeymap = upsertBinding(keymap, {
        mods: activeMods,
        code: selectedCode,
        action: next.action,
        category: next.category,
        note: next.note,
      });
      setKeymap(nextKeymap);
      scheduleAutoSave(currentAppFile, nextKeymap);
    },
    [activeMods, currentAppFile, keymap, scheduleAutoSave, selectedCode],
  );

  const handleSelectSearchMatch = useCallback((match: SearchMatch) => {
    setActiveMods(normalizeModifiers(match.binding.mods));
    setSelectedCode(match.binding.code);
  }, []);

  const handleResolveConflictReload = useCallback(async () => {
    if (!currentAppFile) {
      return;
    }
    await loadAppFile(currentAppFile);
  }, [currentAppFile, loadAppFile]);

  const handleResolveConflictOverwrite = useCallback(async () => {
    const pending =
      pendingSaveRef.current ??
      (currentAppFile && keymap
        ? { fileName: currentAppFile, keymap }
        : null);
    if (!pending) {
      return;
    }
    clearDebounceTimer();
    await executeSave(pending, { force: true });
  }, [clearDebounceTimer, currentAppFile, executeSave, keymap]);

  const handleRetrySave = useCallback(async () => {
    await flushPendingSave();
  }, [flushPendingSave]);

  const writeClipboardText = useCallback(async (text: string) => {
    if (
      typeof navigator === "undefined" ||
      !navigator.clipboard ||
      typeof navigator.clipboard.writeText !== "function"
    ) {
      throw new Error("当前环境不支持剪贴板写入接口");
    }
    await navigator.clipboard.writeText(text);
  }, []);

  const handleCopyCodeBlock = useCallback(
    async (_mode: CopyCodeBlockMode, currentLayerOnly: boolean) => {
      if (!keymap) {
        return;
      }
      setCopyNotice(null);

      try {
        // 内嵌写法直接使用界面最新数据（若使用自定义配列则一并带上）
        const activeCustomLayout =
          keymap.layout !== "ansi-87"
            ? customLayouts[keymap.layout]
            : undefined;
        const codeBlock = generateInlineCodeBlock(keymap, {
          layer: currentLayerOnly ? activeMods : undefined,
          customLayout: activeCustomLayout,
        });
        await writeClipboardText(codeBlock);
        setCopyNotice({
          tone: "ready",
          message: `已复制内嵌代码块（${keymap.app}${
            currentLayerOnly ? " · 仅当前层" : ""
          }）到剪贴板`,
        });
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        setCopyNotice({
          tone: "danger",
          message: `复制代码块失败：${detail}`,
        });
      }
    },
    [activeMods, customLayouts, keymap, writeClipboardText],
  );

  const resolvedLayout = useMemo(
    () =>
      resolveKeymapLayout(
        keymap?.layout ?? "ansi-87",
        customLayouts,
        corruptedLayoutErrors,
      ),
    [corruptedLayoutErrors, customLayouts, keymap?.layout],
  );
  const layout = resolvedLayout.layout;
  const availableLayouts = useMemo(
    () => listLayouts(customLayouts),
    [customLayouts],
  );

  const handleSwitchLayout = useCallback(
    (nextLayoutId: string) => {
      if (!keymap || !currentAppFile || isCorruptedRef.current) return;
      if (keymap.layout === nextLayoutId) return;
      const nextKeymap: Keymap = {
        ...keymap,
        layout: nextLayoutId,
      };
      setKeymap(nextKeymap);
      scheduleAutoSave(currentAppFile, nextKeymap);
    },
    [currentAppFile, keymap, scheduleAutoSave],
  );

  const layerBindings = useMemo(
    () => (keymap ? getBindingsForLayer(keymap, activeMods) : []),
    [activeMods, keymap],
  );

  const searchMatches = useMemo(
    () => (keymap ? searchBindings(keymap, searchQuery, layout) : []),
    [keymap, layout, searchQuery],
  );

  const selectedKey = useMemo(
    () => (selectedCode ? findKeyDef(layout, selectedCode) ?? null : null),
    [layout, selectedCode],
  );

  const selectedBinding = useMemo(
    () =>
      keymap && selectedCode
        ? findBinding(keymap, activeMods, selectedCode)
        : undefined,
    [activeMods, keymap, selectedCode],
  );

  const resolvedLocale = useMemo(
    () => getResolvedLocale(deviceSettings.locale),
    [deviceSettings.locale],
  );
  const t = (zh: string, en: string) => pickText(resolvedLocale, zh, en);
  const layoutOptions = useMemo(
    () =>
      availableLayouts.map((item) => ({
        value: item.id,
        label:
          item.id === "ansi-87"
            ? t("ANSI 87 键 (TKL)", "ANSI 87-Key (TKL)")
            : item.name,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- t 由 resolvedLocale 决定，显式依赖 locale 避免闭包缓存旧文案
    [availableLayouts, resolvedLocale],
  );

  const handleOpenBindingResult = useCallback(
    async (result: GlobalSearchBindingResult) => {
      const ok = await flushPendingSave();
      if (!ok) return;
      await handleSelectApp(result.appFile);
      setActiveTab("workbench");
      setActiveMods(normalizeModifiers(result.mods));
      setSelectedCode(result.code);
      setSearchQuery("");
    },
    [flushPendingSave, handleSelectApp],
  );

  const handleOpenAppResult = useCallback(
    async (result: GlobalSearchAppResult) => {
      const ok = await flushPendingSave();
      if (!ok) return;
      await handleSelectApp(result.fileName);
      setActiveTab("workbench");
    },
    [flushPendingSave, handleSelectApp],
  );

  const handleOpenSetting = useCallback((id: string) => {
    const item = findSettingsCatalogItem(id);
    if (!item) return;
    setActiveTab("settings");
    setGlobalSearchSection(item.section);
    setHighlightedSettingId(null);
    window.setTimeout(() => setHighlightedSettingId(id), 0);
  }, []);

  const handleRunCommand = useCallback(
    (id: string) => {
      switch (id) {
        case "command.newApp":
          setActiveTab("workbench");
          setSearchQuery("");
          setIsCreatingApp(true);
          break;
        case "command.exportImage":
          setExportImageOpen(true);
          break;
        case "command.copyInlineAll":
          void handleCopyCodeBlock("inline", false);
          break;
        case "command.copyInlineCurrent":
          void handleCopyCodeBlock("inline", true);
          break;
        case "command.toggleTheme":
          setThemePrefs((prev) => ({
            ...prev,
            variant: prev.variant === "light" ? "dark" : "light",
          }));
          break;
        case "command.toggleLocale":
          handleUpdateDeviceSettings({
            locale: resolvedLocale === "en" ? "zh" : "en",
          });
          break;
        case "command.importKle":
          setActiveTab("workbench");
          setKleImportOpen(true);
          break;
        case "command.checkUpdate":
          setActiveTab("about");
          break;
        default:
          break;
      }
    },
    [handleCopyCodeBlock, handleUpdateDeviceSettings, resolvedLocale],
  );

  const handleOpenPage = useCallback((id: string) => {
    if (id === "page.workbench") {
      setActiveTab("workbench");
      return;
    }
    if (id === "page.about") {
      setActiveTab("about");
      return;
    }
    const section = id.replace("page.settings.", "") as SettingsSection;
    if (
      section === "appearance" ||
      section === "data" ||
      section === "fonts" ||
      section === "shortcuts"
    ) {
      setGlobalSearchSection(section);
      setHighlightedSettingId(null);
      setActiveTab("settings");
    }
  }, []);

  const isInteractionDisabled = !keymap || Boolean(loadError);

  const keyboardStageToolbar = useMemo(
    () => (
      <QuietTooltip
        label={pickText(
          resolvedLocale,
          "显示完整键盘配列（包含未绑定的功能键、导航与方向键区）",
          "Show the full keyboard layout including unused function, nav, and arrow keys",
        )}
      >
        <span className="flex items-center gap-1.5">
          <span className="qp-keyboard-toolbar-label">
            {pickText(resolvedLocale, "全配列", "Full layout")}
          </span>
          <QuietSwitch
            checked={!deviceSettings.compactMode}
            disabled={isInteractionDisabled}
            label={pickText(resolvedLocale, "全配列", "Full layout")}
            onChange={(next) =>
              handleUpdateDeviceSettings({ compactMode: !next })
            }
          />
        </span>
      </QuietTooltip>
    ),
    [
      resolvedLocale,
      deviceSettings.compactMode,
      isInteractionDisabled,
      handleUpdateDeviceSettings,
    ],
  );

  return (
    <LocaleContext.Provider value={resolvedLocale}>
    <div
      className="mkn-root flex h-screen min-h-[600px] flex-col overflow-hidden"
      data-theme={themePrefs.variant}
    >
      {titleBar}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Navigation Rail (84px, 60px on narrow windows) */}
        <nav
          className="qp-nav-rail"
          aria-label={t("主导航", "Main navigation")}
        >
          <QuietTooltip
            label={t("打开全局搜索 (Ctrl+K)", "Open global search (Ctrl+K)")}
            actionId="app.globalSearch"
          >
            <button
              type="button"
              aria-label={t("打开全局搜索", "Open global search")}
              onClick={openGlobalSearch}
              className="qp-nav-btn"
            >
              <Search size={18} aria-hidden="true" />
              <span>{t("搜索", "Search")}</span>
            </button>
          </QuietTooltip>

          <QuietTooltip
            label={t("键盘工作台", "Keyboard workbench")}
            actionId="app.openWorkbench"
          >
            <button
              type="button"
              aria-current={activeTab === "workbench" ? "page" : undefined}
              onClick={() => setActiveTab("workbench")}
              className={`qp-nav-btn ${
                activeTab === "workbench" ? "qp-nav-btn-active" : ""
              }`}
            >
              <Keyboard size={18} aria-hidden="true" />
              <span>{t("工作台", "Workbench")}</span>
            </button>
          </QuietTooltip>

          <QuietTooltip label={t("设置与主题", "Settings & Theme")} actionId="app.openSettings">
            <button
              type="button"
              aria-current={activeTab === "settings" ? "page" : undefined}
              onClick={() => setActiveTab("settings")}
              className={`qp-nav-btn ${
                activeTab === "settings" ? "qp-nav-btn-active" : ""
              }`}
            >
              <Settings size={18} aria-hidden="true" />
              <span>{t("设置", "Settings")}</span>
            </button>
          </QuietTooltip>

          <QuietTooltip label={t("关于与更新", "About & Updates")}>
            <button
              type="button"
              aria-current={activeTab === "about" ? "page" : undefined}
              onClick={() => setActiveTab("about")}
              className={`qp-nav-btn ${
                activeTab === "about" ? "qp-nav-btn-active" : ""
              }`}
            >
              <Info size={18} aria-hidden="true" />
              <span>{t("关于", "About")}</span>
            </button>
          </QuietTooltip>

          <div className="mt-auto">
            <QuietTooltip
              label={
                themePrefs.variant === "light"
                  ? t("切换到深色模式", "Switch to dark mode")
                  : t("切换到浅色模式", "Switch to light mode")
              }
              actionId="app.toggleTheme"
            >
              <button
                type="button"
                aria-label={t("切换浅色或深色外观", "Toggle light or dark appearance")}
                onClick={() =>
                  handleChangeVariant(
                    themePrefs.variant === "light" ? "dark" : "light",
                  )
                }
                className="qp-nav-btn"
              >
                {themePrefs.variant === "light" ? (
                  <Moon size={16} aria-hidden="true" />
                ) : (
                  <Sun size={16} aria-hidden="true" />
                )}
                <span>
                  {themePrefs.variant === "light"
                    ? t("深色", "Dark")
                    : t("浅色", "Light")}
                </span>
              </button>
            </QuietTooltip>
          </div>
        </nav>

        {activeTab === "workbench" ? (
          <>
            {/* Center Adaptive Workbench Column */}
            <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden px-5 py-4">
              <TopBar
                apps={apps}
                currentAppFile={currentAppFile}
                searchQuery={searchQuery}
                searchMatches={searchMatches}
                searchDisabled={isInteractionDisabled}
                searchInputRef={searchInputRef}
                isCreating={isCreatingApp}
                canRenameApp={typeof storage.rename === "function"}
                canDuplicateApp={true}
                canDeleteApp={typeof storage.remove === "function"}
                canCopyCodeBlock={Boolean(keymap)}
                onToggleCreating={setIsCreatingApp}
                onSelectApp={(name) => void handleSelectApp(name)}
                onCreateApp={handleCreateApp}
                onRenameApp={handleRenameApp}
                onDuplicateApp={handleDuplicateApp}
                onDeleteApp={handleDeleteApp}
                onCopyCodeBlock={handleCopyCodeBlock}
                onOpenExportImage={() => setExportImageOpen(true)}
                onOpenGlobalSearch={openGlobalSearch}
                onSearchQueryChange={setSearchQuery}
                onSelectSearchMatch={handleSelectSearchMatch}
              />

              {loadError ? (
                <div role="alert" className="qp-alert qp-alert-danger">
                  <span className="min-w-0 flex-1">{loadError}</span>
                  {currentAppFile ? (
                    <QuietButton
                      size="sm"
                      variant="secondary"
                      onClick={() => void loadAppFile(currentAppFile)}
                    >
                      {t("重新读取", "Reload")}
                    </QuietButton>
                  ) : null}
                </div>
              ) : null}

              {conflictMessage ? (
                <div role="alert" className="qp-alert qp-alert-warning">
                  <span className="min-w-0 flex-1">{conflictMessage}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <QuietButton
                      size="sm"
                      variant="secondary"
                      onClick={() => void handleResolveConflictReload()}
                    >
                      {t("重新载入", "Reload")}
                    </QuietButton>
                    <QuietButton
                      size="sm"
                      variant="primary"
                      onClick={() => void handleResolveConflictOverwrite()}
                    >
                      {t("覆盖保存", "Overwrite")}
                    </QuietButton>
                  </div>
                </div>
              ) : null}

              {saveError ? (
                <div role="alert" className="qp-alert qp-alert-danger">
                  <span className="min-w-0 flex-1">{saveError}</span>
                  <QuietButton
                    size="sm"
                    variant="danger"
                    onClick={() => void handleRetrySave()}
                  >
                    {t("重试保存", "Retry Save")}
                  </QuietButton>
                </div>
              ) : null}

              {copyNotice ? (
                <div
                  role="status"
                  className={`qp-alert ${
                    copyNotice.tone === "danger"
                      ? "qp-alert-danger"
                      : copyNotice.tone === "warning"
                        ? "qp-alert-warning"
                        : ""
                  }`}
                  style={
                    copyNotice.tone === "ready"
                      ? {
                          borderColor: "var(--qp-status-ready)",
                          backgroundColor: "var(--qp-status-ready-bg)",
                          color: "var(--qp-status-ready)",
                        }
                      : undefined
                  }
                >
                  <span className="min-w-0 flex-1">{copyNotice.message}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <QuietButton
                      size="sm"
                      variant="ghost"
                      onClick={() => setCopyNotice(null)}
                    >
                      {t("关闭", "Close")}
                    </QuietButton>
                  </div>
                </div>
              ) : null}

              {resolvedLayout.fallbackWarning ? (
                <div role="alert" className="qp-alert qp-alert-warning">
                  <span className="min-w-0 flex-1">
                    {resolvedLayout.fallbackWarning}
                  </span>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <ModifierBar
                    activeMods={activeMods}
                    allBindings={keymap?.bindings ?? []}
                    customModifiers={keymap ? collectCustomModifiers(keymap) : []}
                    categoryColors={keymap?.categoryColors}
                    themeVariant={themePrefs.variant}
                    layout={layout}
                    onToggleMod={handleToggleMod}
                    onSelectLayer={(mods) =>
                      setActiveMods(normalizeModifiers(mods))
                    }
                    onClearMods={() => setActiveMods([])}
                    onAddCustomModifier={handleAddCustomModifier}
                    onRemoveCustomModifier={handleRemoveCustomModifier}
                    disabled={isInteractionDisabled}
                  />
                </div>
                {keymap ? (
                  <div className="shrink-0">
                    <QuietSelect
                      className="qp-layout-select"
                      ariaLabel={t("切换键盘配列", "Switch keyboard layout")}
                      disabled={isInteractionDisabled}
                      value={
                        layoutOptions.some((o) => o.value === keymap.layout)
                          ? keymap.layout
                          : "ansi-87"
                      }
                      options={layoutOptions}
                      onChange={handleSwitchLayout}
                      footerSlot={
                        <QuietButton
                          size="sm"
                          variant="ghost"
                          disabled={isInteractionDisabled}
                          onClick={() => setKleImportOpen(true)}
                          className="w-full justify-start"
                        >
                          {t("导入 KLE", "Import KLE")}
                        </QuietButton>
                      }
                    />
                  </div>
                ) : null}
              </div>

              {keymap ? (
                <>
                  <KeyboardView
                    layout={layout}
                    activeMods={activeMods}
                    layerBindings={layerBindings}
                    selectedCode={selectedCode}
                    searchMatches={searchMatches}
                    onSelectKey={setSelectedCode}
                    disabled={isInteractionDisabled}
                    fourCharMode={deviceSettings.fourCharMode}
                    categoryColors={keymap.categoryColors}
                    showCategoryColors
                    compactMode={deviceSettings.compactMode}
                    showSubLabels={deviceSettings.showSubLabels}
                    themeVariant={themePrefs.variant}
                    stageToolbar={keyboardStageToolbar}
                  />

                  <LayerOverviewPanel
                    layout={layout}
                    activeMods={activeMods}
                    layerBindings={layerBindings}
                    selectedCode={selectedCode}
                    compactList={deviceSettings.compactList}
                    listColumns={deviceSettings.listColumns}
                    categoryColors={keymap.categoryColors}
                    themeVariant={themePrefs.variant}
                    onSelectKey={setSelectedCode}
                  />
                </>
              ) : (
                <div className="qp-panel qp-caption flex flex-1 items-center justify-center p-8">
                  {loadError
                    ? t(
                        "当前文件已损坏，请修复文件或切换到其他软件",
                        "This file is corrupted. Fix it or switch to another app.",
                      )
                    : t(
                        "暂无可显示的软件，点击上方「新建软件」开始记录快捷键",
                        "No apps yet. Click \"New App\" above to start recording shortcuts.",
                      )}
                </div>
              )}
            </main>

            {/* Fixed Right Binding Inspector Rail (300px, 256px on narrow windows) */}
            <BindingSidebar
              selectedKey={selectedKey}
              activeMods={activeMods}
              binding={selectedBinding}
              saveStatus={saveStatus}
              disabled={isInteractionDisabled}
              categoryColors={keymap?.categoryColors}
              themeVariant={themePrefs.variant}
              onChangeCategoryColor={handleChangeCategoryColor}
              onChangeBinding={handleChangeBinding}
              onDeleteBinding={handleDeleteBinding}
            />
          </>
        ) : activeTab === "settings" ? (
          <div className="flex min-w-0 flex-1 flex-col overflow-y-auto p-5">
            <Suspense fallback={null}>
              <LazySettingsView
                themePrefs={themePrefs}
                onChangeVariant={handleChangeVariant}
                onChangeScheme={handleChangeScheme}
                dataDir={dataDir}
                canChooseDataDir={typeof storage.chooseDataDir === "function"}
                canResetDataDir={typeof storage.resetDataDir === "function"}
                onChooseDataDir={() => void handleChooseDataDir()}
                onResetDataDir={() => void handleResetDataDir()}
                deviceSettings={deviceSettings}
                onChangeDeviceSettings={handleUpdateDeviceSettings}
                onResetDeviceSettings={handleResetDeviceSettings}
                listSystemFonts={listSystemFonts}
                activeSection={globalSearchSection}
                onSectionChange={setGlobalSearchSection}
                highlightedSettingId={highlightedSettingId}
              />
            </Suspense>
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col overflow-y-auto p-5">
            <Suspense fallback={null}>
              <LazyAboutView onCheckUpdate={onCheckUpdate} installer={installer} />
            </Suspense>
          </div>
        )}
      </div>

      {kleImportOpen ? (
        <Suspense fallback={null}>
          <LazyKleImportModal
          busy={kleImportBusy}
          onClose={() => setKleImportOpen(false)}
          onSaveLayout={async (importedLayout, applyToCurrent) => {
            setKleImportBusy(true);
            try {
              if (saveCustomLayout) {
                await saveCustomLayout(importedLayout);
              }
              setCustomLayouts((prev) => ({
                ...prev,
                [importedLayout.id]: importedLayout,
              }));
              setCorruptedLayoutErrors((prev) => {
                const next = { ...prev };
                delete next[importedLayout.id];
                return next;
              });
              if (applyToCurrent && keymap && currentAppFile) {
                const nextKeymap: Keymap = {
                  ...keymap,
                  layout: importedLayout.id,
                };
                setKeymap(nextKeymap);
                scheduleAutoSave(currentAppFile, nextKeymap);
              }
              setKleImportOpen(false);
              setCopyNotice({
                tone: "ready",
                message: `已保存自定义配列「${importedLayout.name}」至 layouts 目录`,
              });
            } catch (error) {
              const detail =
                error instanceof Error ? error.message : String(error);
              setCopyNotice({
                tone: "danger",
                message: `保存 KLE 配列失败：${detail}`,
              });
            } finally {
              setKleImportBusy(false);
            }
          }}
        />
        </Suspense>
      ) : null}

      {exportImageOpen && keymap && currentAppFile ? (
        <Suspense fallback={null}>
          <LazyExportImageModal
          appName={keymap.app}
          currentLayerLabel={formatLayerLabel(activeMods)}
          initialScale={deviceSettings.exportScale}
          initialTheme={deviceSettings.exportTheme}
          busy={exportImageBusy}
          onClose={() => setExportImageOpen(false)}
          onCopyPng={(params: ExportImageParams) => {
            handleUpdateDeviceSettings({
              exportScale: params.scale,
              exportTheme: params.theme,
            });
            setExportImageBusy(true);
            const layers =
              params.scope === "current-only"
                ? [activeMods]
                : collectSortedLayers(keymap);
            const rendered = renderKeymapSvg({
              keymap,
              layout,
              layers,
              compactMode: params.compactMode,
              includeList: params.includeList,
              compactList: deviceSettings.compactList,
              listColumns: deviceSettings.listColumns,
              showNotes: deviceSettings.showNotes,
              fourCharMode: deviceSettings.fourCharMode,
              locale: resolvedLocale,
              theme: params.theme,
              fonts: {
                keyLabel: deviceSettings.keyLabelFont,
                keyAction: deviceSettings.keyActionFont,
                list: deviceSettings.listFont,
              },
              measureTextWidth: getBrowserTextMeasurer(),
            });
            void svgToPngBlob(
              rendered.svg,
              rendered.width,
              rendered.height,
              params.scale,
            )
              .then(async (blob) => {
                const ok = await copyPngBlobToClipboard(blob);
                setExportImageOpen(false);
                if (ok) {
                  setCopyNotice({
                    tone: "ready",
                    message: `已复制图片到剪贴板（${rendered.layerCount} 层 · ${params.scale}x）`,
                  });
                } else {
                  setCopyNotice({
                    tone: "warning",
                    message:
                      "当前环境不支持剪贴板图片写入，请点击「导出图片 → 导出 PNG」保存文件。",
                  });
                }
              })
              .catch((error) => {
                const detail =
                  error instanceof Error ? error.message : String(error);
                setCopyNotice({
                  tone: "danger",
                  message: `复制图片失败：${detail}`,
                });
              })
              .finally(() => setExportImageBusy(false));
          }}
          onExportPng={(params: ExportImageParams) => {
            handleUpdateDeviceSettings({
              exportScale: params.scale,
              exportTheme: params.theme,
            });
            setExportImageBusy(true);
            const layers =
              params.scope === "current-only"
                ? [activeMods]
                : collectSortedLayers(keymap);
            const rendered = renderKeymapSvg({
              keymap,
              layout,
              layers,
              compactMode: params.compactMode,
              includeList: params.includeList,
              compactList: deviceSettings.compactList,
              listColumns: deviceSettings.listColumns,
              showNotes: deviceSettings.showNotes,
              fourCharMode: deviceSettings.fourCharMode,
              locale: resolvedLocale,
              theme: params.theme,
              fonts: {
                keyLabel: deviceSettings.keyLabelFont,
                keyAction: deviceSettings.keyActionFont,
                list: deviceSettings.listFont,
              },
              measureTextWidth: getBrowserTextMeasurer(),
            });
            void svgToPngBlob(
              rendered.svg,
              rendered.width,
              rendered.height,
              params.scale,
            )
              .then(async (blob) => {
                const bytes = await blobToUint8Array(blob);
                const fileStem = `${currentAppFile}-${params.scale}x`;
                if (exportPngToFile) {
                  const savedPath = await exportPngToFile(fileStem, bytes);
                  if (savedPath) {
                    setExportImageOpen(false);
                    setCopyNotice({
                      tone: "ready",
                      message: `已导出 PNG 图片至：${savedPath}`,
                    });
                  }
                  return;
                }
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `${fileStem}.png`;
                a.click();
                URL.revokeObjectURL(url);
                setExportImageOpen(false);
                setCopyNotice({
                  tone: "ready",
                  message: `已触发下载 ${fileStem}.png`,
                });
              })
              .catch((error) => {
                const detail =
                  error instanceof Error ? error.message : String(error);
                setCopyNotice({
                  tone: "danger",
                  message: `导出 PNG 失败：${detail}`,
                });
              })
              .finally(() => setExportImageBusy(false));
          }}
          onExportSvg={(params: ExportImageParams) => {
            handleUpdateDeviceSettings({
              exportScale: params.scale,
              exportTheme: params.theme,
            });
            setExportImageBusy(true);
            const layers =
              params.scope === "current-only"
                ? [activeMods]
                : collectSortedLayers(keymap);
            const rendered = renderKeymapSvg({
              keymap,
              layout,
              layers,
              compactMode: params.compactMode,
              includeList: params.includeList,
              compactList: deviceSettings.compactList,
              listColumns: deviceSettings.listColumns,
              showNotes: deviceSettings.showNotes,
              fourCharMode: deviceSettings.fourCharMode,
              locale: resolvedLocale,
              theme: params.theme,
              fonts: {
                keyLabel: deviceSettings.keyLabelFont,
                keyAction: deviceSettings.keyActionFont,
                list: deviceSettings.listFont,
              },
              measureTextWidth: getBrowserTextMeasurer(),
            });
            void (async () => {
              if (exportSvgToFile) {
                const savedPath = await exportSvgToFile(
                  currentAppFile,
                  rendered.svg,
                );
                if (savedPath) {
                  setExportImageOpen(false);
                  setCopyNotice({
                    tone: "ready",
                    message: `已导出 SVG 矢量图至：${savedPath}`,
                  });
                }
                return;
              }
              const blob = new Blob([rendered.svg], {
                type: "image/svg+xml;charset=utf-8",
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `${currentAppFile}.svg`;
              a.click();
              URL.revokeObjectURL(url);
              setExportImageOpen(false);
              setCopyNotice({
                tone: "ready",
                message: `已触发下载 ${currentAppFile}.svg`,
              });
            })()
              .catch((error) => {
                const detail =
                  error instanceof Error ? error.message : String(error);
                setCopyNotice({
                  tone: "danger",
                  message: `导出 SVG 失败：${detail}`,
                });
              })
              .finally(() => setExportImageBusy(false));
          }}
        />
        </Suspense>
      ) : null}

      {globalSearchOpen ? (
        <Suspense fallback={null}>
          <LazyGlobalSearchModal
            open={globalSearchOpen}
            onClose={() => setGlobalSearchOpen(false)}
            index={globalSearchIndexRef.current}
            layoutsById={customLayouts}
            onOpenBinding={(result) => void handleOpenBindingResult(result)}
            onOpenApp={(result) => void handleOpenAppResult(result)}
            onOpenSetting={handleOpenSetting}
            onRunCommand={handleRunCommand}
            onOpenPage={handleOpenPage}
          />
        </Suspense>
      ) : null}

    </div>
    </LocaleContext.Provider>
  );
}
