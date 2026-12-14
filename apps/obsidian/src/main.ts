import { Plugin } from "obsidian";
import { CODEBLOCK_LANGUAGE } from "@mamekeynote/core";
import { MameHotkeyRenderChild } from "./codeblockRenderer.js";
import { InsertCodeBlockModal, SoftwareManagerModal } from "./modals.js";
import { MameKeyNoteSettingTab } from "./settingsTab.js";

export default class MameKeyNotePlugin extends Plugin {
  override async onload(): Promise<void> {
    this.registerMarkdownCodeBlockProcessor(
      CODEBLOCK_LANGUAGE,
      (source, el, ctx) => {
        const child = new MameHotkeyRenderChild(el, this.app, source);
        ctx.addChild(child);
      },
    );

    this.addSettingTab(
      new MameKeyNoteSettingTab(this.app, this, () => {
        new SoftwareManagerModal(this.app).open();
      }),
    );

    this.addCommand({
      id: "insert-mamehotkey-codeblock",
      name: "插入快捷键代码块",
      callback: () => {
        new InsertCodeBlockModal(this.app).open();
      },
    });

    this.addCommand({
      id: "manage-mamehotkey-files",
      name: "管理快捷键软件文件",
      callback: () => {
        new SoftwareManagerModal(this.app).open();
      },
    });
  }
}
