import { Plugin } from "obsidian";
import { CODEBLOCK_LANGUAGE } from "@mamekeynote/core";
import { getResolvedLocale, pickText } from "@mamekeynote/ui";
import { MameHotkeyRenderChild } from "./codeblockRenderer.js";
import { getObsidianDeviceSettings } from "./deviceSettingsStore.js";
import { createMameHotkeyLivePreviewExtension } from "./livePreviewExtension.js";
import { InsertCodeBlockModal, SoftwareManagerModal } from "./modals.js";
import { MameKeyNoteSettingTab } from "./settingsTab.js";

export default class MameKeyNotePlugin extends Plugin {
  override async onload(): Promise<void> {
    const locale = getResolvedLocale(
      getObsidianDeviceSettings(this.app).locale,
    );
    const t = (zh: string, en: string) => pickText(locale, zh, en);

    this.registerMarkdownCodeBlockProcessor(
      CODEBLOCK_LANGUAGE,
      (source, el, ctx) => {
        const child = new MameHotkeyRenderChild(el, this.app, source);
        ctx.addChild(child);
      },
    );

    // 实时预览下保持面板稳定渲染，光标移入或点击左侧留白不切回源码，仅悬停点击右上角 </> 才编辑源码
    this.registerEditorExtension(
      createMameHotkeyLivePreviewExtension(this.app),
    );

    this.addSettingTab(
      new MameKeyNoteSettingTab(this.app, this, () => {
        new SoftwareManagerModal(this.app).open();
      }),
    );

    this.addCommand({
      id: "insert-mamehotkey-codeblock",
      name: t("插入快捷键代码块", "Insert shortcut code block"),
      callback: () => {
        new InsertCodeBlockModal(this.app).open();
      },
    });

    this.addCommand({
      id: "manage-mamehotkey-files",
      name: t("管理快捷键软件文件", "Manage shortcut software files"),
      callback: () => {
        new SoftwareManagerModal(this.app).open();
      },
    });
  }
}
