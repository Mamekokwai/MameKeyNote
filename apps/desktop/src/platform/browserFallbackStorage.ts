import {
  parseKeymapJson,
  serializeKeymap,
  type Keymap,
  type Storage,
} from "@mamekeynote/core";
import solidworksExample from "../../../../data/examples/SolidWorks.json";
import vscodeExample from "../../../../data/examples/VSCode.json";

const STORAGE_KEY = "mamekeynote:web-preview-keymaps";

/**
 * 仅用于浏览器直接运行 `pnpm dev:web` 时的本地调试存储回退。
 * 桌面端运行时始终使用 TauriStorage。
 */
export class BrowserFallbackStorage implements Storage {
  private readAll(): Record<string, string> {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as Record<string, string>;
      }
    } catch {
      // ignore corrupted browser preview cache
    }

    const seeded: Record<string, string> = {
      SolidWorks: `${JSON.stringify(solidworksExample, null, 2)}\n`,
      VSCode: `${JSON.stringify(vscodeExample, null, 2)}\n`,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
    return seeded;
  }

  private writeAll(map: Record<string, string>): void {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  }

  async list(): Promise<string[]> {
    return Object.keys(this.readAll()).sort((a, b) =>
      a.localeCompare(b, "zh-Hans-CN"),
    );
  }

  async load(name: string): Promise<Keymap> {
    const all = this.readAll();
    const raw = all[name];
    if (typeof raw !== "string") {
      throw new Error(`找不到软件数据：${name}`);
    }
    return parseKeymapJson(raw);
  }

  async save(name: string, data: Keymap): Promise<void> {
    const all = this.readAll();
    all[name] = serializeKeymap(data);
    this.writeAll(all);
  }

  async forceSave(name: string, data: Keymap): Promise<void> {
    await this.save(name, data);
  }

  async remove(name: string): Promise<void> {
    const all = this.readAll();
    delete all[name];
    this.writeAll(all);
  }

  async rename(oldName: string, newName: string, data: Keymap): Promise<void> {
    const all = this.readAll();
    delete all[oldName];
    all[newName] = serializeKeymap(data);
    this.writeAll(all);
  }

  async getDataDir(): Promise<string> {
    return "浏览器预览模式 (localStorage)";
  }
}
