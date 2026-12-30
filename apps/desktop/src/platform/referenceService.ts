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

  async setShadow(enabled) {
    if (!isTauriRuntime()) return;
    await invoke<void>("set_reference_shadow", { enabled });
  },

  async setWindowEffect(effect, options) {
    if (!isTauriRuntime()) return;
    await invoke<void>("set_reference_window_effect", {
      effect,
      darkMode: options?.darkMode ?? false,
      frostStrength: options?.frostStrength ?? 35,
      frostOpacity: options?.frostOpacity ?? 100,
      blurRadius: options?.blurRadius ?? 14,
      frostStyle: options?.frostStyle ?? "acrylic",
      frostCorner: options?.frostCorner ?? "round",
      frostTint: options?.frostTint ?? "auto",
      headerGlass: options?.headerGlass ?? null,
      headerRect: options?.headerRect ?? null,
      keycapGlass: options?.keycapGlass ?? null,
      keycapRects: options?.keycapRects ?? null,
    });
  },

  async resizeWindow(width, height, anchorEdge) {
    if (!isTauriRuntime()) return;
    const dpr =
      typeof window !== "undefined" &&
      Number.isFinite(window.devicePixelRatio) &&
      window.devicePixelRatio > 0
        ? window.devicePixelRatio
        : null;
    await invoke<void>("resize_reference_window", {
      width,
      height,
      anchorEdge: anchorEdge ?? null,
      dpr,
    });
  },

  async getEdgeDockSide() {
    if (!isTauriRuntime()) return null;
    return invoke<"left" | "right" | null>("get_reference_edge_dock");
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

  async setLiveKeyPress(enabled) {
    if (!isTauriRuntime()) return;
    await invoke<void>("set_reference_live_key_press", { enabled });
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

  async importNewKeymap(fileName, content) {
    if (!isTauriRuntime()) return;
    await invoke<string>("import_store_keymap_in_reference", {
      name: fileName,
      content,
    });
  },

  async saveKeymapEdit(fileName, content) {
    if (!isTauriRuntime()) return;
    await invoke<string>("save_keymap_in_reference", {
      name: fileName,
      content,
    });
  },

  openBindingPopover(request) {
    if (!isTauriRuntime()) return;
    const { anchor, ...payload } = request;
    void invoke<void>("open_keybinding_popover", {
      payload: { kind: "binding", ...payload },
      anchor,
    }).catch((err) => {
      console.error("[MameKeyNote] 打开按键编辑子窗失败:", err);
    });
  },

  openAppearancePopover(request) {
    if (!isTauriRuntime()) return;
    const { anchor, ...payload } = request;
    void invoke<void>("open_keybinding_popover", {
      payload: { kind: "appearance", ...payload },
      anchor,
    }).catch((err) => {
      console.error("[MameKeyNote] 打开查阅外观子窗失败:", err);
    });
  },

  openCandidatesPopover(request) {
    if (!isTauriRuntime()) return;
    const { anchor, ...payload } = request;
    void invoke<void>("open_keybinding_popover", {
      payload: { kind: "candidates", ...payload },
      anchor,
    }).catch((err) => {
      console.error("[MameKeyNote] 打开多候选选择子窗失败:", err);
    });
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

    bind<{ exeName: string; iconDataUrl?: string | null }>(
      "reference://foreground-process",
      (p) => {
        if (p?.exeName) {
          handlers.onForegroundProcess?.(p.exeName, p.iconDataUrl ?? null);
        }
      },
    );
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
    bind<{ codes: string[] }>("reference://live-keys", (p) => {
      if (Array.isArray(p?.codes)) handlers.onLiveKeys?.(p.codes);
    });
    bind<{ layer: number }>("reference://live-layer", (p) => {
      if (typeof p?.layer === "number") handlers.onLiveLayer?.(p.layer);
    });
    bind<{
      layer: Parameters<NonNullable<typeof handlers.onPopoverSave>>[0];
      code: string;
      payload: Parameters<NonNullable<typeof handlers.onPopoverSave>>[2];
    }>("popover://save", (p) => {
      if (p?.code && p?.payload) {
        handlers.onPopoverSave?.(Array.isArray(p.layer) ? p.layer : [], p.code, p.payload);
      }
    });
    bind<{
      layer: Parameters<NonNullable<typeof handlers.onPopoverDelete>>[0];
      code: string;
    }>("popover://delete", (p) => {
      if (p?.code) {
        handlers.onPopoverDelete?.(Array.isArray(p.layer) ? p.layer : [], p.code);
      }
    });
    bind<{ category: string; hexColor: string | null }>(
      "popover://category-color",
      (p) => {
        if (typeof p?.category === "string") {
          handlers.onPopoverCategoryColor?.(p.category, p.hexColor ?? null);
        }
      },
    );
    bind<{
      category: string;
      targetLocale: Parameters<NonNullable<typeof handlers.onPopoverCategoryLabel>>[1];
      label: string;
    }>("popover://category-label", (p) => {
      if (typeof p?.category === "string" && p?.targetLocale) {
        handlers.onPopoverCategoryLabel?.(p.category, p.targetLocale, p.label ?? "");
      }
    });
    bind<Parameters<NonNullable<typeof handlers.onPopoverAppearance>>[0]>(
      "popover://appearance",
      (p) => {
        if (p && typeof p === "object") {
          handlers.onPopoverAppearance?.(p);
        }
      },
    );
    bind<{
      exeName: string;
      candidate: Parameters<NonNullable<typeof handlers.onPopoverSelectCandidate>>[1];
    }>("popover://select-candidate", (p) => {
      if (p?.exeName && p?.candidate) {
        handlers.onPopoverSelectCandidate?.(p.exeName, p.candidate);
      }
    });
    bind<void>("popover://close", () => {
      handlers.onPopoverClose?.();
    });

    return () => {
      disposed = true;
      for (const fn of unlisteners) {
        fn();
      }
    };
  },
};
