import type { App } from "obsidian";
import {
  loadLegacyDeviceSettingsIfPresent,
  normalizeDeviceSettings,
  type DeviceSettings,
} from "@mamekeynote/ui";

export const DEVICE_SETTINGS_CHANGED_EVENT =
  "mamekeynote:device-settings-changed";

const OBSIDIAN_LOCAL_STORAGE_KEY = "mamekeynote.device-settings.v1";

function getLegacyVaultScopeId(app: App): string {
  const name = app.vault.getName();
  return `obsidian:${name || "default"}`;
}

function notifyDeviceSettingsChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DEVICE_SETTINGS_CHANGED_EVENT));
  }
}

/**
 * 设备级本地设置读写：使用 Obsidian 官方 app.loadLocalStorage / app.saveLocalStorage 按库隔离持久化，
 * 绝不写入随仓库同步的 data.json 或快捷键 JSON；首次升级自动无损迁移旧版配置，绝不覆盖用户设置。
 */
export function getObsidianDeviceSettings(app: App): DeviceSettings {
  const stored = app.loadLocalStorage(OBSIDIAN_LOCAL_STORAGE_KEY) as
    | Partial<DeviceSettings>
    | null
    | undefined;
  if (stored && typeof stored === "object") {
    return normalizeDeviceSettings(stored);
  }
  const legacy = loadLegacyDeviceSettingsIfPresent(getLegacyVaultScopeId(app));
  if (legacy) {
    app.saveLocalStorage(OBSIDIAN_LOCAL_STORAGE_KEY, legacy);
    return legacy;
  }
  return normalizeDeviceSettings(null);
}

export function updateObsidianDeviceSettings(
  app: App,
  patch: Partial<DeviceSettings>,
): DeviceSettings {
  const current = getObsidianDeviceSettings(app);
  let syncedPatch: Partial<DeviceSettings> = patch;
  if (
    patch.keycapGrid === undefined &&
    (patch.keyLabelFont !== undefined || patch.keyActionFont !== undefined)
  ) {
    const prevGrid = current.keycapGrid;
    syncedPatch = {
      ...patch,
      keycapGrid: {
        ...prevGrid,
        elements: {
          ...prevGrid.elements,
          ...(patch.keyLabelFont
            ? { label: { ...prevGrid.elements.label, family: patch.keyLabelFont.family, sizePx: patch.keyLabelFont.sizePx } }
            : {}),
          ...(patch.keyActionFont
            ? { action: { ...prevGrid.elements.action, family: patch.keyActionFont.family, sizePx: patch.keyActionFont.sizePx } }
            : {}),
        },
      },
    };
  }
  const next: DeviceSettings = normalizeDeviceSettings({
    ...current,
    ...syncedPatch,
  });
  app.saveLocalStorage(OBSIDIAN_LOCAL_STORAGE_KEY, next);
  notifyDeviceSettingsChanged();
  return next;
}

export function resetObsidianDeviceSettings(app: App): DeviceSettings {
  const next = normalizeDeviceSettings(null);
  app.saveLocalStorage(OBSIDIAN_LOCAL_STORAGE_KEY, next);
  notifyDeviceSettingsChanged();
  return next;
}
