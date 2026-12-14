import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import {
  parseKeymapJson,
  serializeKeymap,
  StorageConflictError,
  type Keymap,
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

/**
 * 基于 Tauri v2 命令实现的本地 JSON 存储。
 * 每次读取会记录文件内容指纹；保存前由 Rust 侧校验文件是否被外部修改，
 * 若发生冲突则抛出 StorageConflictError，绝不静默覆盖。
 */
export class TauriStorage implements Storage {
  private readonly fingerprints = new Map<string, string>();

  async list(): Promise<string[]> {
    return invoke<string[]>("list_keymaps");
  }

  async load(name: string): Promise<Keymap> {
    const payload = await invoke<LoadedKeymapPayload>("load_keymap", { name });
    const keymap = parseKeymapJson(payload.raw);
    this.fingerprints.set(name, payload.fingerprint);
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
  }

  async rename(oldName: string, newName: string, data: Keymap): Promise<void> {
    const content = serializeKeymap(data);
    const nextFingerprint = await invoke<string>("rename_keymap", {
      oldName,
      newName,
      content,
    });
    this.fingerprints.delete(oldName);
    this.fingerprints.set(newName, nextFingerprint);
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
    return updated;
  }

  async resetDataDir(): Promise<string> {
    const defaultDir = await invoke<string>("reset_data_dir");
    this.fingerprints.clear();
    return defaultDir;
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
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.startsWith(CONFLICT_PREFIX)) {
        throw new StorageConflictError(
          name,
          message.slice(CONFLICT_PREFIX.length).trim(),
        );
      }
      throw new Error(message);
    }
  }
}
