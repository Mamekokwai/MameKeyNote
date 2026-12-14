import { Plugin } from "obsidian";
import { CODEBLOCK_LANGUAGE } from "@mamekeynote/core";
import { MameHotkeyRenderChild } from "./codeblockRenderer.js";

export default class MameKeyNotePlugin extends Plugin {
  override async onload(): Promise<void> {
    this.registerMarkdownCodeBlockProcessor(
      CODEBLOCK_LANGUAGE,
      (source, el, ctx) => {
        const child = new MameHotkeyRenderChild(el, this.app, source);
        ctx.addChild(child);
      },
    );
  }
}
