import { MarkdownView, Modal, Notice, type App } from "obsidian";
import { createRoot, type Root } from "react-dom/client";
import {
  generateInlineCodeBlock,
  generateReferenceCodeBlock,
  MODIFIER_ORDER,
  normalizeModifiers,
  parseKeymapJson,
  serializeKeymap,
  type KeyboardLayout,
  type Modifier,
} from "@mamekeynote/core";
import { KleImportModal } from "@mamekeynote/ui";
import { ReferenceBlockView } from "./codeblockRenderer.js";
import { getObsidianDeviceSettings } from "./deviceSettingsStore.js";
import {
  createSoftwareFile,
  deleteVaultCustomLayout,
  duplicateSoftwareFile,
  listSoftwareFiles,
  loadVaultCustomLayouts,
  renameSoftwareFile,
  saveVaultCustomLayout,
  scanReferencingNotesInVault,
  trashSoftwareFile,
  type SoftwareFileEntry,
} from "./vaultManager.js";

/**
 * 命令「插入快捷键代码块」：选择或新建软件，选择引用/内嵌与可选层过滤，插入到当前笔记光标处。
 */
export class InsertCodeBlockModal extends Modal {
  private selectedPath = "";
  private mode: "reference" | "inline" = "reference";
  private filterEnabled = false;
  private filterMods: Modifier[] = [];

  constructor(app: App) {
    super(app);
  }

  override onOpen(): void {
    this.renderBody();
  }

  private renderBody(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.setTitle("插入 MameKeyNote 快捷键代码块");

    const { dataDir } = getObsidianDeviceSettings(this.app);
    const files = listSoftwareFiles(this.app, dataDir);
    if (!this.selectedPath && files[0]) {
      this.selectedPath = files[0].path;
    }

    contentEl.createEl("p", {
      text: `当前数据目录：${dataDir}（共 ${files.length} 个软件）`,
      cls: "mkn-modal-sub",
    });

    const row = contentEl.createDiv({ cls: "mkn-modal-row" });

    const select = row.createEl("select", { cls: "mkn-modal-flex-1" });
    if (files.length === 0) {
      select.createEl("option", { value: "", text: "暂无软件文件，请先新建" });
    } else {
      for (const f of files) {
        const opt = select.createEl("option", { value: f.path, text: f.stem });
        if (f.path === this.selectedPath) opt.selected = true;
      }
    }
    select.addEventListener("change", () => {
      this.selectedPath = select.value;
    });

    const newBtn = row.createEl("button", { text: "+ 新建软件" });
    newBtn.addEventListener("click", () => {
      new QuickCreateSoftwareModal(this.app, dataDir, (created) => {
        this.selectedPath = created.path;
        this.renderBody();
      }).open();
    });

    const modeRow = contentEl.createDiv({ cls: "mkn-modal-mode-row" });
    for (const [val, label] of [
      ["reference", "引用写法（可编辑，随文件同步）"],
      ["inline", "内嵌写法（只读快照）"],
    ] as const) {
      const lbl = modeRow.createEl("label", { cls: "mkn-modal-inline-label" });
      const radio = lbl.createEl("input", { type: "radio" });
      radio.name = "mkn-insert-mode";
      radio.checked = this.mode === val;
      radio.addEventListener("change", () => {
        this.mode = val;
      });
      lbl.appendText(label);
    }

    const layerWrap = contentEl.createDiv({ cls: "mkn-modal-layer-wrap" });
    const filterLbl = layerWrap.createEl("label", {
      cls: "mkn-modal-inline-label",
    });
    const filterCheck = filterLbl.createEl("input", { type: "checkbox" });
    filterCheck.checked = this.filterEnabled;
    filterCheck.addEventListener("change", () => {
      this.filterEnabled = filterCheck.checked;
      this.renderBody();
    });
    filterLbl.appendText("仅显示指定修饰键层（不勾选则显示全部有绑定的层）");

    if (this.filterEnabled) {
      const modBox = layerWrap.createDiv({ cls: "mkn-modal-mod-box" });
      for (const mod of MODIFIER_ORDER) {
        const mLbl = modBox.createEl("label", {
          cls: "mkn-modal-inline-label",
        });
        const cb = mLbl.createEl("input", { type: "checkbox" });
        cb.checked = this.filterMods.includes(mod);
        cb.addEventListener("change", () => {
          this.filterMods = cb.checked
            ? normalizeModifiers([...this.filterMods, mod])
            : this.filterMods.filter((m) => m !== mod);
        });
        mLbl.appendText(mod);
      }
    }

    const footer = contentEl.createDiv({ cls: "mkn-modal-footer" });
    const cancelBtn = footer.createEl("button", { text: "取消" });
    cancelBtn.addEventListener("click", () => this.close());

    const insertBtn = footer.createEl("button", {
      text: "插入代码块",
      cls: "mod-cta",
    });
    let insertBusy = false;
    insertBtn.disabled = !this.selectedPath;
    insertBtn.addEventListener("click", () => {
      if (insertBusy) return;
      const target = files.find((f) => f.path === this.selectedPath);
      if (!target) return;

      insertBusy = true;
      insertBtn.disabled = true;
      void (async () => {
        try {
          const layerOption = this.filterEnabled ? this.filterMods : undefined;
          let blockText: string;
          if (this.mode === "reference") {
            blockText = generateReferenceCodeBlock({
              file: target.path,
              layer: layerOption,
            });
          } else {
            const raw = await this.app.vault.read(target.file);
            const keymap = parseKeymapJson(raw);
            const loadedLayouts = await loadVaultCustomLayouts(this.app, dataDir);
            const customLayout =
              keymap.layout !== "ansi-87"
                ? loadedLayouts.layouts[keymap.layout]
                : undefined;
            blockText = generateInlineCodeBlock(keymap, {
              layer: layerOption,
              customLayout,
            });
          }

          const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
          if (
            activeView &&
            activeView.getMode() === "source" &&
            activeView.editor
          ) {
            activeView.editor.replaceSelection(`${blockText}\n`);
            new Notice(`已插入「${target.stem}」快捷键代码块`);
          } else if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(blockText);
            new Notice(
              activeView
                ? "当前处于阅读视图，已将代码块复制到剪贴板，请切换到编辑模式后粘贴"
                : "当前未聚焦笔记编辑器，已将代码块复制到剪贴板",
            );
          } else {
            new Notice("请先打开并切换到 Markdown 编辑视图再插入代码块");
          }
          this.close();
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error);
          new Notice(`插入快捷键代码块失败：${detail}`);
          insertBusy = false;
          insertBtn.disabled = !this.selectedPath;
        }
      })();
    });
  }
}

