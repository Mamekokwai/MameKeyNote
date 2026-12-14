import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createEmptyKeymap,
  findBinding,
  findKeyDef,
  getBindingsForLayer,
  getLayoutOrDefault,
  normalizeModifiers,
  removeBinding,
  searchBindings,
  StorageConflictError,
  upsertBinding,
  validateNewAppName,
  type Keymap,
  type Modifier,
  type SearchMatch,
  type Storage,
} from "@mamekeynote/core";
import { BindingSidebar } from "./BindingSidebar.js";
import { KeyboardView } from "./KeyboardView.js";
import { ModifierBar } from "./ModifierBar.js";
import { SearchPanel } from "./SearchPanel.js";
import { TopBar, type SaveStatus } from "./TopBar.js";

export interface AppShellProps {
  storage: Storage;
  autoSaveDelayMs?: number;
  /**
   * 供宿主壳（如 Tauri 桌面端）注册窗口关闭前的落盘钩子。
   * 返回 true 表示可安全关闭，返回 false 表示保存失败或冲突需阻止关闭。
   */
  onRegisterBeforeClose?: (
    flush: () => Promise<boolean>,
  ) => (() => void) | void;
}

interface PendingSave {
  fileName: string;
  keymap: Keymap;
}

export function AppShell({
  storage,
  autoSaveDelayMs = 400,
  onRegisterBeforeClose,
}: AppShellProps) {
  const [apps, setApps] = useState<string[]>([]);
  const [currentAppFile, setCurrentAppFile] = useState<string | null>(null);
  const [keymap, setKeymap] = useState<Keymap | null>(null);
  const [activeMods, setActiveMods] = useState<Modifier[]>([]);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [dataDir, setDataDir] = useState<string | null>(null);

  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);

  const pendingSaveRef = useRef<PendingSave | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightSaveRef = useRef<Promise<boolean> | null>(null);
  const isCorruptedRef = useRef(false);

  const clearDebounceTimer = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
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
      debounceTimerRef.current = setTimeout(() => {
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
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (pendingSaveRef.current) {
        void flushPendingSave();
        event.preventDefault();
        event.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [flushPendingSave]);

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

  const handleToggleMod = useCallback((mod: Modifier) => {
    setActiveMods((prev) =>
      prev.includes(mod)
        ? prev.filter((item) => item !== mod)
        : normalizeModifiers([...prev, mod]),
    );
  }, []);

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

  const handleDeleteBinding = useCallback(() => {
    if (!keymap || !currentAppFile || !selectedCode || isCorruptedRef.current) {
      return;
    }
    const nextKeymap = removeBinding(keymap, activeMods, selectedCode);
    setKeymap(nextKeymap);
    scheduleAutoSave(currentAppFile, nextKeymap);
  }, [activeMods, currentAppFile, keymap, scheduleAutoSave, selectedCode]);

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

  const layout = useMemo(
    () => getLayoutOrDefault(keymap?.layout ?? "ansi-87"),
    [keymap?.layout],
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

  const isInteractionDisabled = !keymap || Boolean(loadError);

  return (
    <div className="mkn-root flex min-h-screen flex-col gap-3 bg-slate-50 p-4 text-slate-900">
      <TopBar
        apps={apps}
        currentAppFile={currentAppFile}
        saveStatus={saveStatus}
        dataDir={dataDir}
        canChooseDataDir={Boolean(storage.chooseDataDir)}
        canResetDataDir={Boolean(storage.resetDataDir)}
        onSelectApp={(name) => void handleSelectApp(name)}
        onCreateApp={handleCreateApp}
        onChooseDataDir={() => void handleChooseDataDir()}
        onResetDataDir={() => void handleResetDataDir()}
      />

      {loadError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <span>{loadError}</span>
          {currentAppFile ? (
            <button
              type="button"
              onClick={() => void loadAppFile(currentAppFile)}
              className="rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              重新读取
            </button>
          ) : null}
        </div>
      ) : null}

      {conflictMessage ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <span>{conflictMessage}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleResolveConflictReload()}
              className="rounded-lg border border-amber-400 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              重新载入
            </button>
            <button
              type="button"
              onClick={() => void handleResolveConflictOverwrite()}
              className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700"
            >
              覆盖保存
            </button>
          </div>
        </div>
      ) : null}

      {saveError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <span>{saveError}</span>
          <button
            type="button"
            onClick={() => void handleRetrySave()}
            className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700"
          >
            重试保存
          </button>
        </div>
      ) : null}

      <SearchPanel
        query={searchQuery}
        matches={searchMatches}
        onQueryChange={setSearchQuery}
        onSelectMatch={handleSelectSearchMatch}
        disabled={isInteractionDisabled}
      />

      <ModifierBar
        activeMods={activeMods}
        onToggleMod={handleToggleMod}
        onClearMods={() => setActiveMods([])}
        disabled={isInteractionDisabled}
      />

      <main className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="flex flex-col gap-2">
          {keymap ? (
            <>
              <div className="flex items-center justify-between px-1 text-xs text-slate-500">
                <span>
                  软件：<strong className="text-slate-800">{keymap.app}</strong>
                </span>
                <span>
                  配列：{layout.name} · 共 {keymap.bindings.length} 条绑定
                </span>
              </div>
              <KeyboardView
                layout={layout}
                activeMods={activeMods}
                layerBindings={layerBindings}
                selectedCode={selectedCode}
                searchMatches={searchMatches}
                onSelectKey={setSelectedCode}
                disabled={isInteractionDisabled}
              />
            </>
          ) : (
            <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-500">
              {loadError
                ? "当前文件已损坏，请修复文件或切换到其他软件"
                : "暂无可显示的软件，点击上方「+ 新建软件」开始记录快捷键"}
            </div>
          )}
        </section>

        <BindingSidebar
          selectedKey={selectedKey}
          activeMods={activeMods}
          binding={selectedBinding}
          disabled={isInteractionDisabled}
          onChangeBinding={handleChangeBinding}
          onDeleteBinding={handleDeleteBinding}
        />
      </main>
    </div>
  );
}
