import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Keymap } from "@mamekeynote/core";
import {
  AppShell,
  ReleaseNotesModal,
  type AboutDiagnosticsContext,
  type PortableStatus,
} from "@mamekeynote/ui";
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
import {
  dismissPortableMigrationDesktop,
  getPortableStatusDesktop,
  migrateSystemDataToPortableDesktop,
} from "./platform/portableService.js";
import { desktopReferenceController } from "./platform/referenceService.js";
import { isTauriRuntime, TauriStorage } from "./platform/tauriStorage.js";
import { desktopUpdateInstaller } from "./platform/updateService.js";
import {
  getRuntimeDiagnosticsDesktop,
  openDataDirDesktop,
  openExternalUrlDesktop,
  registerCloseGuard,
} from "./platform/windowService.js";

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

  const [portableStatus, setPortableStatus] = useState<PortableStatus | null>(
    null,
  );
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false);
  const [enterReferenceSignal, setEnterReferenceSignal] = useState(0);
  const [diagnosticsContext, setDiagnosticsContext] =
    useState<AboutDiagnosticsContext>({});

  useEffect(() => {
    let active = true;
    void getRuntimeDiagnosticsDesktop().then((info) => {
      if (active && info) {
        setDiagnosticsContext(info);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void getPortableStatusDesktop().then((status) => {
      if (active && status) {
        setPortableStatus(status);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleMigratePortableData = useCallback(async () => {
    const res = await migrateSystemDataToPortableDesktop();
    setPortableStatus((prev) =>
      prev ? { ...prev, canMigrateFromSystem: false } : prev,
    );
    return res;
  }, []);

  const handleDismissPortableMigration = useCallback(async () => {
    await dismissPortableMigrationDesktop();
    setPortableStatus((prev) =>
      prev ? { ...prev, canMigrateFromSystem: false } : prev,
    );
  }, []);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    const handleExternalLinkClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target !== "_blank") return;
      const href = anchor.href;
      if (!href.startsWith("https://")) return;
      event.preventDefault();
      void openExternalUrlDesktop(href);
    };
    document.addEventListener("click", handleExternalLinkClick);
    return () => {
      document.removeEventListener("click", handleExternalLinkClick);
    };
  }, []);

  const handleTitleBarClose = useCallback(async () => {
    if (!flushRef.current) return true;
    return flushRef.current();
  }, []);

  return (
    <>
      <AppShell
        storage={storage}
        titleBar={
          <TitleBar
            onBeforeClose={handleTitleBarClose}
            onOpenReleaseNotes={() => setReleaseNotesOpen(true)}
            onEnterReferenceMode={() => setEnterReferenceSignal((n) => n + 1)}
          />
        }
        referenceController={desktopReferenceController}
        enterReferenceSignal={enterReferenceSignal}
        showOnboardingOnFirstRun={isTauriRuntime()}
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
        portableStatus={portableStatus}
        onMigratePortableData={handleMigratePortableData}
        onDismissPortableMigration={handleDismissPortableMigration}
        onOpenExternalUrl={openExternalUrlDesktop}
        onOpenDataDir={openDataDirDesktop}
        diagnosticsContext={diagnosticsContext}
        onRegisterBeforeClose={handleRegisterBeforeClose}
        onRegisterAutoMerged={handleRegisterAutoMerged}
      />
      <ReleaseNotesModal
        open={releaseNotesOpen}
        onClose={() => setReleaseNotesOpen(false)}
        onOpenExternalUrl={openExternalUrlDesktop}
      />
    </>
  );
}
