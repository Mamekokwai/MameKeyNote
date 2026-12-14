import { invoke } from "@tauri-apps/api/core";
import type { ResolveObsidianPathResult } from "@mamekeynote/ui";
import { isTauriRuntime } from "./tauriStorage.js";

interface ObsidianPathPayload {
  ok: boolean;
  relativePath: string | null;
  reason: string | null;
}

/**
 * 桌面端专有能力：从数据目录向上查找含 .obsidian 的仓库根并返回相对路径。
 */
export async function resolveObsidianPathDesktop(
  fileName: string,
): Promise<ResolveObsidianPathResult> {
  if (!isTauriRuntime()) {
    return {
      ok: false,
      reason:
        "当前运行在浏览器预览模式，无法访问本地 .obsidian 仓库目录；请使用「复制内嵌」或在桌面端运行。",
    };
  }
  const payload = await invoke<ObsidianPathPayload>(
    "resolve_obsidian_relative_path",
    { name: fileName },
  );
  if (payload.ok && payload.relativePath) {
    return { ok: true, relativePath: payload.relativePath };
  }
  return {
    ok: false,
    reason:
      payload.reason ??
      "未找到包含 .obsidian 的仓库根目录，请改用「复制内嵌」或将数据目录设到仓库内。",
  };
}
