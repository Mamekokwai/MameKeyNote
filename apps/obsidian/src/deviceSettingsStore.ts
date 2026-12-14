import type { App } from "obsidian";
import {
  loadDeviceSettings,
  resetDeviceSettings,
  saveDeviceSettings,
  type DeviceSettings,
} from "@mamekeynote/ui";

export const DEVICE_SETTINGS_CHANGED_EVENT =
  "mamekeynote:device-settings-changed";

function getVaultScopeId(app: App): string {
  const name = app.vault.getName();
  return `obsidian:${name || "default"}`;
}

function notifyDeviceSettingsChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DEVICE_SETTINGS_CHANGED_EVENT));
  }
}

/**
 * 设备级本地设置读写：按设备保存在 localStorage，绝不写入随仓库同步的 data.json。
 */
export function getObsidianDeviceSettings(app: App): DeviceSettings {
  return loadDeviceSettings(getVaultScopeId(app));
}

export function updateObsidianDeviceSettings(
  app: App,
  patch: Partial<DeviceSettings>,
): DeviceSettings {
  const current = getObsidianDeviceSettings(app);
  const next: DeviceSettings = { ...current, ...patch };
  saveDeviceSettings(next, getVaultScopeId(app));
  notifyDeviceSettingsChanged();
  return next;
}

export function resetObsidianDeviceSettings(app: App): DeviceSettings {
  const next = resetDeviceSettings(getVaultScopeId(app));
  notifyDeviceSettingsChanged();
  return next;
}