class QuickCreateSoftwareModal extends Modal {
  private readonly dataDir: string;
  private readonly onCreated: (entry: SoftwareFileEntry) => void;

  constructor(
    app: App,
    dataDir: string,
    onCreated: (entry: SoftwareFileEntry) => void,
  ) {
    super(app);
    this.dataDir = dataDir;
    this.onCreated = onCreated;
  }

  override onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.setTitle("新建快捷键软件文件");

    const input = contentEl.createEl("input", {
      type: "text",
      placeholder: "输入软件名称（支持中文，如：剪映专业版）",
      cls: "mkn-modal-full-input",
    });

    const errEl = contentEl.createDiv({ cls: "mkn-modal-error" });
    const footer = contentEl.createDiv({ cls: "mkn-modal-footer" });

    footer.createEl("button", { text: "取消" }).addEventListener("click", () => {
      this.close();
    });

    const confirmBtn = footer.createEl("button", {
      text: "确认创建",
      cls: "mod-cta",
    });

    let busy = false;
    const submit = async () => {
      if (busy) return;
      busy = true;
      confirmBtn.disabled = true;
      input.disabled = true;
      errEl.setText("");
      try {
        const res = await createSoftwareFile(this.app, this.dataDir, input.value);
        if (!res.ok) {
          errEl.setText(res.error);
          return;
        }
        new Notice(`已新建软件文件：${res.entry.path}`);
        this.onCreated(res.entry);
        this.close();
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        errEl.setText(`创建软件文件失败：${detail}`);
      } finally {
        busy = false;
        confirmBtn.disabled = false;
        input.disabled = false;
      }
    };

    confirmBtn.addEventListener("click", () => void submit());
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void submit();
      }
    });
    window.setTimeout(() => input.focus(), 10);
  }
}

class RenameSoftwareConfirmModal extends Modal {
  private readonly dataDir: string;
  private readonly entry: SoftwareFileEntry;
  private readonly onRenamed: (newPath: string) => void;

  constructor(
    app: App,
    dataDir: string,
    entry: SoftwareFileEntry,
    onRenamed: (newPath: string) => void,
  ) {
    super(app);
    this.dataDir = dataDir;
    this.entry = entry;
    this.onRenamed = onRenamed;
  }

  override onOpen(): void {
    void this.renderAsync();
  }

