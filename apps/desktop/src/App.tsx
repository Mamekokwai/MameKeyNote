import { useCallback, useMemo, useRef } from "react";
import type { Keymap } from "@mamekeynote/core";
import { AppShell } from "@mamekeynote/ui";
import { TitleBar } from "./app/TitleBar.js";
import { BrowserFallbackStorage } from "./platform/browserFallbackStorage.js";
import {
  deleteCustomLayoutDesktop,
  listSystemFontsDesktop,
  loadCustomLayoutsDesktop,
  saveCustomLayoutDesktop,
} from "./platform/layoutService.js";
import {
  exportKeymapToArbitraryPathDesktop,
  exportPngFileDesktop,
  exportSvgFileDesktop,
  resolveObsidianPathDesktop,
  saveToPickedVaultDirDesktop,
} from "./platform/obsidianPathService.js";
import { isTauriRuntime, TauriStorage } from "./platform/tauriStorage.js";
import { desktopUpdateInstaller } from "./platform/updateService.js";
import { registerCloseGuard } from "./platform/windowService.js";

export function App() {
  const autoMergeHandlerRef = useRef<
    ((fileName: string, merged: Keymap) => void) | undefined
  >(undefined);

  const storage = useMemo(
    () =>
      isTauriRuntime()
        ? new TauriStorage({
            onAutoMerged: (fileName, merged) => {
              autoMergeHandlerRef.current?.(fileName, merged);
            },
          })
        : new BrowserFallbackStorage(),
    [],
  );

  const flushRef = useRef<(() => Promise<boolean>) | undefined>(undefined);

  const handleRegisterBeforeClose = useCallback(
    (flush: () => Promise<boolean>) => {
      flushRef.current = flush;
      const cleanup = registerCloseGuard(flush);
      return () => {
        flushRef.current = undefined;
        if (cleanup) cleanup();
      };
    },
    [],
  );

  const handleRegisterAutoMerged = useCallback(
    (handler: (fileName: string, merged: Keymap) => void) => {
      autoMergeHandlerRef.current = handler;
      return () => {
        autoMergeHandlerRef.current = undefined;
      };
    },
    [],
  );

  const handleTitleBarClose = useCallback(async () => {
    if (!flushRef.current) return true;
    return flushRef.current();
  }, []);

  return (
    <AppShell
      storage={storage}
      titleBar={<TitleBar onBeforeClose={handleTitleBarClose} />}
      resolveObsidianPath={resolveObsidianPathDesktop}
      saveToPickedVaultDir={saveToPickedVaultDirDesktop}
      exportKeymapToFile={exportKeymapToArbitraryPathDesktop}
      exportPngToFile={exportPngFileDesktop}
      exportSvgToFile={exportSvgFileDesktop}
      loadCustomLayouts={loadCustomLayoutsDesktop}
      saveCustomLayout={saveCustomLayoutDesktop}
      deleteCustomLayout={deleteCustomLayoutDesktop}
      listSystemFonts={listSystemFontsDesktop}
      installer={desktopUpdateInstaller}
      onRegisterBeforeClose={handleRegisterBeforeClose}
      onRegisterAutoMerged={handleRegisterAutoMerged}
    />
  );
}
