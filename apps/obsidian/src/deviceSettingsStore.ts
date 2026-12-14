import type { App } from "obsidian";
import {
  loadDeviceSettings,
  resetDeviceSettings,
  saveDeviceSettings,
  type DeviceSettings,
} from "@mamekeynote/ui";

function getVaultScopeId(app: App): string {
  const name = app.vault.getName();
  return `obsidian:${name || "default"}`;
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
  return next;
}

export function resetObsidianDeviceSettings(app: App): DeviceSettings {
  return resetDeviceSettings(getVaultScopeId(app));
}
