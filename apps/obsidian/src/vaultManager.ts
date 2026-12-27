import { normalizePath, TFile, TFolder, type App } from "obsidian";
import {
  createEmptyKeymap,
  duplicateKeymap,
  findReferencingNotes,
  parseCustomLayoutJson,
  parseKeymapJson,
  resolveUniqueFileName,
  rewriteCodeBlockFileReferences,
  serializeCustomLayout,
  serializeKeymap,
  validateNewAppName,
  type KeyboardLayout,
  type Keymap,
} from "@mamekeynote/core";

export interface SoftwareFileEntry {
  readonly file: TFile;
  readonly stem: string;
  readonly path: string;
}

const VALID_KEYMAP_EXT = new Set(["json", "mamekey"]);

export function normalizeDataDir(rawDir: string): string {
  const cleaned = rawDir.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  return cleaned ? normalizePath(cleaned) : "MameKeyNote";
}

export async function ensureDataDirExists(
  app: App,
  rawDir: string,
): Promise<string> {
  const normalized = normalizeDataDir(rawDir);
  const segments = normalized.split("/").filter(Boolean);
  let current = "";
  for (const seg of segments) {
    current = current ? `${current}/${seg}` : seg;
    const existing = app.vault.getAbstractFileByPath(current);
    if (!existing) {
      await app.vault.createFolder(current);
    }
  }
  return normalized;
}

/**
 * 列出数据目录顶层的快捷键文件（.json / .mamekey），
 * 严格跳过 layouts/ 子目录及其他子文件夹，避免把配列文件当成软件文件。
 */
export function listSoftwareFiles(
  app: App,
  rawDir: string,
): SoftwareFileEntry[] {
  const dirPath = normalizeDataDir(rawDir);
  const folder = app.vault.getAbstractFileByPath(dirPath);
  if (!(folder instanceof TFolder)) {
    return [];
  }

  const entries: SoftwareFileEntry[] = [];
  for (const child of folder.children) {
    if (!(child instanceof TFile)) {
      // 跳过 layouts/ 及其他子目录
      continue;
    }
    if (!VALID_KEYMAP_EXT.has(child.extension.toLowerCase())) {
      continue;
    }
    const lowerBase = child.basename.toLowerCase();
    if (lowerBase === "activity-stats" || lowerBase.startsWith("activity-stats.")) {
      // 跳过内部活动统计文件，避免被误识别为软件快捷键
      continue;
    }
    entries.push({
      file: child,
      stem: child.basename,
      path: child.path,
    });
  }

  entries.sort((a, b) => a.stem.localeCompare(b.stem, "zh-Hans-CN"));
  return entries;
}

export async function createSoftwareFile(
  app: App,
  rawDir: string,
  rawAppName: string,
): Promise<{ ok: true; entry: SoftwareFileEntry; keymap: Keymap } | { ok: false; error: string }> {
  const dirPath = await ensureDataDirExists(app, rawDir);
  const existing = listSoftwareFiles(app, dirPath).map((e) => e.stem);
  const validation = validateNewAppName(rawAppName, existing);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const keymap = createEmptyKeymap(validation.appName);
  const filePath = normalizePath(`${dirPath}/${validation.fileName}.json`);
  const created = await app.vault.create(filePath, serializeKeymap(keymap));
  return {
    ok: true,
    entry: { file: created, stem: created.basename, path: created.path },
    keymap,
  };
}

export async function duplicateSoftwareFile(
  app: App,
  rawDir: string,
  source: SoftwareFileEntry,
): Promise<{ ok: true; entry: SoftwareFileEntry } | { ok: false; error: string }> {
  const dirPath = await ensureDataDirExists(app, rawDir);
  let sourceKeymap: Keymap;
  try {
    const raw = await app.vault.read(source.file);
    sourceKeymap = parseKeymapJson(raw);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, error: `原文件已损坏，无法复制：${detail}` };
  }

  const existing = listSoftwareFiles(app, dirPath).map((e) => e.stem);
  const nextStem = resolveUniqueFileName(source.stem, existing);
  const nextKeymap = duplicateKeymap(sourceKeymap, nextStem);
  const nextPath = normalizePath(`${dirPath}/${nextStem}.json`);
  const created = await app.vault.create(nextPath, serializeKeymap(nextKeymap));
  return {
    ok: true,
    entry: { file: created, stem: created.basename, path: created.path },
  };
}

export async function scanReferencingNotesInVault(
  app: App,
  targetFilePath: string,
): Promise<string[]> {
  const mdFiles = app.vault.getMarkdownFiles();
  const docs = await Promise.all(
    mdFiles.map(async (md) => ({
      path: md.path,
      content: await app.vault.cachedRead(md),
    })),
  );
  return findReferencingNotes(targetFilePath, docs);
}

export async function renameSoftwareFile(
  app: App,
  rawDir: string,
  source: SoftwareFileEntry,
  rawNewName: string,
  options: { updateReferences: boolean; referencingNotePaths: readonly string[] },
): Promise<
  | { ok: true; newPath: string; updatedNotes: number }
  | { ok: false; error: string }
