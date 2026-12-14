import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { serializeKeymap, type Keymap } from "@mamekeynote/core";
import type {
  ResolveObsidianPathResult,
  SaveToVaultOptions,
  SaveToVaultResult,
} from "@mamekeynote/ui";
import { isTauriRuntime } from "./tauriStorage.js";

interface ObsidianPathPayload {
  ok: boolean;
  relativePath: string | null;
  reason: string | null;
  conflict?: boolean;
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
        "当前运行在浏览器预览模式，无法访问本地 .obsidian 仓库目录；请选择「改为复制内嵌」或在桌面端运行。",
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
      "未找到包含 .obsidian 的仓库根目录。",
  };
}

/**
 * 弹窗让用户选择一个位于 Obsidian 仓库内的目录，将当前软件 JSON 写入该目录并返回仓库相对路径。
 */
export async function saveToPickedVaultDirDesktop(
  fileName: string,
  keymap: Keymap,
  options?: SaveToVaultOptions,
): Promise<SaveToVaultResult | null> {
  if (!isTauriRuntime()) {
    return {
      ok: false,
      reason: "浏览器预览模式不支持选择本地目录",
    };
  }
  let targetDir = options?.dirPath;
  if (!targetDir) {
    const chosen = await open({
      directory: true,
      multiple: false,
      title: "选择 Obsidian 仓库内的保存目录",
    });
    if (typeof chosen !== "string" || chosen.trim().length === 0) {
      return null;
    }
    targetDir = chosen;
  }
  const content = serializeKeymap(keymap);
  const payload = await invoke<ObsidianPathPayload>("save_keymap_to_vault_dir", {
    dirPath: targetDir,
    name: fileName,
    content,
    conflictPolicy: options?.conflictPolicy ?? "check",
  });
  if (payload.ok && payload.relativePath) {
    return { ok: true, relativePath: payload.relativePath };
  }
  if (payload.conflict) {
    return {
      ok: false,
      reason:
        payload.reason ??
        `目标目录已存在同名文件「${fileName}.json」，请选择覆盖或自动重命名副本。`,
      conflictDir: targetDir,
    };
  }
  return {
    ok: false,
    reason: payload.reason ?? "所选目录不在 Obsidian 仓库内",
  };
}

/**
 * 弹出原生保存对话框，将当前软件 JSON 导出到任意位置。
 */
export async function exportKeymapToArbitraryPathDesktop(
  fileName: string,
  keymap: Keymap,
): Promise<string | null> {
  const content = serializeKeymap(keymap);
  if (!isTauriRuntime()) {
    const blob = new Blob([content], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileName}.json`;
    a.click();
    URL.revokeObjectURL(url);
    return `${fileName}.json`;
  }

  const target = await save({
    title: "导出快捷键 JSON 文件",
    defaultPath: `${fileName}.json`,
    filters: [{ name: "MameKeyNote JSON", extensions: ["json"] }],
  });
  if (typeof target !== "string" || target.trim().length === 0) {
    return null;
  }
  await invoke<void>("export_keymap_to_path", { targetPath: target, content });
  return target;
}

/**
 * 弹出原生保存对话框，将 PNG 二进制导出到任意位置。
 */
export async function exportPngFileDesktop(
  fileStem: string,
  pngBytes: Uint8Array,
): Promise<string | null> {
  if (!isTauriRuntime()) {
    const copy = new Uint8Array(pngBytes.byteLength);
    copy.set(pngBytes);
    const blob = new Blob([copy], { type: "image/png" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileStem}.png`;
    a.click();
    URL.revokeObjectURL(url);
    return `${fileStem}.png`;
  }

  const target = await save({
    title: "导出快捷键 PNG 图片",
    defaultPath: `${fileStem}.png`,
    filters: [{ name: "PNG 图片", extensions: ["png"] }],
  });
  if (typeof target !== "string" || target.trim().length === 0) {
    return null;
  }
  await invoke<void>("export_binary_to_path", {
    targetPath: target,
    bytes: Array.from(pngBytes),
  });
  return target;
}

/**
 * 弹出原生保存对话框，将 SVG 矢量图导出到任意位置。
 */
export async function exportSvgFileDesktop(
  fileStem: string,
  svgText: string,
): Promise<string | null> {
  if (!isTauriRuntime()) {
    const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileStem}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    return `${fileStem}.svg`;
  }

  const target = await save({
    title: "导出快捷键 SVG 矢量图",
    defaultPath: `${fileStem}.svg`,
    filters: [{ name: "SVG 矢量图", extensions: ["svg"] }],
  });
  if (typeof target !== "string" || target.trim().length === 0) {
    return null;
  }
  await invoke<void>("export_keymap_to_path", {
    targetPath: target,
    content: svgText,
  });
  return target;
}
