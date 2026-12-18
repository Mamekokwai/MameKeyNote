import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type {
  UpdateInstaller,
  UpdateInstallPhase,
  UpdateInstallProgress,
} from "@mamekeynote/ui";
import { isTauriRuntime } from "./tauriStorage.js";

/** Rust 侧通过 Tauri 事件推送的下载进度载荷（camelCase）。 */
interface UpdateProgressEvent {
  phase: string;
  downloaded: number;
  total: number;
  percent: number;
}

const PHASES: readonly UpdateInstallPhase[] = [
  "downloading",
  "verifying",
  "installing",
  "done",
];

function normalizePhase(raw: string): UpdateInstallPhase {
  return PHASES.find((p) => p === raw) ?? "downloading";
}

/**
 * 桌面端应用内更新安装器：收口所有 @tauri-apps IPC。
 * Rust 侧负责下载、SHA256 校验与 Windows 静默安装，本层只发起命令并转发进度。
 */
export const desktopUpdateInstaller: UpdateInstaller = {
  async install({ url, fallbackUrl, sha256, fileName, onProgress }) {
    if (!isTauriRuntime()) {
      throw new Error("应用内安装仅在桌面端可用，请在浏览器中手动下载。");
    }

    const unlisten = await listen<UpdateProgressEvent>(
      "mamekeynote-update-progress",
      (event) => {
        const payload = event.payload;
        onProgress?.({
          phase: normalizePhase(payload.phase),
          downloaded: payload.downloaded,
          total: payload.total,
          percent: payload.percent,
        });
      },
    );

    try {
      // Tauri v2 命令参数默认 camelCase，必须与 Rust 端 file_name / fallback_url 对应。
      await invoke<void>("download_and_install_update", {
        url,
        fallbackUrl: fallbackUrl ?? null,
        sha256,
        fileName,
      });
    } finally {
      unlisten();
    }
  },
};