  private async renderAsync(): Promise<void> {
    const { contentEl } = this;
    contentEl.empty();
    this.setTitle(`重命名软件「${this.entry.stem}」`);

    const loadingEl = contentEl.createEl("p", {
      text: "正在扫描引用该文件的笔记...",
    });
    const affectedNotes = await scanReferencingNotesInVault(
      this.app,
      this.entry.path,
    );
    loadingEl.remove();

    const input = contentEl.createEl("input", {
      type: "text",
      value: this.entry.stem,
      placeholder: "输入新的软件名称（支持中文）",
      cls: "mkn-modal-full-input",
    });

    let updateRefs = affectedNotes.length > 0;
    if (affectedNotes.length > 0) {
      const warn = contentEl.createDiv({ cls: "mkn-modal-warn" });
      warn.createDiv({
        text: `以下 ${affectedNotes.length} 篇笔记引用了「${this.entry.path}」，直接重命名会导致引用失效：`,
      });
      const ul = warn.createEl("ul", { cls: "mkn-modal-list" });
      for (const p of affectedNotes) {
        ul.createEl("li", { text: p });
      }

      const cbLbl = warn.createEl("label", { cls: "mkn-modal-inline-label" });
      const cb = cbLbl.createEl("input", { type: "checkbox" });
      cb.checked = true;
      cb.addEventListener("change", () => {
        updateRefs = cb.checked;
      });
      cbLbl.appendText("同时更新上述笔记中的引用（仅修改对应代码块的 file 行）");
    }

    const errEl = contentEl.createDiv({ cls: "mkn-modal-error" });
    const footer = contentEl.createDiv({ cls: "mkn-modal-footer" });

    footer.createEl("button", { text: "取消" }).addEventListener("click", () => {
      this.close();
    });

    let renameBusy = false;
    const okBtn = footer.createEl("button", {
      text: "确认重命名",
      cls: "mod-cta",
    });
    okBtn.addEventListener("click", () => {
      if (renameBusy) return;
      renameBusy = true;
      okBtn.disabled = true;
      input.disabled = true;
      errEl.setText("");
      void (async () => {
        try {
          const res = await renameSoftwareFile(
            this.app,
            this.dataDir,
            this.entry,
            input.value,
            {
              updateReferences: updateRefs,
              referencingNotePaths: affectedNotes,
            },
          );
          if (!res.ok) {
            errEl.setText(res.error);
            return;
          }
          new Notice(
            res.updatedNotes > 0
              ? `已重命名为 ${res.newPath}，并同步更新 ${res.updatedNotes} 篇笔记引用`
              : `已重命名为 ${res.newPath}`,
          );
          this.onRenamed(res.newPath);
          this.close();
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error);
          errEl.setText(`重命名失败：${detail}`);
        } finally {
          renameBusy = false;
          okBtn.disabled = false;
          input.disabled = false;
        }
      })();
    });

    window.setTimeout(() => input.focus(), 10);
  }
}

class TrashSoftwareConfirmModal extends Modal {
  private readonly entry: SoftwareFileEntry;
  private readonly onTrashed: () => void;

  constructor(app: App, entry: SoftwareFileEntry, onTrashed: () => void) {
    super(app);
    this.entry = entry;
    this.onTrashed = onTrashed;
  }

  override onOpen(): void {
    void this.renderAsync();
  }

  private async renderAsync(): Promise<void> {
    const { contentEl } = this;
    contentEl.empty();
    this.setTitle(`移入回收站：${this.entry.stem}`);

    const loadingEl = contentEl.createEl("p", {
      text: "正在检查引用该文件的笔记...",
    });
    const affectedNotes = await scanReferencingNotesInVault(
      this.app,
      this.entry.path,
    );
    loadingEl.remove();

    contentEl.createEl("p", {
      text: `确定将「${this.entry.path}」移入回收站吗？（不会永久删除，可在回收站找回）`,
    });

    if (affectedNotes.length > 0) {
      const warn = contentEl.createDiv({ cls: "mkn-modal-warn-danger" });
      warn.createDiv({
        text: `注意：以下 ${affectedNotes.length} 篇笔记引用了该文件，删除后这些笔记中的键盘块将失效：`,
      });
      const ul = warn.createEl("ul", { cls: "mkn-modal-list" });
      for (const p of affectedNotes) {
        ul.createEl("li", { text: p });
      }
    }

    const footer = contentEl.createDiv({ cls: "mkn-modal-footer" });
    footer.createEl("button", { text: "取消" }).addEventListener("click", () => {
      this.close();
    });

    let delBusy = false;
    const delBtn = footer.createEl("button", {
      text: "移入回收站",
      cls: "mod-warning",
    });
    delBtn.addEventListener("click", () => {
      if (delBusy) return;
      delBusy = true;
      delBtn.disabled = true;
      void (async () => {
        try {
          await trashSoftwareFile(this.app, this.entry.file);
          new Notice(`已将「${this.entry.stem}」移入回收站`);
          this.onTrashed();
          this.close();
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error);
          new Notice(`移入回收站失败：${detail}`);
          delBusy = false;
          delBtn.disabled = false;
        }
      })();
    });
  }
}

