import { useCallback, useMemo, useRef } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { AppShell } from "@mamekeynote/ui";
import { BrowserFallbackStorage } from "./storage/browserFallbackStorage.js";
import { isTauriRuntime, TauriStorage } from "./storage/tauriStorage.js";

export function App() {
  const storage = useMemo(
    () => (isTauriRuntime() ? new TauriStorage() : new BrowserFallbackStorage()),
    [],
  );

  const isClosingRef = useRef(false);

  const handleRegisterBeforeClose = useCallback(
    (flush: () => Promise<boolean>) => {
      if (!isTauriRuntime()) {
        return;
      }

      const appWindow = getCurrentWindow();
      let disposed = false;
      let unlisten: (() => void) | null = null;

      void appWindow
        .onCloseRequested(async (event) => {
          if (isClosingRef.current) {
            return;
          }
          event.preventDefault();
          const savedOk = await flush();
          if (savedOk) {
            isClosingRef.current = true;
            await appWindow.destroy();
          }
        })
        .then((fn) => {
          if (disposed) {
            fn();
          } else {
            unlisten = fn;
          }
        });

      return () => {
        disposed = true;
        if (unlisten) {
          unlisten();
        }
      };
    },
    [],
  );

  return (
    <AppShell
      storage={storage}
      onRegisterBeforeClose={handleRegisterBeforeClose}
    />
  );
}
