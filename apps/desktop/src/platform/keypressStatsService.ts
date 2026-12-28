import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "./tauriStorage.js";

/**
 * 桌面端全局按键按压次数采集 IPC 收口。
 * Rust 侧仅统计标准 KeyboardEvent.code 的聚合次数，不记录文本、顺序或窗口标题。
 */
export async function setKeypressTrackingDesktop(enabled: boolean): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invoke<boolean>("set_keypress_tracking_enabled", { enabled });
}

export async function drainKeypressCountsDesktop(): Promise<Record<string, number>> {
  if (!isTauriRuntime()) return {};
  return invoke<Record<string, number>>("drain_keypress_counts");
}
