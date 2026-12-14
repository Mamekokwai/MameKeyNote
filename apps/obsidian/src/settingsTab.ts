import {
  normalizePath,
  Notice,
  PluginSettingTab,
  Setting,
  type App,
  type Plugin,
} from "obsidian";
import { DEFAULT_DEVICE_SETTINGS } from "@mamekeynote/ui";
import {
  getObsidianDeviceSettings,
  resetObsidianDeviceSettings,
  updateObsidianDeviceSettings,
} from "./deviceSettingsStore.js";
import { ensureDataDirExists } from "./vaultManager.js";

function normalizeSettingDataDir(raw: string): string {
  const cleaned = raw.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  if (!cleaned) {
    return DEFAULT_DEVICE_SETTINGS.dataDir;
  }
  const normalized = normalizePath(cleaned);
  return !normalized || normalized === "." || normalized === "/"
    ? DEFAULT_DEVICE_SETTINGS.dataDir
    : normalized;
}

export class MameKeyNoteSettingTab extends PluginSettingTab {
  private readonly onOpenManager: () => void;

  constructor(app: App, plugin: Plugin, onOpenManager: () => void) {
    super(app, plugin);
    this.onOpenManager = onOpenManager;
  }

  override display(): void {
    const { containerEl } = this;
    containerEl.empty();

    const settings = getObsidianDeviceSettings(this.app);

    containerEl.createEl("h2", { text: "MameKeyNote 设置（本设备）" });
    containerEl.createEl("p", {
      text: "以下设置按当前设备本地保存，不会写入随仓库同步的 data.json 或快捷键数据文件。",
      cls: "setting-item-description",
    });

    new Setting(containerEl)
      .setName("快捷键数据目录")
      .setDesc(
        "相对于当前 Obsidian 仓库根目录的文件夹路径（例如 MameKeyNote 或 _数据库；清空时自动回退默认 MameKeyNote）。layouts 子目录仅用于存放自定义配列，不会计入软件列表。",
      )
      .addText((text) => {
        text
          .setPlaceholder(DEFAULT_DEVICE_SETTINGS.dataDir)
          .setValue(settings.dataDir)
          .onChange((value) => {
            const nextDir = normalizeSettingDataDir(value);
            updateObsidianDeviceSettings(this.app, { dataDir: nextDir });
          });
        text.inputEl.addEventListener("blur", () => {
          const nextDir = normalizeSettingDataDir(text.getValue());
          updateObsidianDeviceSettings(this.app, { dataDir: nextDir });
          if (text.getValue() !== nextDir) {
            text.setValue(nextDir);
          }
        });
      })
      .addButton((btn) => {
        btn.setButtonText("创建/检查目录").onClick(async () => {
          const current = getObsidianDeviceSettings(this.app);
          try {
            const dir = await ensureDataDirExists(this.app, current.dataDir);
            new Notice(`数据目录已就绪：${dir}`);
          } catch (error) {
            const detail =
              error instanceof Error ? error.message : String(error);
            new Notice(`创建目录失败：${detail}`);
          }
        });
      });

    new Setting(containerEl)
      .setName("软件文件管理")
      .setDesc("在 Obsidian 内独立新建、重命名、复制、删除软件及编辑全部快捷键。")
      .addButton((btn) => {
        btn
          .setButtonText("打开快捷键管理器")
          .setCta()
          .onClick(() => {
            this.onOpenManager();
          });
      });

    new Setting(containerEl)
      .setName("恢复默认设置")
      .setDesc("将本设备的 MameKeyNote 插件设置恢复为初始默认值。")
      .addButton((btn) => {
        btn.setButtonText("恢复默认").onClick(() => {
          resetObsidianDeviceSettings(this.app);
          new Notice("已恢复本设备默认设置");
          this.display();
        });
      });
  }
}
