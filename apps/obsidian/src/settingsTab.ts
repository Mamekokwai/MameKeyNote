import {
  Modal,
  normalizePath,
  Notice,
  PluginSettingTab,
  Setting,
  type App,
  type Plugin,
} from "obsidian";
import {
  DEFAULT_DEVICE_SETTINGS,
  queryBrowserSystemFonts,
  type DefaultEmbedView,
  type ExportImageScale,
  type ExportImageTheme,
  type FontSetting,
} from "@mamekeynote/ui";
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

/**
 * 渲染完整的本设备插件设置面板（同时用于 Obsidian 设置页与代码块右上角纯图标设置弹窗）。
 */
export function renderDeviceSettingsPanel(
  containerEl: HTMLElement,
  app: App,
  options: {
    onOpenManager?: () => void;
    onRerender: () => void;
  },
): void {
  containerEl.empty();

  const settings = getObsidianDeviceSettings(app);

  containerEl.createEl("h2", { text: "MameKeyNote 设置（本设备）" });
  containerEl.createEl("p", {
    text: "以下设置按当前设备本地保存，不会写入随仓库同步的 data.json 或快捷键数据文件；图片导出同步生效。",
    cls: "setting-item-description",
  });

  // 异步探测系统字体（移动端或读取失败时自动允许手动输入）
  let systemFonts: string[] = [];
  const refreshDropdowns: Array<() => void> = [];
  void queryBrowserSystemFonts().then((fonts) => {
    systemFonts = fonts;
    for (const fn of refreshDropdowns) fn();
  });

  new Setting(containerEl)
    .setName("快捷键数据目录")
    .setDesc(
      "相对于当前 Obsidian 仓库根目录的文件夹路径（清空时自动回退默认 MameKeyNote）。layouts 子目录仅用于存放自定义配列。",
    )
    .addText((text) => {
      text
        .setPlaceholder(DEFAULT_DEVICE_SETTINGS.dataDir)
        .setValue(settings.dataDir)
        .onChange((value) => {
          const nextDir = normalizeSettingDataDir(value);
          updateObsidianDeviceSettings(app, { dataDir: nextDir });
        });
      text.inputEl.addEventListener("blur", () => {
        const nextDir = normalizeSettingDataDir(text.getValue());
        updateObsidianDeviceSettings(app, { dataDir: nextDir });
        if (text.getValue() !== nextDir) {
          text.setValue(nextDir);
        }
      });
    })
    .addButton((btn) => {
      btn.setButtonText("创建/检查目录").onClick(async () => {
        const current = getObsidianDeviceSettings(app);
        try {
          const dir = await ensureDataDirExists(app, current.dataDir);
          new Notice(`数据目录已就绪：${dir}`);
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error);
          new Notice(`创建目录失败：${detail}`);
        }
      });
    });

  containerEl.createEl("h3", { text: "显示与默认视图" });

  new Setting(containerEl)
    .setName("默认视图")
    .setDesc("控制代码块默认是否显示键盘下方的快捷键列表（图片导出同步跟随当前视图）。")
    .addDropdown((dd) => {
      dd.addOption("keyboard-and-list", "键盘 + 快捷键列表")
        .addOption("keyboard-only", "仅键盘")
        .setValue(settings.defaultView)
        .onChange((v) => {
          updateObsidianDeviceSettings(app, {
            defaultView: v as DefaultEmbedView,
          });
        });
    });

  new Setting(containerEl)
    .setName("默认紧凑模式")
    .setDesc("开启时按区块隐藏无绑定的 F 区、导航区与方向键区。")
    .addToggle((toggle) => {
      toggle.setValue(settings.compactMode).onChange((checked) => {
        updateObsidianDeviceSettings(app, { compactMode: checked });
      });
    });

  new Setting(containerEl)
    .setName("显示备注")
    .setDesc("在快捷键列表与导出图片列表中附带显示备注内容。")
    .addToggle((toggle) => {
      toggle.setValue(settings.showNotes).onChange((checked) => {
        updateObsidianDeviceSettings(app, { showNotes: checked });
      });
    });

  new Setting(containerEl)
    .setName("四字描述")
    .setDesc(
      "开启后键帽仅展示前 4 字（4 字上 2 下 2、3 字上 2 下 1、1-2 字底部对齐），仍允许录入超过 4 字并在列表展示全文；关闭则恢复原单行显示。",
    )
    .addToggle((toggle) => {
      toggle.setValue(settings.fourCharMode).onChange((checked) => {
        updateObsidianDeviceSettings(app, { fourCharMode: checked });
      });
    });

  containerEl.createEl("h3", { text: "默认图片导出" });

  new Setting(containerEl)
    .setName("默认导出倍率")
    .setDesc("复制 PNG 图片时的默认清晰度倍率。")
    .addDropdown((dd) => {
      dd.addOption("1", "1x")
        .addOption("2", "2x")
        .addOption("3", "3x")
        .setValue(String(settings.exportScale))
        .onChange((v) => {
          updateObsidianDeviceSettings(app, {
            exportScale: Number(v) as ExportImageScale,
          });
        });
    });

  new Setting(containerEl)
    .setName("默认导出背景")
    .setDesc("复制或导出图片时的默认背景配色。")
    .addDropdown((dd) => {
      dd.addOption("light", "浅色")
        .addOption("dark", "深色")
        .setValue(settings.exportTheme)
        .onChange((v) => {
          updateObsidianDeviceSettings(app, {
            exportTheme: v as ExportImageTheme,
          });
        });
    });

  containerEl.createEl("h3", { text: "字体与字号（留空回退默认字体，过大字号自动缩放防溢出）" });

  const addFontSetting = (
    key: "keyLabelFont" | "keyActionFont" | "listFont",
    title: string,
    desc: string,
    minSize: number,
    maxSize: number,
  ) => {
    const currentFont: FontSetting = settings[key];
    const setting = new Setting(containerEl).setName(title).setDesc(desc);

    let inputEl: HTMLInputElement | null = null;
    let menuEl: HTMLDivElement | null = null;

    const closeMenu = () => {
      if (menuEl) menuEl.style.display = "none";
    };

    const renderOptions = () => {
      if (!menuEl || !inputEl) return;
      menuEl.empty();
      const q = inputEl.value.trim().toLowerCase();
      const matches = q
        ? systemFonts.filter((f) => f.toLowerCase().includes(q))
        : systemFonts;

      const defaultItem = menuEl.createEl("button", {
        text: "默认字体（自动回退）",
        cls: "mkn-font-picker-item",
        attr: { type: "button" },
      });
      defaultItem.addEventListener("mousedown", (e) => {
        e.preventDefault();
        if (inputEl) inputEl.value = "";
        const latest = getObsidianDeviceSettings(app)[key];
        updateObsidianDeviceSettings(app, {
          [key]: { ...latest, family: "" },
        });
        closeMenu();
      });

      if (matches.length === 0) {
        menuEl.createEl("div", {
          text:
            systemFonts.length === 0
              ? "未读取到系统字体，可直接手动输入字体名"
              : "无匹配字体，可直接保留手动输入",
          cls: "mkn-font-picker-empty",
        });
        return;
      }

      for (const font of matches) {
        const item = menuEl.createEl("button", {
          text: font,
          cls: "mkn-font-picker-item",
          attr: { type: "button" },
        });
        item.style.fontFamily = `"${font}", sans-serif`;
        item.addEventListener("mousedown", (e) => {
          e.preventDefault();
          if (inputEl) inputEl.value = font;
          const latest = getObsidianDeviceSettings(app)[key];
          updateObsidianDeviceSettings(app, {
            [key]: { ...latest, family: font },
          });
          closeMenu();
        });
      }
    };

    refreshDropdowns.push(renderOptions);

    setting.addText((text) => {
      text
        .setPlaceholder("搜索选择系统字体或手动输入")
        .setValue(currentFont.family)
        .onChange((val) => {
          const latest = getObsidianDeviceSettings(app)[key];
          updateObsidianDeviceSettings(app, {
            [key]: { ...latest, family: val.trim() },
          });
          if (menuEl && menuEl.style.display !== "none") {
            renderOptions();
          }
        });

      inputEl = text.inputEl;
      const parent = inputEl.parentElement;
      if (parent) {
        const wrap = parent.createDiv({ cls: "mkn-font-picker-wrap" });
        parent.insertBefore(wrap, inputEl);
        wrap.appendChild(inputEl);
        menuEl = wrap.createDiv({ cls: "mkn-font-picker-menu" });
        menuEl.style.display = "none";

        inputEl.addEventListener("focus", () => {
          renderOptions();
          if (menuEl) menuEl.style.display = "block";
        });
        inputEl.addEventListener("blur", () => {
          window.setTimeout(closeMenu, 140);
        });
      }
    });

    setting.addText((sizeInput) => {
      sizeInput
        .setPlaceholder(`${currentFont.sizePx}`)
        .setValue(String(currentFont.sizePx))
        .onChange((val) => {
          const n = Number(val);
          if (Number.isFinite(n) && n >= minSize && n <= maxSize) {
            const latest = getObsidianDeviceSettings(app)[key];
            updateObsidianDeviceSettings(app, {
              [key]: { ...latest, sizePx: Math.round(n) },
            });
          }
        });
      sizeInput.inputEl.type = "number";
      sizeInput.inputEl.min = String(minSize);
      sizeInput.inputEl.max = String(maxSize);
      sizeInput.inputEl.style.width = "64px";
    });
  };

  addFontSetting(
    "keyLabelFont",
    "键帽按键名",
    "控制键帽上 Ctrl / Shift / A 等键名文字的字体与字号（px）。",
    8,
    18,
  );
  addFontSetting(
    "keyActionFont",
    "键帽操作描述",
    "控制已绑定键帽上操作名称的字体与字号（px）。",
    8,
    18,
  );
  addFontSetting(
    "listFont",
    "快捷键列表",
    "控制键盘下方快捷键列表的字体与字号（px）。",
    10,
    22,
  );

  if (options.onOpenManager) {
    new Setting(containerEl)
      .setName("软件文件管理")
      .setDesc("在 Obsidian 内独立新建、重命名、复制、删除软件及编辑全部快捷键。")
      .addButton((btn) => {
        btn
          .setButtonText("打开快捷键管理器")
          .setCta()
          .onClick(() => {
            options.onOpenManager?.();
          });
      });
  }

  new Setting(containerEl)
    .setName("恢复默认设置")
    .setDesc("将本设备的 MameKeyNote 插件设置恢复为初始默认值。")
    .addButton((btn) => {
      btn.setButtonText("恢复默认").onClick(() => {
        resetObsidianDeviceSettings(app);
        new Notice("已恢复本设备默认设置");
        options.onRerender();
      });
    });
}

export class DeviceSettingsModal extends Modal {
  constructor(app: App) {
    super(app);
  }

  override onOpen(): void {
    this.modalEl.style.width = "min(640px, 92vw)";
    this.modalEl.style.maxWidth = "92vw";
    this.render();
  }

  private render(): void {
    renderDeviceSettingsPanel(this.contentEl, this.app, {
      onRerender: () => this.render(),
    });
  }
}

export class MameKeyNoteSettingTab extends PluginSettingTab {
  private readonly onOpenManager: () => void;

  constructor(app: App, plugin: Plugin, onOpenManager: () => void) {
    super(app, plugin);
    this.onOpenManager = onOpenManager;
  }

  override display(): void {
    renderDeviceSettingsPanel(this.containerEl, this.app, {
      onOpenManager: this.onOpenManager,
      onRerender: () => this.display(),
    });
  }
}
