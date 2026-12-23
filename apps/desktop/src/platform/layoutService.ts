import { invoke } from "@tauri-apps/api/core";
import {
  parseCustomLayoutJson,
  serializeCustomLayout,
  type KeyboardLayout,
} from "@mamekeynote/core";
import { isTauriRuntime } from "./tauriStorage.js";

interface RawLayoutEntry {
  id: string;
  raw: string;
}

export interface LoadedCustomLayouts {
  readonly layouts: Record<string, KeyboardLayout>;
  readonly errors: Record<string, string>;
}

const BROWSER_LAYOUTS_KEY = "mamekeynote.browser.customLayouts.v1";

function readBrowserLayouts(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(BROWSER_LAYOUTS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeBrowserLayouts(map: Record<string, string>): void {
  try {
    window.localStorage.setItem(BROWSER_LAYOUTS_KEY, JSON.stringify(map));
  } catch {
    // ignore quota
  }
}

export async function loadCustomLayoutsDesktop(): Promise<LoadedCustomLayouts> {
  const layouts: Record<string, KeyboardLayout> = {};
  const errors: Record<string, string> = {};

  let entries: RawLayoutEntry[];
  if (isTauriRuntime()) {
    entries = await invoke<RawLayoutEntry[]>("list_custom_layouts");
  } else {
    entries = Object.entries(readBrowserLayouts()).map(([id, raw]) => ({
      id,
      raw,
    }));
  }

  for (const entry of entries) {
    try {
      const parsed = parseCustomLayoutJson(entry.raw);
      layouts[parsed.id] = parsed;
    } catch (error) {
      errors[entry.id] =
        error instanceof Error ? error.message : String(error);
    }
  }

  return { layouts, errors };
}

export async function saveCustomLayoutDesktop(
  layout: KeyboardLayout,
): Promise<void> {
  const content = serializeCustomLayout(layout);
  if (isTauriRuntime()) {
    await invoke<void>("save_custom_layout", {
      id: layout.id,
      content,
    });
    return;
  }
  const map = readBrowserLayouts();
  map[layout.id] = content;
  writeBrowserLayouts(map);
}

export async function deleteCustomLayoutDesktop(id: string): Promise<void> {
  if (isTauriRuntime()) {
    await invoke<void>("delete_custom_layout", { id });
    return;
  }
  const map = readBrowserLayouts();
  delete map[id];
  writeBrowserLayouts(map);
}

export async function listSystemFontsDesktop(): Promise<string[]> {
  const fonts = new Set<string>();
  if (isTauriRuntime()) {
    try {
      const rustFonts = await invoke<string[]>("list_system_fonts");
      for (const f of rustFonts) {
        if (f.trim()) fonts.add(f.trim());
      }
    } catch {
      // ignore
    }
  }
  const win = window as unknown as {
    queryLocalFonts?: () => Promise<Array<{ family?: string }>>;
  };
  if (typeof win.queryLocalFonts === "function") {
    try {
      const local = await win.queryLocalFonts();
      for (const item of local) {
        if (item.family?.trim()) fonts.add(item.family.trim());
      }
    } catch {
      // ignore
    }
  }
  return Array.from(fonts).sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
}