/**
 * 独立使用管理弹窗：在 Obsidian 内完成软件新建、重命名、复制、移入回收站以及全部快捷键编辑。
 */
export class SoftwareManagerModal extends Modal {
  private selectedPath: string | null = null;
  private editorRoot: Root | null = null;

  constructor(app: App) {
    super(app);
  }

  override onOpen(): void {
    this.modalEl.addClass("mkn-modal-wide");
    this.renderManager();
  }

  override onClose(): void {
    if (this.editorRoot) {
      this.editorRoot.unmount();
      this.editorRoot = null;
    }
    this.contentEl.empty();
  }

  private renderManager(): void {
    if (this.editorRoot) {
      this.editorRoot.unmount();
      this.editorRoot = null;
    }

    const { contentEl } = this;
    contentEl.empty();

    const { dataDir } = getObsidianDeviceSettings(this.app);
    const files = listSoftwareFiles(this.app, dataDir);
    if (
      !this.selectedPath ||
      !files.some((f) => f.path === this.selectedPath)
    ) {
      this.selectedPath = files[0]?.path ?? null;
    }
    const activeEntry = files.find((f) => f.path === this.selectedPath) ?? null;

    const topBar = contentEl.createDiv({ cls: "mkn-modal-topbar" });
    const titleWrap = topBar.createDiv();
    titleWrap.createDiv({
      text: "MameKeyNote 快捷键管理",
      cls: "mkn-modal-title",
    });
    titleWrap.createDiv({
      text: `数据目录：${dataDir}（仅扫描顶层文件，忽略 layouts 子目录）`,
      cls: "mkn-modal-sub",
    });

    const actions = topBar.createDiv({ cls: "mkn-modal-actions" });

    const select = actions.createEl("select");
    if (files.length === 0) {
      select.createEl("option", { value: "", text: "暂无软件" });
    } else {
      for (const f of files) {
        const opt = select.createEl("option", { value: f.path, text: f.stem });
        if (f.path === this.selectedPath) opt.selected = true;
      }
    }
    select.addEventListener("change", () => {
      this.selectedPath = select.value || null;
      this.renderManager();
    });

    actions
      .createEl("button", { text: "+ 新建", cls: "mod-cta" })
      .addEventListener("click", () => {
        new QuickCreateSoftwareModal(this.app, dataDir, (created) => {
          this.selectedPath = created.path;
          this.renderManager();
        }).open();
      });

    actions
      .createEl("button", { text: "管理配列" })
      .addEventListener("click", () => {
        new CustomLayoutManagerModal(
          this.app,
          dataDir,
          activeEntry,
          () => this.renderManager(),
        ).open();
      });

    actions
      .createEl("button", { text: "导入 KLE" })
      .addEventListener("click", () => {
        new KleImportObsidianModal(
          this.app,
          dataDir,
          activeEntry,
          () => this.renderManager(),
        ).open();
      });

    if (activeEntry) {
      actions
        .createEl("button", { text: "重命名" })
        .addEventListener("click", () => {
          new RenameSoftwareConfirmModal(
            this.app,
            dataDir,
            activeEntry,
            (newPath) => {
              this.selectedPath = newPath;
              this.renderManager();
            },
          ).open();
        });

      const dupBtn = actions.createEl("button", { text: "复制" });
      let dupBusy = false;
      dupBtn.addEventListener("click", () => {
        if (dupBusy) return;
        dupBusy = true;
        dupBtn.disabled = true;
        void (async () => {
          try {
            const res = await duplicateSoftwareFile(
              this.app,
              dataDir,
              activeEntry,
            );
            if (!res.ok) {
              new Notice(res.error);
              return;
            }
            new Notice(`已复制为：${res.entry.stem}`);
            this.selectedPath = res.entry.path;
            this.renderManager();
          } catch (error) {
            const detail =
              error instanceof Error ? error.message : String(error);
            new Notice(`复制软件失败：${detail}`);
          } finally {
            dupBusy = false;
            dupBtn.disabled = false;
          }
        })();
      });

      actions
        .createEl("button", { text: "删除", cls: "mod-warning" })
        .addEventListener("click", () => {
          new TrashSoftwareConfirmModal(this.app, activeEntry, () => {
            this.selectedPath = null;
            this.renderManager();
          }).open();
        });
    }

    const host = contentEl.createDiv({ cls: "mkn-modal-host" });
    if (!activeEntry) {
      host.createEl("p", {
        text: "当前数据目录暂无软件文件，点击上方「+ 新建」开始记录快捷键。",
      });
      return;
    }

    this.editorRoot = createRoot(host);
    this.editorRoot.render(
      <ReferenceBlockView app={this.app} filePath={activeEntry.path} />,
    );
  }
}

