import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import {
  StorageConflictError,
  type GlobalSearchIndex,
  type Keymap,
  type Storage,
} from "@mamekeynote/core";
import type { SaveStatus } from "../components/TopBar.js";
import { pickText } from "../i18n/index.js";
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
  /** 错误文案语言；默认 `"zh"`，保持中文措辞以兼容既有单测断言。 */
  locale?: "zh" | "en";
}

export function useKeymapPersistence({
  storage,
  autoSaveDelayMs,
  globalSearchIndexRef,
  onResetSelection,
  onNotice,
  onRegisterBeforeClose,
  onRegisterAutoMerged,
  locale = "zh",
}: UseKeymapPersistenceOptions) {
  const [apps, setApps] = useState<string[]>([]);
  const [currentAppFile, setCurrentAppFile] = useState<string | null>(null);
  const [keymap, setKeymap] = useState<Keymap | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [dataDir, setDataDir] = useState<string | null>(null);

  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);

  const pendingSaveRef = useRef<PendingSave | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const inFlightSaveRef = useRef<Promise<boolean> | null>(null);
  const isCorruptedRef = useRef(false);
  // 快速连续切换软件时递增的加载序号：每次 loadAppFile 进入时 ++，
  // await storage.load 返回/抛错后若 seq !== loadSeqRef.current 则直接丢弃过期结果，
  // 彻底消除后一次切换被前一次慢 load 覆盖的乱序竞态。
  const loadSeqRef = useRef(0);

  const t = useCallback(
    (zh: string, en: string) => (locale === "en" ? en : zh),
    [locale],
  );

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
        setSaveError(t(`保存失败：${detail}`, `Save failed: ${detail}`));
        return false;
      }
    },
    [globalSearchIndexRef, storage, t],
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
      const seq = ++loadSeqRef.current;
      setIsLoadingFile(true);
      setCurrentAppFile(fileName);
      onResetSelection();
      setLoadError(null);
      setSaveError(null);
      setConflictMessage(null);
      isCorruptedRef.current = false;

      try {
        const loaded = await storage.load(fileName);
        // 快速连续切换软件时，前一次慢 load 可能在后续切换之后才返回；
        // 序号不匹配则直接丢弃过期结果，避免覆盖最新选择。
        if (seq !== loadSeqRef.current) {
          return;
        }
        setKeymap(loaded);
        setIsLoadingFile(false);
        setSaveStatus("idle");
      } catch (error) {
        if (seq !== loadSeqRef.current) {
          return;
        }
        const detail = error instanceof Error ? error.message : String(error);
        isCorruptedRef.current = true;
        globalSearchIndexRef.current?.markCorrupted(fileName);
        setKeymap(null);
        setIsLoadingFile(false);
        setLoadError(
          t(
            `读取「${fileName}.json」失败，已进入只读保护模式且不会自动覆盖原文件：${detail}`,
            `Failed to load "${fileName}.json": entered read-only protection mode; the original file will not be auto-overwritten. (${detail})`,
          ),
        );
        setSaveStatus("corrupted");
      }
    },
    [clearDebounceTimer, globalSearchIndexRef, onResetSelection, storage, t],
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
      setLoadError(
        t(`无法读取软件列表：${detail}`, `Failed to read software list: ${detail}`),
      );
      setSaveStatus("error");
    }
  }, [globalSearchIndexRef, loadAppFile, storage, t]);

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
          message: pickText(
            locale,
            "检测到外部修改了其他按键，已自动无损合并并保存",
            "External edits to other keys were merged and saved automatically",
          ),
        });
      }
    });
    return () => {
      if (typeof cleanup === "function") {
        cleanup();
      }
    };
  }, [currentAppFile, locale, onNotice, onRegisterAutoMerged]);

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
    isLoadingFile,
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
