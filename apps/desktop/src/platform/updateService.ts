import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type {
  UpdateInstaller,
  UpdateInstallPhase,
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

export interface PreparedUpdateTarget {
  readonly version: string;
  readonly url: string;
  readonly fallbackUrl?: string;
  readonly sha256: string;
  readonly fileName: string;
}

/** 后台静默下载并校验安装包（不退出应用）。 */
export async function prepareUpdateInstallerDesktop(
  target: Omit<PreparedUpdateTarget, "version">,
): Promise<string> {
  if (!isTauriRuntime()) {
    throw new Error("后台下载更新仅在桌面端可用");
  }
  return invoke<string>("prepare_update_installer", {
    url: target.url,
    fallbackUrl: target.fallbackUrl ?? null,
    sha256: target.sha256,
    fileName: target.fileName,
  });
}

/** 立即安装已准备好的更新包（校验一致后静默安装并重启）。 */
export async function installPreparedUpdateDesktop(
  target: Omit<PreparedUpdateTarget, "version">,
): Promise<void> {
  if (!isTauriRuntime()) {
    throw new Error("应用内安装仅在桌面端可用");
  }
  await invoke<void>("install_prepared_update", {
    url: target.url,
    fallbackUrl: target.fallbackUrl ?? null,
    sha256: target.sha256,
    fileName: target.fileName,
  });
}
