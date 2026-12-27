import { invoke } from "@tauri-apps/api/core";
import type {
  MigratePortableResult,
  PortableStatus,
} from "@mamekeynote/ui";
import { isTauriRuntime } from "./tauriStorage.js";

export async function getPortableStatusDesktop(): Promise<PortableStatus | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<PortableStatus>("get_portable_status");
  } catch {
    return null;
  }
}

export async function migrateSystemDataToPortableDesktop(): Promise<MigratePortableResult> {
  if (!isTauriRuntime()) {
    throw new Error("便携模式数据迁移仅在桌面端可用");
  }
  return invoke<MigratePortableResult>("migrate_system_data_to_portable");
}

export async function dismissPortableMigrationDesktop(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("dismiss_portable_migration");
}