class KleImportObsidianModal extends Modal {
  private readonly dataDir: string;
  private readonly activeEntry: SoftwareFileEntry | null;
  private readonly editingLayout: KeyboardLayout | null;
  private readonly onDone: () => void;
  private root: Root | null = null;

  constructor(
    app: App,
    dataDir: string,
    activeEntry: SoftwareFileEntry | null,
    onDone: () => void,
    editingLayout: KeyboardLayout | null = null,
  ) {
    super(app);
    this.dataDir = dataDir;
    this.activeEntry = activeEntry;
    this.editingLayout = editingLayout;
    this.onDone = onDone;
  }

  override onOpen(): void {
    this.modalEl.addClass("mkn-modal-kle");
    this.contentEl.empty();
    this.root = createRoot(this.contentEl);
    this.root.render(
      <KleImportModal
        editingLayout={this.editingLayout}
        showApplyCheckbox={Boolean(this.activeEntry)}
        onClose={() => this.close()}
        onSaveLayout={async (layout, applyToCurrent) => {
          try {
            const savedPath = await saveVaultCustomLayout(
              this.app,
              this.dataDir,
              layout,
            );
            if (!this.editingLayout && applyToCurrent && this.activeEntry) {
              await this.app.vault.process(this.activeEntry.file, (raw) => {
                const parsed = parseKeymapJson(raw);
                return serializeKeymap({ ...parsed, layout: layout.id });
              });
            }
            new Notice(
              this.editingLayout
                ? `已更新自定义配列：${layout.name}`
                : `已保存自定义配列：${savedPath}`,
            );
            this.onDone();
            this.close();
          } catch (error) {
            const detail =
              error instanceof Error ? error.message : String(error);
            new Notice(`保存 KLE 配列失败：${detail}`);
          }
        }}
      />,
    );
  }

  override onClose(): void {
    if (this.root) {
      this.root.unmount();
      this.root = null;
    }
    this.contentEl.empty();
  }
}

class TrashCustomLayoutConfirmModal extends Modal {
  private readonly dataDir: string;
  private readonly layout: KeyboardLayout;
  private readonly activeEntry: SoftwareFileEntry | null;
  private readonly onDeleted: () => void;

  constructor(
    app: App,
    dataDir: string,
    layout: KeyboardLayout,
    activeEntry: SoftwareFileEntry | null,
    onDeleted: () => void,
  ) {
    super(app);
    this.dataDir = dataDir;
    this.layout = layout;
    this.activeEntry = activeEntry;
    this.onDeleted = onDeleted;
  }

  override onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.setTitle(`删除自定义配列：${this.layout.name}`);

    contentEl.createEl("p", {
      text: `将把 ${this.dataDir}/layouts/${this.layout.id}.json 移入回收站；若当前软件正在使用此配列，将自动切回 ANSI 87 键 (TKL)。`,
      cls: "mkn-modal-sub",
    });

    const footer = contentEl.createDiv({ cls: "mkn-modal-footer" });
    footer
      .createEl("button", { text: "取消" })
      .addEventListener("click", () => this.close());
    const delBtn = footer.createEl("button", {
      text: "确认移入回收站",
      cls: "mod-warning",
    });
    delBtn.addEventListener("click", () => {
      delBtn.disabled = true;
      void (async () => {
        try {
          await deleteVaultCustomLayout(this.app, this.dataDir, this.layout.id);
          if (this.activeEntry) {
            await this.app.vault.process(this.activeEntry.file, (raw) => {
              const parsed = parseKeymapJson(raw);
              if (parsed.layout !== this.layout.id) return raw;
              return serializeKeymap({ ...parsed, layout: "ansi-87" });
            });
          }
          new Notice(`已删除自定义配列：${this.layout.name}`);
          this.onDeleted();
          this.close();
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error);
          new Notice(`删除自定义配列失败：${detail}`);
          delBtn.disabled = false;
        }
      })();
    });
  }
}