> {
  const dirPath = normalizeDataDir(rawDir);
  const otherStems = listSoftwareFiles(app, dirPath)
    .filter((e) => e.path !== source.path)
    .map((e) => e.stem);
  const validation = validateNewAppName(rawNewName, otherStems);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const oldPath = source.path;
  const newPath = normalizePath(
    `${dirPath}/${validation.fileName}.${source.file.extension}`,
  );

  // 先做只读校验，确认原文件 JSON 未损坏，避免改写后再失败留下脏数据
  try {
    const raw = await app.vault.read(source.file);
    parseKeymapJson(raw);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, error: `原文件校验失败，已中止重命名：${detail}` };
  }

  if (oldPath !== newPath && app.vault.getAbstractFileByPath(newPath)) {
    return { ok: false, error: `目标文件「${newPath}」已存在，请更换名称` };
  }

  // 先执行文件重命名，成功后再更新文件内部 app 字段；若更新失败则回滚文件名
  if (oldPath !== newPath) {
    try {
      await app.fileManager.renameFile(source.file, newPath);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return { ok: false, error: `重命名文件失败：${detail}` };
    }
  }

  try {
    await app.vault.process(source.file, (latestRaw) => {
      const parsed = parseKeymapJson(latestRaw);
      return serializeKeymap({ ...parsed, app: validation.appName });
    });
  } catch (error) {
    if (oldPath !== newPath) {
      try {
        await app.fileManager.renameFile(source.file, oldPath);
      } catch {
        // 尽力回滚文件名
      }
    }
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, error: `更新文件内容失败，已中止重命名：${detail}` };
  }

  let updatedNotes = 0;
  if (options.updateReferences && oldPath !== newPath) {
    for (const notePath of options.referencingNotePaths) {
      const noteFile = app.vault.getAbstractFileByPath(notePath);
      if (!(noteFile instanceof TFile)) continue;
      try {
        let changed = false;
        await app.vault.process(noteFile, (markdown) => {
          const res = rewriteCodeBlockFileReferences(markdown, oldPath, newPath);
          if (res.replacedCount > 0) {
            changed = true;
            return res.content;
          }
          return markdown;
        });
        if (changed) {
          updatedNotes += 1;
        }
      } catch {
        // 单篇笔记更新失败不中断其余笔记同步
      }
    }
  }

  return { ok: true, newPath, updatedNotes };
}

/**
 * 移入回收站（优先系统回收站，失败时回退 Obsidian .trash），绝不执行永久删除。
 */
export async function trashSoftwareFile(
  app: App,
  file: TFile,
): Promise<void> {
  await app.fileManager.trashFile(file);
}

export interface LoadedVaultLayouts {
  readonly layouts: Record<string, KeyboardLayout>;
  readonly errors: Record<string, string>;
}

/**
 * 读取数据目录 layouts/ 子目录下的自定义配列文件（不影响软件列表）。
 */
export async function loadVaultCustomLayouts(
  app: App,
  rawDir: string,
): Promise<LoadedVaultLayouts> {
  const layouts: Record<string, KeyboardLayout> = {};
  const errors: Record<string, string> = {};
  const dirPath = normalizeDataDir(rawDir);
  const layoutsDirPath = normalizePath(`${dirPath}/layouts`);
  const folder = app.vault.getAbstractFileByPath(layoutsDirPath);
  if (!(folder instanceof TFolder)) {
    return { layouts, errors };
  }

  for (const child of folder.children) {
    if (!(child instanceof TFile)) continue;
    if (child.extension.toLowerCase() !== "json") continue;
    try {
      const raw = await app.vault.read(child);
      const parsed = parseCustomLayoutJson(raw);
      layouts[parsed.id] = parsed;
    } catch (error) {
      errors[child.basename] =
        error instanceof Error ? error.message : String(error);
    }
  }

  return { layouts, errors };
}

export async function saveVaultCustomLayout(
  app: App,
  rawDir: string,
  layout: KeyboardLayout,
): Promise<string> {
  const dirPath = normalizeDataDir(rawDir);
  const layoutsDir = await ensureDataDirExists(app, `${dirPath}/layouts`);
  const targetPath = normalizePath(`${layoutsDir}/${layout.id}.json`);
  const content = serializeCustomLayout(layout);
  const existing = app.vault.getAbstractFileByPath(targetPath);
  if (existing instanceof TFile) {
    await app.vault.process(existing, () => content);
  } else {
    await app.vault.create(targetPath, content);
  }
  return targetPath;
}

export async function deleteVaultCustomLayout(
  app: App,
  rawDir: string,
  layoutId: string,
): Promise<boolean> {
  const dirPath = normalizeDataDir(rawDir);
  const targetPath = normalizePath(`${dirPath}/layouts/${layoutId}.json`);
  const existing = app.vault.getAbstractFileByPath(targetPath);
  if (existing instanceof TFile) {
    await app.fileManager.trashFile(existing);
    return true;
  }
  return false;
}
