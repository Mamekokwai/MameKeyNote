import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import {
  mergeKeymaps,
  parseKeymapJson,
  serializeKeymap,
  StorageConflictError,
  type Keymap,
  type KeymapSnapshotMeta,
  type SaveSnapshotOptions,
  type Storage,
} from "@mamekeynote/core";

interface LoadedKeymapPayload {
  raw: string;
  fingerprint: string;
}

const CONFLICT_PREFIX = "CONFLICT:";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export interface TauriStorageOptions {
  readonly onAutoMerged?: (fileName: string, merged: Keymap) => void;
}

/**
 * 基于 Tauri v2 命令实现的本地 JSON 存储。
 * 每次读取会记录文件内容指纹与基准 Keymap；保存前由 Rust 侧校验文件是否被外部修改：
 * - 若外部仅修改了不同按键，则自动三方合并并更新基准与界面，两处改动都保留；
 * - 若同一按键发生冲突或外部文件已损坏，则抛出 StorageConflictError，绝不静默覆盖。
 */
export class TauriStorage implements Storage {
  private readonly fingerprints = new Map<string, string>();
  private readonly baselines = new Map<string, Keymap>();
  private readonly onAutoMerged?: (fileName: string, merged: Keymap) => void;

  constructor(options: TauriStorageOptions = {}) {
    this.onAutoMerged = options.onAutoMerged;
  }

  async list(): Promise<string[]> {
    return invoke<string[]>("list_keymaps");
  }

  async load(name: string): Promise<Keymap> {
    const payload = await invoke<LoadedKeymapPayload>("load_keymap", { name });
    const keymap = parseKeymapJson(payload.raw);
    this.fingerprints.set(name, payload.fingerprint);
    this.baselines.set(name, structuredClone(keymap));
    return keymap;
  }

  async save(name: string, data: Keymap): Promise<void> {
    await this.writeInternal(name, data, false);
  }

  async forceSave(name: string, data: Keymap): Promise<void> {
    await this.writeInternal(name, data, true);
  }

  async remove(name: string): Promise<void> {
    await invoke<void>("delete_keymap", { name });
    this.fingerprints.delete(name);
    this.baselines.delete(name);
  }

  async rename(oldName: string, newName: string, data: Keymap): Promise<void> {
    const content = serializeKeymap(data);
    const nextFingerprint = await invoke<string>("rename_keymap", {
      oldName,
      newName,
      content,
    });
    this.fingerprints.delete(oldName);
    this.baselines.delete(oldName);
    this.fingerprints.set(newName, nextFingerprint);
    this.baselines.set(newName, structuredClone(data));
  }

  async getDataDir(): Promise<string> {
    return invoke<string>("get_data_dir");
  }

  async chooseDataDir(): Promise<string | null> {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "选择 MameKeyNote 快捷键数据目录",
    });

    if (typeof selected !== "string" || selected.trim().length === 0) {
      return null;
    }

    const updated = await invoke<string>("set_data_dir", { path: selected });
    this.fingerprints.clear();
    this.baselines.clear();
    return updated;
  }

  async resetDataDir(): Promise<string> {
    const defaultDir = await invoke<string>("reset_data_dir");
    this.fingerprints.clear();
    this.baselines.clear();
    return defaultDir;
  }

  async saveSnapshot(
    name: string,
    data: Keymap,
    options: SaveSnapshotOptions,
  ): Promise<KeymapSnapshotMeta | null> {
    const content = serializeKeymap(data);
    return invoke<KeymapSnapshotMeta>("save_keymap_snapshot", {
      name,
      content,
      reason: options.reason,
      maxCount: options.maxCount ?? null,
      maxTotalBytes: options.maxTotalBytes ?? null,
    });
  }

  async listSnapshots(name: string): Promise<KeymapSnapshotMeta[]> {
    return invoke<KeymapSnapshotMeta[]>("list_keymap_snapshots", { name });
  }

  async loadSnapshot(name: string, snapshotId: string): Promise<Keymap> {
    const raw = await invoke<string>("load_keymap_snapshot", {
      name,
      snapshotId,
    });
    return parseKeymapJson(raw);
  }


  async listActivityFiles(): Promise<{
    readonly dataDir: string;
    readonly entries: readonly string[];
    readonly hasSyncMarker: boolean;
  }> {
    return invoke("list_activity_stats_files");
  }

  async readActivityFile(fileName: string): Promise<string | null> {
    return invoke<string | null>("read_activity_stats_file", { fileName });
  }

  async writeActivityFile(fileName: string, content: string): Promise<void> {
    await invoke<void>("write_activity_stats_file", { fileName, content });
  }

  async renameActivityFile(fromName: string, toName: string): Promise<void> {
    await invoke<void>("rename_activity_stats_file", { fromName, toName });
  }

  private async writeInternal(
    name: string,
    data: Keymap,
    force: boolean,
  ): Promise<void> {
    const content = serializeKeymap(data);
    const expectedFingerprint = this.fingerprints.get(name) ?? null;

    try {
      const nextFingerprint = await invoke<string>("save_keymap", {
        name,
        content,
        expectedFingerprint,
        force,
      });
      this.fingerprints.set(name, nextFingerprint);
      this.baselines.set(name, structuredClone(data));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!force && message.startsWith(CONFLICT_PREFIX)) {
        const mergedOk = await this.tryAutoMergeAndSave(name, data);
        if (mergedOk) {
          return;
        }
        throw new StorageConflictError(
          name,
          message.slice(CONFLICT_PREFIX.length).trim(),
        );
      }
      throw new Error(message);
    }
  }

  private async tryAutoMergeAndSave(
    name: string,
    localData: Keymap,
  ): Promise<boolean> {
    const base = this.baselines.get(name);
    if (!base) {
      return false;
    }

    let remotePayload: LoadedKeymapPayload;
    let remoteKeymap: Keymap;
    try {
      remotePayload = await invoke<LoadedKeymapPayload>("load_keymap", { name });
      remoteKeymap = parseKeymapJson(remotePayload.raw);
    } catch {
      // 外部文件已损坏或不可读，绝不自动覆盖
      return false;
    }

    const mergeResult = mergeKeymaps(base, localData, remoteKeymap);
    if (mergeResult.hasConflicts) {
      return false;
    }

    const mergedContent = serializeKeymap(mergeResult.merged);
    try {
      const nextFingerprint = await invoke<string>("save_keymap", {
        name,
        content: mergedContent,
        expectedFingerprint: remotePayload.fingerprint,
        force: false,
      });
      const snapshot = structuredClone(mergeResult.merged);
      this.fingerprints.set(name, nextFingerprint);
      this.baselines.set(name, snapshot);
      this.onAutoMerged?.(name, structuredClone(snapshot));
      return true;
    } catch {
      return false;
    }
  }
}
