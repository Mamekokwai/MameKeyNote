import { useCallback, useMemo, useRef } from "react";
import { AppShell } from "@mamekeynote/ui";
import { TitleBar } from "./app/TitleBar.js";
import { BrowserFallbackStorage } from "./platform/browserFallbackStorage.js";
import { isTauriRuntime, TauriStorage } from "./platform/tauriStorage.js";
import { registerCloseGuard } from "./platform/windowService.js";

export function App() {
  const storage = useMemo(
    () => (isTauriRuntime() ? new TauriStorage() : new BrowserFallbackStorage()),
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

  const handleTitleBarClose = useCallback(async () => {
    if (!flushRef.current) return true;
    return flushRef.current();
  }, []);

  return (
    <AppShell
      storage={storage}
      titleBar={<TitleBar onBeforeClose={handleTitleBarClose} />}
      onRegisterBeforeClose={handleRegisterBeforeClose}
    />
  );
}
