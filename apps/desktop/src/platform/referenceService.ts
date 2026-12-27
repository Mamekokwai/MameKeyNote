import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  ReferenceBounds,
  ReferenceHotkeyResult,
  ReferenceModeController,
} from "@mamekeynote/ui";
import { isTauriRuntime } from "./tauriStorage.js";

export const desktopReferenceController: ReferenceModeController = {
  async enterReferenceMode(options) {
    if (!isTauriRuntime()) return options?.bounds ?? null;
    return invoke<ReferenceBounds>("enter_reference_mode", {
      bounds: options?.bounds ?? null,
      opacity: options?.opacity ?? 94,
      autoSwitch: options?.autoSwitch ?? true,
    });
  },

  async exitReferenceMode() {
    if (!isTauriRuntime()) return null;
    return invoke<ReferenceBounds | null>("exit_reference_mode");
  },

  async setOpacity(opacity) {
    if (!isTauriRuntime()) return;
    await invoke<void>("set_reference_opacity", { opacity });
  },

  async resizeWindow(width, height) {
    if (!isTauriRuntime()) return;
    await invoke<void>("resize_reference_window", { width, height });
  },

  async updateTrackingWhitelist(allowedCodes) {
    if (!isTauriRuntime()) return;
    await invoke<void>("update_reference_tracking_whitelist", { allowedCodes });
  },

  async setClickThrough(enabled) {
    if (!isTauriRuntime()) return;
    await invoke<void>("set_reference_click_through", { enabled });
  },

  async setAutoSwitch(enabled) {
    if (!isTauriRuntime()) return;
    await invoke<void>("set_reference_auto_switch", { enabled });
  },

  async requestFocus() {
    if (!isTauriRuntime()) return;
    await invoke<void>("reference_request_focus");
  },

  async releaseFocus() {
    if (!isTauriRuntime()) return;
    await invoke<void>("reference_release_focus");
  },

  async registerHotkey(combo) {
    if (!isTauriRuntime()) {
      return {
        ok: true,
        conflict: false,
        combo,
        message: "",
      };
    }
    return invoke<ReferenceHotkeyResult>("register_reference_hotkey", { combo });
  },

  subscribeEvents(handlers) {
    if (!isTauriRuntime()) return () => {};
    let disposed = false;
    const unlisteners: UnlistenFn[] = [];

    const bind = <T>(eventName: string, cb: (payload: T) => void) => {
      void listen<T>(eventName, (ev) => {
        if (!disposed) cb(ev.payload);
      })
        .then((fn) => {
          if (disposed) {
            fn();
          } else {
            unlisteners.push(fn);
          }
        })
        .catch(() => {});
    };

    bind<{ exeName: string }>("reference://foreground-process", (p) => {
      if (p?.exeName) handlers.onForegroundProcess?.(p.exeName);
    });
    bind<void>("reference://focus-search", () => {
      handlers.onFocusSearch?.();
    });
    bind<void>("reference://exit-requested", () => {
      handlers.onExitRequested?.();
    });
    bind<void>("reference://toggle-requested", () => {
      handlers.onToggleRequested?.();
    });
    bind<void>("reference://passthrough-disabled", () => {
      handlers.onPassthroughDisabled?.();
    });
    bind<{ mods: string[] }>("reference://live-mods", (p) => {
      if (Array.isArray(p?.mods)) handlers.onLiveMods?.(p.mods);
    });
    bind<{ mods: string[]; code: string }>("reference://live-key-hit", (p) => {
      if (p?.code) handlers.onLiveKeyHit?.(p.code, Array.isArray(p.mods) ? p.mods : []);
    });

    return () => {
      disposed = true;
      for (const fn of unlisteners) {
        fn();
      }
    };
  },
};
