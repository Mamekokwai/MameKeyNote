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
  clampKeycapRadius,
  clampKeyGap,
  clampListColumns,
  clampSparseLayerThreshold,
  MAX_KEYCAP_RADIUS,
  MAX_KEY_GAP,
  MAX_LIST_COLUMNS,
  MAX_SPARSE_LAYER_THRESHOLD,
  MIN_KEYCAP_RADIUS,
  MIN_KEY_GAP,
  MIN_LIST_COLUMNS,
  MIN_SPARSE_LAYER_THRESHOLD,
  type AppLocale,
  type BoundKeyVisualStyle,
  type KeyboardScalePreset,
  type KeycapVisualStyle,
  type ListItemVisualStyle,
} from "@mamekeynote/core";
import {
  DEFAULT_DEVICE_SETTINGS,
  exportPersonalizationJson,
  getResolvedLocale,
  matchPersonalizationPreset,
  parsePersonalizationJson,
  PERSONALIZATION_PRESETS,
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
    .setName(t("少量快捷键时紧凑显示", "Compact sparse layers"))
    .setDesc(
      t(
        "非完整键盘模式下，本层已绑定按键数不超过阈值时只紧凑渲染已绑定按键，修饰键标蓝不计入绑定数。",
        "When Full Keyboard is off and a layer has few bindings, render only bound keys compactly.",
      ),
    )
    .addToggle((toggle) => {
      toggle.setValue(settings.sparseLayerCompact).onChange((checked) => {
        updateObsidianDeviceSettings(app, { sparseLayerCompact: checked });
        options.onRerender();
      });
    });

  const thresholdSetting = new Setting(containerEl)
    .setName(t("稀疏层阈值", "Sparse layer threshold"))
    .setDesc(
      t(
        `触发稀疏层紧凑显示的快捷键数量上限（${MIN_SPARSE_LAYER_THRESHOLD}–${MAX_SPARSE_LAYER_THRESHOLD}，默认 6）。`,
        `Maximum bound keys per layer to trigger compact sparse rendering (${MIN_SPARSE_LAYER_THRESHOLD}–${MAX_SPARSE_LAYER_THRESHOLD}, default 6).`,
      ),
    )
    .addSlider((slider) => {
      slider
        .setLimits(MIN_SPARSE_LAYER_THRESHOLD, MAX_SPARSE_LAYER_THRESHOLD, 1)
        .setValue(clampSparseLayerThreshold(settings.sparseLayerThreshold))
        .setDynamicTooltip()
        .setDisabled(!settings.sparseLayerCompact)
        .onChange((val) => {
          updateObsidianDeviceSettings(app, {
            sparseLayerThreshold: clampSparseLayerThreshold(val),
          });
        });
    });
  if (!settings.sparseLayerCompact) {
    thresholdSetting.setDisabled(true);
  }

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
    .setName(t("键盘基准尺寸", "Keyboard base size"))
    .setDesc(
      t(
        "固定物理 1u 键帽像素尺寸，确保笔记内与图片导出的键帽排版一致。",
        "Fixed 1u keycap size in pixels for consistent layout across notes and exported images.",
      ),
    )
    .addDropdown((dd) => {
      dd.addOption("small", t("小（44px）", "Small (44px)"))
        .addOption("medium", t("中（54px，默认）", "Medium (54px, default)"))
        .addOption("large", t("大（64px）", "Large (64px)"))
        .setValue(settings.keyboardScale)
        .onChange((v) => {
          updateObsidianDeviceSettings(app, {
            keyboardScale: v as KeyboardScalePreset,
          });
          options.onRerender();
        });
    });

  new Setting(containerEl)
    .setName(t("键帽简化描述断行", "Keycap short-label wrapping"))
    .setDesc(t("开启时键帽按简化描述自动两行排布；关闭则单行显示完整操作名。", "Wrap short labels onto two lines on keycaps; turn off for single-line full actions."))
    .addToggle((toggle) => {
      toggle.setValue(settings.fourCharMode).onChange((checked) => {
        updateObsidianDeviceSettings(app, { fourCharMode: checked });
        options.onRerender();
      });
    });

  new Setting(containerEl)
    .setName(t("显示副符号", "Show sub-labels"))
    .setDesc(t("键帽按网格布局显示 ! @ # 等副符号。", "Show secondary symbols such as ! @ # on keycaps."))
    .addToggle((toggle) => {
      toggle.setValue(settings.showSubLabels).onChange((checked) => {
        updateObsidianDeviceSettings(app, { showSubLabels: checked });
        options.onRerender();
      });
    });

  new Setting(containerEl)
    .setName(t("显示穿透键的快捷键", "Show shortcuts on transparent keys"))
    .setDesc(t("在非默认配列层中，是否在透明穿透键上标注默认层快捷键（默认关闭，仅淡显）。", "In non-base layout layers, show base-layer shortcuts on transparent keys (off by default)."))
    .addToggle((toggle) => {
      toggle.setValue(settings.showTransparentBindings).onChange((checked) => {
        updateObsidianDeviceSettings(app, { showTransparentBindings: checked });
        options.onRerender();
      });
    });

  new Setting(containerEl)
    .setName(t("鼠标按键显示图标", "Show mouse button icons"))
    .setDesc(t("默认使用鼠标图案标识左/右/中键、滚轮与侧键；关闭则显示文字名称。", "Use visual mouse icons for clicks, wheel, and side buttons; turn off for text labels."))
    .addToggle((toggle) => {
      toggle.setValue(settings.showMouseIcons).onChange((checked) => {
        updateObsidianDeviceSettings(app, { showMouseIcons: checked });
        options.onRerender();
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
    .setName(t("个性化外观", "Personalization"))
    .setDesc(
      t(
        "自由调节键帽造型、圆角、间距与列表风格，预览与导出图片同步生效，且可导出 JSON 移植至桌面端与网页端。",
        "Customize keycap shapes, corner radius, spacing, and list styles. Syncs with image exports and transfers across devices via JSON.",
      ),
    )
    .setHeading();

  const activePreset = matchPersonalizationPreset(settings) ?? "custom";
  new Setting(containerEl)
    .setName(t("一键视觉预设", "Visual preset"))
    .setDesc(
      t(
        "快速切换精选外观组合，切换后仍可逐项微调。",
        "Apply a curated look in one click, then fine-tune any option below.",
      ),
    )
    .addDropdown((dd) => {
      for (const preset of PERSONALIZATION_PRESETS) {
        dd.addOption(
          preset.id,
          t(
            `${preset.nameZh}（${preset.descZh}）`,
            `${preset.nameEn} (${preset.descEn})`,
          ),
        );
      }
      dd.addOption("custom", t("自定义", "Custom"));
      dd.setValue(activePreset).onChange((v) => {
        const chosen = PERSONALIZATION_PRESETS.find((p) => p.id === v);
        if (!chosen) return;
        updateObsidianDeviceSettings(app, chosen.patch);
        options.onRerender();
      });
    });

  new Setting(containerEl)
    .setName(t("键帽造型", "Keycap style"))
    .setDesc(
      t(
        "选择扁平、拟真机械（立体裙边）或极简线框键帽。",
        "Choose flat, sculpted mechanical, or minimalist outlined keycaps.",
      ),
    )
    .addDropdown((dd) => {
      dd.addOption("flat", t("扁平", "Flat"))
        .addOption("sculpted", t("拟真机械", "Sculpted mechanical"))
        .addOption("outlined", t("极简线框", "Outlined"))
        .setValue(settings.keycapStyle)
        .onChange((v) => {
          updateObsidianDeviceSettings(app, {
            keycapStyle: v as KeycapVisualStyle,
          });
          options.onRerender();
        });
    });

  new Setting(containerEl)
    .setName(t("已绑定键样式", "Bound key style"))
    .setDesc(
      t(
        "控制有快捷键绑定的按键以实心填色、护眼浅底描边或底部色条高亮（线框造型下自动切换为分类色描边）。",
        "Highlight bound keys with solid fill, soft tinted fill, or a bottom accent bar (switches to colored border in outlined style).",
      ),
    )
    .addDropdown((dd) => {
      dd.addOption("solid", t("实心高亮", "Solid fill"))
        .addOption("tinted", t("浅底描边", "Tinted outline"))
        .addOption(
          "accent-bar",
          settings.keycapStyle === "outlined"
            ? t("分类色描边（线框模式）", "Colored border (Outlined)")
            : t("底部色条（线框下为描边）", "Bottom accent bar (Border in outlined)"),
        )
        .setValue(settings.boundKeyStyle)
        .onChange((v) => {
          updateObsidianDeviceSettings(app, {
            boundKeyStyle: v as BoundKeyVisualStyle,
          });
          options.onRerender();
        });
    });

  new Setting(containerEl)
    .setName(t("键帽圆角", "Keycap corner radius"))
    .setDesc(
      t(
        `调整键帽四角弧度（${MIN_KEYCAP_RADIUS}–${MAX_KEYCAP_RADIUS} px，当前 ${settings.keycapRadius} px）。`,
        `Adjust keycap corner rounding (${MIN_KEYCAP_RADIUS}–${MAX_KEYCAP_RADIUS} px, current ${settings.keycapRadius} px).`,
      ),
    )
    .addSlider((slider) => {
      slider
        .setLimits(MIN_KEYCAP_RADIUS, MAX_KEYCAP_RADIUS, 1)
        .setValue(clampKeycapRadius(settings.keycapRadius))
        .setDynamicTooltip()
        .onChange((val) => {
          updateObsidianDeviceSettings(app, {
            keycapRadius: clampKeycapRadius(val),
          });
        });
    });

  new Setting(containerEl)
    .setName(t("按键间距", "Key spacing"))
    .setDesc(
      t(
        `调整键帽之间的呼吸间隙档位（${MIN_KEY_GAP}–${MAX_KEY_GAP}，当前 ${settings.keyGap}）。`,
        `Adjust gap density between keycaps (${MIN_KEY_GAP}–${MAX_KEY_GAP}, current ${settings.keyGap}).`,
      ),
    )
    .addSlider((slider) => {
      slider
        .setLimits(MIN_KEY_GAP, MAX_KEY_GAP, 1)
        .setValue(clampKeyGap(settings.keyGap))
        .setDynamicTooltip()
        .onChange((val) => {
          updateObsidianDeviceSettings(app, {
            keyGap: clampKeyGap(val),
          });
        });
    });

  new Setting(containerEl)
    .setName(t("列表项样式", "Shortcut list item style"))
    .setDesc(
      t(
        "切换快捷键列表项为卡片、圆润胶囊或无框极简样式。",
        "Display shortcut list items as cards, pills, or borderless minimal chips.",
      ),
    )
    .addDropdown((dd) => {
      dd.addOption("card", t("卡片", "Card"))
        .addOption("pill", t("胶囊", "Pill"))
        .addOption("minimal", t("极简", "Minimal"))
        .setValue(settings.listItemStyle)
        .onChange((v) => {
          updateObsidianDeviceSettings(app, {
            listItemStyle: v as ListItemVisualStyle,
          });
          options.onRerender();
        });
    });

  new Setting(containerEl)
    .setName(t("省略组合键前置修饰键", "Omit modifier prefix in combo lists"))
    .setDesc(
      t(
        "开启后，Ctrl / Alt / Ctrl + Alt 等修饰键层下方列表统一显示「+ A」，大幅节省横向空间。",
        "Show compact '+ A' badges inside modifier layers instead of repeating 'Ctrl + Alt + A'.",
      ),
    )
    .addToggle((toggle) => {
      toggle.setValue(settings.omitModifierPrefix).onChange((checked) => {
        updateObsidianDeviceSettings(app, { omitModifierPrefix: checked });
      });
    });

  new Setting(containerEl)
    .setName(t("列表显示分类色圆点", "Show category color dots in list"))
    .setDesc(
      t(
        "在每条快捷键列表项左侧显示分类颜色标识圆点。",
        "Show a category color indicator dot beside each shortcut list item.",
      ),
    )
    .addToggle((toggle) => {
      toggle.setValue(settings.showCategoryDot).onChange((checked) => {
        updateObsidianDeviceSettings(app, { showCategoryDot: checked });
      });
    });

  new Setting(containerEl)
    .setName(t("显示层快捷键统计", "Show per-layer shortcut counts"))
    .setDesc(
      t(
        "在每个修饰键层标题旁显示当前层的绑定条数。",
        "Show the number of shortcuts next to each modifier layer title.",
      ),
    )
    .addToggle((toggle) => {
      toggle.setValue(settings.showLayerCounts).onChange((checked) => {
        updateObsidianDeviceSettings(app, { showLayerCounts: checked });
      });
    });

  new Setting(containerEl)
    .setName(t("跨端配置移植", "Portable appearance config"))
    .setDesc(
      t(
        "复制或导入个性化配置 JSON，在 Obsidian、桌面端与网页端之间一键同步。",
        "Copy or import personalization JSON to sync your visual setup across Obsidian, Desktop, and Web.",
      ),
    )
    .addButton((btn) => {
      btn.setButtonText(t("复制配置 JSON", "Copy config JSON")).onClick(() => {
        void (async () => {
          const json = exportPersonalizationJson(getObsidianDeviceSettings(app));
          try {
            await navigator.clipboard.writeText(json);
            new Notice(
              t(
                "已复制个性化配置 JSON，可在桌面端或网页端直接导入",
                "Copied personalization JSON. Paste it in Desktop or Web to import.",
              ),
            );
          } catch {
            new Notice(
              t("复制失败，请检查剪贴板权限", "Failed to copy to clipboard"),
            );
          }
        })();
      });
    })
    .addButton((btn) => {
      btn
        .setButtonText(t("导入配置 JSON", "Import config JSON"))
        .onClick(() => {
          new ImportPersonalizationModal(app, () => options.onRerender()).open();
        });
    });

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
      dd.addOption("auto", t("自动跟随主题", "Auto (follow theme)"))
        .addOption("light", t("浅色", "Light"))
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
    const applyFontPatch = (patch: Partial<FontSetting>) => {
      const latestSettings = getObsidianDeviceSettings(app);
      const nextFont = { ...latestSettings[key], ...patch };
      if (key === "keyLabelFont" || key === "keyActionFont") {
        const elKey = key === "keyLabelFont" ? "label" : "action";
        const prevGrid = latestSettings.keycapGrid;
        updateObsidianDeviceSettings(app, {
          [key]: nextFont,
          keycapGrid: {
            ...prevGrid,
            elements: {
              ...prevGrid.elements,
              [elKey]: { ...prevGrid.elements[elKey], family: nextFont.family, sizePx: nextFont.sizePx },
            },
          },
        });
      } else {
        updateObsidianDeviceSettings(app, { [key]: nextFont });
      }
    };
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
        applyFontPatch({ family: "" });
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
          applyFontPatch({ family: font });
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
          applyFontPatch({ family: val.trim() });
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
            applyFontPatch({ sizePx: Math.round(n) });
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
    16,
  );
  addFontSetting(
    "keyActionFont",
    t("键帽操作描述", "Keycap action font"),
    t(
      "控制已绑定键帽上操作名称的字体与字号（px）。",
      "Font family and size (px) for action names on bound keys.",
    ),
    8,
    15,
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

export class ImportPersonalizationModal extends Modal {
  private readonly onImported: () => void;

  constructor(app: App, onImported: () => void) {
    super(app);
    this.onImported = onImported;
  }

  override onOpen(): void {
    const settings = getObsidianDeviceSettings(this.app);
    const locale = getResolvedLocale(settings.locale);
    const t = (zh: string, en: string) => pickText(locale, zh, en);
    this.setTitle(t("导入个性化配置 JSON", "Import personalization JSON"));
    const { contentEl } = this;
    contentEl.empty();

    contentEl.createEl("p", {
      text: t(
        "粘贴来自桌面端、网页端或其他设备导出的个性化 JSON，仅更新包含的视觉字段，不会影响数据目录等基础配置。",
        "Paste personalization JSON exported from Desktop, Web, or another device. Only included visual fields are updated.",
      ),
      cls: "mkn-modal-sub",
    });

    const textarea = contentEl.createEl("textarea", {
      cls: "mkn-modal-full-input mkn-modal-textarea",
      attr: {
        rows: "8",
        placeholder: '{"schema":"mamekeynote.personalization.v1","settings":{...}}',
      },
    });
    const errorEl = contentEl.createDiv({ cls: "mkn-modal-error" });

    const footer = contentEl.createDiv({ cls: "mkn-modal-footer" });
    const cancelBtn = footer.createEl("button", {
      text: t("取消", "Cancel"),
      attr: { type: "button" },
    });
    cancelBtn.addEventListener("click", () => this.close());

    const applyBtn = footer.createEl("button", {
      text: t("导入并应用", "Import and apply"),
      cls: "mod-cta",
      attr: { type: "button" },
    });
    applyBtn.addEventListener("click", () => {
      const patch = parsePersonalizationJson(textarea.value);
      if (!patch) {
        errorEl.setText(
          t(
            "JSON 格式无效或不包含可识别的个性化配置字段。",
            "Invalid JSON or no recognizable personalization fields found.",
          ),
        );
        return;
      }
      updateObsidianDeviceSettings(this.app, patch);
      new Notice(
        t("已导入并应用个性化配置", "Personalization configuration imported"),
      );
      this.onImported();
      this.close();
    });
  }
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
