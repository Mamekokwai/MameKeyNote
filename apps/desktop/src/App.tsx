import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Keymap } from "@mamekeynote/core";
import {
  AppShell,
  checkForAppUpdate,
  loadDeviceSettings,
  loadUpdateConfig,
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
  drainKeypressCountsDesktop,
  setKeypressTrackingDesktop,
} from "./platform/keypressStatsService.js";
import {
  dismissPortableMigrationDesktop,
  getPortableStatusDesktop,
  migrateSystemDataToPortableDesktop,
} from "./platform/portableService.js";
import { desktopReferenceController } from "./platform/referenceService.js";
import { isTauriRuntime, TauriStorage } from "./platform/tauriStorage.js";
import {
  desktopUpdateInstaller,
  installPreparedUpdateDesktop,
  prepareUpdateInstallerDesktop,
  type PreparedUpdateTarget,
} from "./platform/updateService.js";
import {
  getAutostartStatusDesktop,
  getRuntimeDiagnosticsDesktop,
  hideWindowToTrayDesktop,
  openDataDirDesktop,
  openExternalUrlDesktop,
  quitApplicationDesktop,
  registerCloseRequestHandler,
  setAutostartConfigDesktop,
  setEditorWindowShadowDesktop,
} from "./platform/windowService.js";

export function App() {
  const autoMergeHandlerRef = useRef<
    ((fileName: string, merged: Keymap) => void) | undefined
  >(undefined);

  const desktopKeypressTracker = useMemo(
    () =>
      isTauriRuntime()
        ? {
            setEnabled: setKeypressTrackingDesktop,
            drainCounts: drainKeypressCountsDesktop,
          }
        : undefined,
    [],
  );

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
  const [closeRequestSignal, setCloseRequestSignal] = useState(0);

  const autostartBridge = useMemo(
    () =>
      isTauriRuntime()
        ? {
            getStatus: getAutostartStatusDesktop,
            setConfig: setAutostartConfigDesktop,
          }
        : undefined,
    [],
  );

  const handleRequestClose = useCallback(() => {
    setCloseRequestSignal((n) => n + 1);
  }, []);

  const handleRegisterBeforeClose = useCallback(
    (flush: () => Promise<boolean>) => {
      flushRef.current = flush;
      const cleanup = registerCloseRequestHandler(handleRequestClose);
      return () => {
        flushRef.current = undefined;
        if (cleanup) cleanup();
      };
    },
    [handleRequestClose],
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
  const [readyUpdate, setReadyUpdate] = useState<PreparedUpdateTarget | null>(
    null,
  );
  const [installingReadyUpdate, setInstallingReadyUpdate] = useState(false);

  // 桌面端启动时后台静默检查并下载新版本（可在「设置 → 界面」关闭，默认开启）
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const settings = loadDeviceSettings();
          if (!settings.autoCheckUpdates) return;
          const result = await checkForAppUpdate(loadUpdateConfig());
          if (cancelled || result.status !== "available") return;
          if (!result.downloadUrl || !result.installerFileName || !result.latestVersion) {
            return;
          }
          await prepareUpdateInstallerDesktop({
            url: result.downloadUrl,
            fallbackUrl: result.fallbackUrl,
            sha256: result.sha256 ?? "",
            fileName: result.installerFileName,
          });
          if (!cancelled) {
            setReadyUpdate({
              version: result.latestVersion,
              url: result.downloadUrl,
              fallbackUrl: result.fallbackUrl,
              sha256: result.sha256 ?? "",
              fileName: result.installerFileName,
            });
          }
        } catch {
          // 后台静默更新失败不打扰用户
        }
      })();
    }, 1800);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const handleInstallReadyUpdate = useCallback(() => {
    if (!readyUpdate || installingReadyUpdate) return;
    setInstallingReadyUpdate(true);
    void (async () => {
      try {
        if (flushRef.current) {
          const ok = await flushRef.current();
          if (!ok) {
            setInstallingReadyUpdate(false);
            return;
          }
        }
        await installPreparedUpdateDesktop(readyUpdate);
      } catch {
        setInstallingReadyUpdate(false);
      }
    })();
  }, [installingReadyUpdate, readyUpdate]);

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
            onRequestClose={handleRequestClose}
            onOpenReleaseNotes={() => setReleaseNotesOpen(true)}
            onEnterReferenceMode={() => setEnterReferenceSignal((n) => n + 1)}
            readyUpdate={
              readyUpdate
                ? {
                    version: readyUpdate.version,
                    installing: installingReadyUpdate,
                  }
                : null
            }
            onInstallReadyUpdate={handleInstallReadyUpdate}
          />
        }
        referenceController={desktopReferenceController}
        keypressTracker={desktopKeypressTracker}
        enterReferenceSignal={enterReferenceSignal}
        closeRequestSignal={closeRequestSignal}
        onHideToTray={isTauriRuntime() ? hideWindowToTrayDesktop : undefined}
        onQuitApp={isTauriRuntime() ? quitApplicationDesktop : undefined}
        autostartBridge={autostartBridge}
        onSetEditorWindowShadow={
          isTauriRuntime() ? setEditorWindowShadowDesktop : undefined
        }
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