class CustomLayoutManagerModal extends Modal {
  private readonly dataDir: string;
  private readonly activeEntry: SoftwareFileEntry | null;
  private readonly onChanged: () => void;

  constructor(
    app: App,
    dataDir: string,
    activeEntry: SoftwareFileEntry | null,
    onChanged: () => void,
  ) {
    super(app);
    this.dataDir = dataDir;
    this.activeEntry = activeEntry;
    this.onChanged = onChanged;
  }

  override onOpen(): void {
    this.modalEl.addClass("mkn-modal-medium");
    void this.renderList();
  }

  private async renderList(): Promise<void> {
    const { contentEl } = this;
    contentEl.empty();
    this.setTitle("管理自定义 KLE 配列");

    contentEl.createEl("p", {
      text: `目录：${this.dataDir}/layouts/（支持编辑键位、改名或移入回收站）`,
      cls: "mkn-modal-sub",
    });

    const loaded = await loadVaultCustomLayouts(this.app, this.dataDir);
    const layouts = Object.values(loaded.layouts).sort((a, b) =>
      a.name.localeCompare(b.name, "zh-Hans-CN"),
    );

    if (layouts.length === 0) {
      contentEl.createEl("p", {
        text: "暂无自定义配列，点击下方「导入 KLE」添加。",
        cls: "mkn-modal-sub",
      });
    } else {
      for (const layout of layouts) {
        const row = contentEl.createDiv({ cls: "mkn-modal-row" });
        const info = row.createDiv({ cls: "mkn-modal-flex-1" });
        info.createDiv({ text: layout.name });
        info.createDiv({
          text: `${layout.id} · ${layout.keys.length} 键`,
          cls: "mkn-modal-sub",
        });

        const rowActions = row.createDiv({ cls: "mkn-modal-actions" });
        if (this.activeEntry) {
          const applyBtn = rowActions.createEl("button", { text: "应用" });
          applyBtn.addEventListener("click", () => {
            const targetFile = this.activeEntry!.file;
            applyBtn.disabled = true;
            void (async () => {
              try {
                await this.app.vault.process(targetFile, (raw) => {
                  const parsed = parseKeymapJson(raw);
                  return serializeKeymap({ ...parsed, layout: layout.id });
                });
                new Notice(`已切换当前软件配列为：${layout.name}`);
                this.onChanged();
              } catch (error) {
                const detail =
                  error instanceof Error ? error.message : String(error);
                new Notice(`切换配列失败：${detail}`);
              } finally {
                applyBtn.disabled = false;
              }
            })();
          });
        }

        rowActions
          .createEl("button", { text: "编辑" })
          .addEventListener("click", () => {
            new KleImportObsidianModal(
              this.app,
              this.dataDir,
              this.activeEntry,
              () => {
                this.onChanged();
                void this.renderList();
              },
              layout,
            ).open();
          });

        rowActions
          .createEl("button", { text: "删除", cls: "mod-warning" })
          .addEventListener("click", () => {
            new TrashCustomLayoutConfirmModal(
              this.app,
              this.dataDir,
              layout,
              this.activeEntry,
              () => {
                this.onChanged();
                void this.renderList();
              },
            ).open();
          });
      }
    }

    const errorEntries = Object.entries(loaded.errors);
    if (errorEntries.length > 0) {
      const warn = contentEl.createDiv({ cls: "mkn-modal-warn" });
      warn.createDiv({ text: `有 ${errorEntries.length} 个配列文件解析失败：` });
      const ul = warn.createEl("ul", { cls: "mkn-modal-list" });
      for (const [id, msg] of errorEntries) {
        ul.createEl("li", { text: `${id}.json：${msg}` });
      }
    }

    const footer = contentEl.createDiv({ cls: "mkn-modal-footer" });
    footer
      .createEl("button", { text: "+ 导入 KLE", cls: "mod-cta" })
      .addEventListener("click", () => {
        new KleImportObsidianModal(
          this.app,
          this.dataDir,
          this.activeEntry,
          () => {
            this.onChanged();
            void this.renderList();
          },
        ).open();
      });
    footer
      .createEl("button", { text: "关闭" })
      .addEventListener("click", () => this.close());
  }
}
