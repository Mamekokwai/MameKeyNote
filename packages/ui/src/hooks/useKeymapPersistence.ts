import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import {
  StorageConflictError,
  type GlobalSearchIndex,
  type Keymap,
  type Storage,
} from "@mamekeynote/core";
import type { SaveStatus } from "../components/TopBar.js";
import type { AppNotice } from "./useImageExportActions.js";

export interface PendingSave {
  fileName: string;
  keymap: Keymap;
}

export interface UseKeymapPersistenceOptions {
  storage: Storage;
  autoSaveDelayMs: number;
  globalSearchIndexRef: RefObject<GlobalSearchIndex | null>;
  onResetSelection: () => void;
  onNotice: (notice: AppNotice) => void;
  onRegisterBeforeClose?: (
    flush: () => Promise<boolean>,
  ) => (() => void) | void;
  onRegisterAutoMerged?: (
    handler: (fileName: string, merged: Keymap) => void,
  ) => (() => void) | void;
}

export function useKeymapPersistence({
  storage,
  autoSaveDelayMs,
  globalSearchIndexRef,
  onResetSelection,
  onNotice,
  onRegisterBeforeClose,
  onRegisterAutoMerged,
}: UseKeymapPersistenceOptions) {
  const [apps, setApps] = useState<string[]>([]);
  const [currentAppFile, setCurrentAppFile] = useState<string | null>(null);
  const [keymap, setKeymap] = useState<Keymap | null>(null);
  const [dataDir, setDataDir] = useState<string | null>(null);

  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);

  const pendingSaveRef = useRef<PendingSave | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const inFlightSaveRef = useRef<Promise<boolean> | null>(null);
  const isCorruptedRef = useRef(false);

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
    [globalSearchIndexRef, storage],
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
      onResetSelection();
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
    [clearDebounceTimer, globalSearchIndexRef, onResetSelection, storage],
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
  }, [globalSearchIndexRef, loadAppFile, storage]);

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
        onNotice({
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
  }, [currentAppFile, onNotice, onRegisterAutoMerged]);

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

  return {
    apps,
    setApps,
    currentAppFile,
    setCurrentAppFile,
    keymap,
    setKeymap,
    dataDir,
    setDataDir,
    saveStatus,
    setSaveStatus,
    loadError,
    setLoadError,
    saveError,
    setSaveError,
    conflictMessage,
    setConflictMessage,
    pendingSaveRef,
    isCorruptedRef,
    clearDebounceTimer,
    flushPendingSave,
    scheduleAutoSave,
    loadAppFile,
    refreshDirectoryAndApps,
    handleResolveConflictReload,
    handleResolveConflictOverwrite,
    handleRetrySave,
  };
}
