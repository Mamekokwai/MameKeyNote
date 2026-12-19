import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauriRuntime } from "./tauriStorage.js";

/**
 * 统一封装桌面端窗口控制与关闭前落盘钩子（收口所有 @tauri-apps/api/window 调用）。
 */
export async function minimizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().minimize();
}

export async function toggleMaximizeWindow(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const win = getCurrentWindow();
  await win.toggleMaximize();
  return win.isMaximized();
}

export async function isWindowMaximized(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return getCurrentWindow().isMaximized();
}

/** 监听窗口尺寸变化，同步最大化/还原状态（兼容系统贴边与 Win+Up 快捷键）。 */
export function subscribeWindowMaximized(
  onChange: (maximized: boolean) => void,
): () => void {
  if (!isTauriRuntime()) return () => {};
  const win = getCurrentWindow();
  let disposed = false;
  let unlisten: (() => void) | null = null;

  const sync = () => {
    void win
      .isMaximized()
      .then((next) => {
        if (!disposed) onChange(next);
      })
      .catch(() => {});
  };

  sync();
  void win
    .onResized(() => {
      sync();
    })
    .then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlisten = fn;
      }
    })
    .catch(() => {});

  return () => {
    disposed = true;
    if (unlisten) {
      unlisten();
    }
  };
}

export async function requestCloseWindow(
  beforeClose?: () => Promise<boolean>,
): Promise<void> {
  if (!isTauriRuntime()) {
    if (beforeClose) {
      await beforeClose();
    }
    return;
  }
  if (beforeClose) {
    const ok = await beforeClose();
    if (!ok) return;
  }
  await getCurrentWindow().destroy();
}

export function registerCloseGuard(
  flush: () => Promise<boolean>,
): (() => void) | undefined {
  if (!isTauriRuntime()) {
    return undefined;
  }

  const appWindow = getCurrentWindow();
  let disposed = false;
  let isClosing = false;
  let unlisten: (() => void) | null = null;

  void appWindow
    .onCloseRequested(async (event) => {
      if (isClosing) {
        return;
      }
      event.preventDefault();
      const savedOk = await flush();
      if (savedOk) {
        isClosing = true;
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
}
