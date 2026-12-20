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
  clampListColumns,
  MAX_LIST_COLUMNS,
  MIN_LIST_COLUMNS,
  type AppLocale,
} from "@mamekeynote/core";
import {
  DEFAULT_DEVICE_SETTINGS,
  getResolvedLocale,
  pickText,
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
  const locale = getResolvedLocale(settings.locale);
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  new Setting(containerEl)
    .setName(t("本设备选项", "Local device"))
    .setDesc(
      t(
        "以下设置按当前设备本地保存，不会写入随仓库同步的 data.json 或快捷键数据文件；图片导出同步生效。",
        "Stored locally on this device (never written to synced data.json or keymap files). Exported images use the same settings.",
      ),
    )
    .setHeading();

  new Setting(containerEl)
    .setName(t("语言 / Language", "Language / 语言"))
    .setDesc(
      t(
        "自动跟随 Obsidian 语言，或手动切换简体中文 / English。",
        "Follow Obsidian language automatically, or switch between English and Chinese.",
      ),
    )
    .addDropdown((dd) => {
      dd.addOption("auto", t("跟随系统 / Auto", "Auto (follow Obsidian)"))
        .addOption("zh", "简体中文")
        .addOption("en", "English")
        .setValue(settings.locale)
        .onChange((v) => {
          updateObsidianDeviceSettings(app, { locale: v as AppLocale });
          options.onRerender();
        });
    });

  // 异步探测系统字体（移动端或读取失败时自动允许手动输入）
  let systemFonts: string[] = [];
  const refreshDropdowns: Array<() => void> = [];
  void queryBrowserSystemFonts().then((fonts) => {
    systemFonts = fonts;
    for (const fn of refreshDropdowns) fn();
  });

  new Setting(containerEl)
    .setName(t("快捷键数据目录", "Keymap data directory"))
    .setDesc(
      t(
        "相对于当前 Obsidian 仓库根目录的文件夹路径（清空时自动回退默认 MameKeyNote）。layouts 子目录仅用于存放自定义配列。",
        "Folder path relative to your vault root (defaults to MameKeyNote when empty). The layouts/ subfolder stores custom KLE layouts.",
      ),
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
      btn
        .setButtonText(t("创建/检查目录", "Create or check folder"))
        .onClick(() => {
          void (async () => {
            const current = getObsidianDeviceSettings(app);
            try {
              const dir = await ensureDataDirExists(app, current.dataDir);
              new Notice(
                t(`数据目录已就绪：${dir}`, `Data directory ready: ${dir}`),
              );
            } catch (error) {
              const detail =
                error instanceof Error ? error.message : String(error);
              new Notice(
                t(`创建目录失败：${detail}`, `Failed to create folder: ${detail}`),
              );
            }
          })();
        });
    });

  new Setting(containerEl)
    .setName(t("显示与默认视图", "Display and default view"))
    .setHeading();

  new Setting(containerEl)
    .setName(t("默认视图", "Default view"))
    .setDesc(
      t(
        "控制代码块默认是否显示键盘下方的快捷键列表（图片导出同步跟随当前视图）。",
        "Show or hide the shortcut list below each keyboard by default (image export follows current view).",
      ),
    )
    .addDropdown((dd) => {
      dd.addOption("keyboard-and-list", t("键盘 + 快捷键列表", "Keyboard + list"))
        .addOption("keyboard-only", t("仅键盘", "Keyboard only"))
        .setValue(settings.defaultView)
        .onChange((v) => {
          updateObsidianDeviceSettings(app, {
            defaultView: v as DefaultEmbedView,
          });
        });
    });

  new Setting(containerEl)
    .setName(t("默认紧凑模式", "Compact mode by default"))
    .setDesc(
      t(
        "开启时按区块隐藏无绑定的 F 区、导航区与方向键区。",
        "Hide unused F-row, navigation, and arrow clusters automatically.",
      ),
    )
    .addToggle((toggle) => {
      toggle.setValue(settings.compactMode).onChange((checked) => {
        updateObsidianDeviceSettings(app, { compactMode: checked });
      });
    });

  new Setting(containerEl)
    .setName(t("显示备注", "Show notes"))
    .setDesc(
      t(
        "在快捷键列表与导出图片列表中附带显示备注内容。",
        "Display shortcut notes in the list and exported images.",
      ),
    )
    .addToggle((toggle) => {
      toggle.setValue(settings.showNotes).onChange((checked) => {
        updateObsidianDeviceSettings(app, { showNotes: checked });
      });
    });

  new Setting(containerEl)
    .setName(t("双排模式", "Two-row mode"))
    .setDesc(
      t(
        "开启后键帽支持双排显示：中文最多展示前 4 字（4 字上 2 下 2、3 字上 2 下 1、1-2 字底部对齐），英文按单词一上一下排布，过长以英文句号 . 缩略；关闭则恢复原单行显示。",
        "Display keycap actions in two rows: English splits two words across top/bottom rows (long words truncate with '.'), Chinese formats up to 4 chars (2+2 / 2+1). Full text stays intact in data and list.",
      ),
    )
    .addToggle((toggle) => {
      toggle.setValue(settings.fourCharMode).onChange((checked) => {
        updateObsidianDeviceSettings(app, { fourCharMode: checked });
      });
    });

  new Setting(containerEl)
    .setName(t("紧凑列表", "Compact list"))
    .setDesc(
      t(
        "默认开启，快捷键列表按内容自适应宽度紧凑流式排布；关闭后改为等宽列对齐，预览与导出图片同步一致。",
        "Enabled by default for flowing auto-width list items. Turn off for equal-width aligned columns in both preview and exported images.",
      ),
    )
    .addToggle((toggle) => {
      toggle.setValue(settings.compactList).onChange((checked) => {
        updateObsidianDeviceSettings(app, { compactList: checked });
        options.onRerender();
      });
    });

  if (!settings.compactList) {
    new Setting(containerEl)
      .setName(t("列表列数", "List columns"))
      .setDesc(
        t(
          `列对齐模式下每行显示的列数（范围 ${MIN_LIST_COLUMNS}–${MAX_LIST_COLUMNS} 列）。`,
          `Number of equal-width columns per row when compact list is off (${MIN_LIST_COLUMNS}–${MAX_LIST_COLUMNS}).`,
        ),
      )
      .addSlider((slider) => {
        slider
          .setLimits(MIN_LIST_COLUMNS, MAX_LIST_COLUMNS, 1)
          .setValue(clampListColumns(settings.listColumns))
          .onChange((val) => {
            updateObsidianDeviceSettings(app, {
              listColumns: clampListColumns(val),
            });
          });
      });
  }

  new Setting(containerEl)
    .setName(t("默认图片导出", "Default image export"))
    .setHeading();

  new Setting(containerEl)
    .setName(t("默认导出倍率", "Default export scale"))
    .setDesc(
      t(
        "复制 PNG 图片时的默认清晰度倍率。",
        "Default pixel scale when copying PNG images.",
      ),
    )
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
    .setName(t("默认导出背景", "Default export background"))
    .setDesc(
      t(
        "复制或导出图片时的默认背景配色。",
        "Default light or dark theme for exported images.",
      ),
    )
    .addDropdown((dd) => {
      dd.addOption("light", t("浅色", "Light"))
        .addOption("dark", t("深色", "Dark"))
        .setValue(settings.exportTheme)
        .onChange((v) => {
          updateObsidianDeviceSettings(app, {
            exportTheme: v as ExportImageTheme,
          });
        });
    });

  new Setting(containerEl)
    .setName(t("字体与字号", "Fonts and sizes"))
    .setDesc(
      t(
        "留空回退默认字体，过大字号自动缩放防溢出。",
        "Falls back to default font when empty; auto-scales to prevent overflow.",
      ),
    )
    .setHeading();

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
      if (menuEl) menuEl.addClass("mkn-font-picker-menu-hidden");
    };

    const renderOptions = () => {
      if (!menuEl || !inputEl) return;
      menuEl.empty();
      const q = inputEl.value.trim().toLowerCase();
      const matches = q
        ? systemFonts.filter((f) => f.toLowerCase().includes(q))
        : systemFonts;

      const defaultItem = menuEl.createEl("button", {
        text: t("默认字体（自动回退）", "Default font (automatic fallback)"),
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
              ? t(
                  "未读取到系统字体，可直接手动输入字体名",
                  "No system fonts detected; type a font name manually",
                )
              : t(
                  "无匹配字体，可直接保留手动输入",
                  "No matching fonts; keep your typed font name",
                ),
          cls: "mkn-font-picker-empty",
        });
        return;
      }

      for (const font of matches) {
        const item = menuEl.createEl("button", {
          text: font,
          cls: "mkn-font-picker-item mkn-font-picker-item-custom",
          attr: { type: "button" },
        });
        item.setCssProps({ "--mkn-item-font": `"${font}", sans-serif` });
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
        .setPlaceholder(
          t("搜索选择系统字体或手动输入", "Search system fonts or type manually"),
        )
        .setValue(currentFont.family)
        .onChange((val) => {
          const latest = getObsidianDeviceSettings(app)[key];
          updateObsidianDeviceSettings(app, {
            [key]: { ...latest, family: val.trim() },
          });
          if (menuEl && !menuEl.hasClass("mkn-font-picker-menu-hidden")) {
            renderOptions();
          }
        });

      inputEl = text.inputEl;
      const parent = inputEl.parentElement;
      if (parent) {
        const wrap = parent.createDiv({ cls: "mkn-font-picker-wrap" });
        parent.insertBefore(wrap, inputEl);
        wrap.appendChild(inputEl);
        menuEl = wrap.createDiv({
          cls: "mkn-font-picker-menu mkn-font-picker-menu-hidden",
        });

        inputEl.addEventListener("focus", () => {
          renderOptions();
          if (menuEl) menuEl.removeClass("mkn-font-picker-menu-hidden");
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
      sizeInput.inputEl.addClass("mkn-size-input");
    });
  };

  addFontSetting(
    "keyLabelFont",
    t("键帽按键名", "Keycap label font"),
    t(
      "控制键帽上 Ctrl / Shift / A 等键名文字的字体与字号（px）。",
      "Font family and size (px) for keycap labels such as Ctrl / Shift / A.",
    ),
    8,
    18,
  );
  addFontSetting(
    "keyActionFont",
    t("键帽操作描述", "Keycap action font"),
    t(
      "控制已绑定键帽上操作名称的字体与字号（px）。",
      "Font family and size (px) for action names on bound keys.",
    ),
    8,
    18,
  );
  addFontSetting(
    "listFont",
    t("快捷键列表", "Shortcut list font"),
    t(
      "控制键盘下方快捷键列表的字体与字号（px）。",
      "Font family and size (px) for the shortcut list below each keyboard.",
    ),
    10,
    22,
  );

  if (options.onOpenManager) {
    new Setting(containerEl)
      .setName(t("软件文件管理", "Software file manager"))
      .setDesc(
        t(
          "在 Obsidian 内独立新建、重命名、复制、删除软件及编辑全部快捷键。",
          "Create, rename, duplicate, trash software files and edit all shortcuts.",
        ),
      )
      .addButton((btn) => {
        btn
          .setButtonText(t("打开快捷键管理器", "Open keymap manager"))
          .setCta()
          .onClick(() => {
            options.onOpenManager?.();
          });
      });
  }

  new Setting(containerEl)
    .setName(t("恢复默认设置", "Reset device settings"))
    .setDesc(
      t(
        "将本设备的 MameKeyNote 插件设置恢复为初始默认值。",
        "Restore all local MameKeyNote settings on this device to defaults.",
      ),
    )
    .addButton((btn) => {
      btn.setButtonText(t("恢复默认", "Reset defaults")).onClick(() => {
        resetObsidianDeviceSettings(app);
        new Notice(t("已恢复本设备默认设置", "Device settings restored to defaults"));
        options.onRerender();
      });
    });
}

export class DeviceSettingsModal extends Modal {
  constructor(app: App) {
    super(app);
  }

  override onOpen(): void {
    this.modalEl.addClass("mkn-modal-medium");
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
