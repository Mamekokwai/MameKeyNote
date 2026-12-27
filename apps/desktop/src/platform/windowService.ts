import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauriRuntime } from "./tauriStorage.js";

/** 使用系统默认浏览器安全打开 https:// 外部链接（避免 Tauri WebView2 拦截 target="_blank"）。 */
export async function openExternalUrlDesktop(url: string): Promise<void> {
  if (!url.startsWith("https://")) return;
  if (!isTauriRuntime()) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  await invoke<void>("open_external_url", { url });
}

/** 在系统文件管理器中打开当前数据目录。 */
export async function openDataDirDesktop(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("open_data_dir");
}

/** 读取桌面端系统与 WebView2 版本（来自 Rust 原生接口，不触碰 navigator）。 */
export async function getRuntimeDiagnosticsDesktop(): Promise<{
  readonly osInfo: string;
  readonly runtimeInfo: string;
} | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<{ osInfo: string; runtimeInfo: string }>(
      "get_runtime_diagnostics",
    );
  } catch {
    return null;
  }
}

/** 切换桌面窗口置顶状态。 */
export async function setWindowAlwaysOnTop(pinned: boolean): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const win = getCurrentWindow();
  await win.setAlwaysOnTop(pinned);
  return win.isAlwaysOnTop();
}

export async function isWindowAlwaysOnTop(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return getCurrentWindow().isAlwaysOnTop();
}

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
