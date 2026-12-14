import {
  RangeSetBuilder,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  WidgetType,
  type DecorationSet,
} from "@codemirror/view";
import { editorLivePreviewField, type App } from "obsidian";
import { createRoot, type Root } from "react-dom/client";
import { renderMameHotkeyTree } from "./codeblockRenderer.js";

interface BlockRange {
  readonly from: number;
  readonly to: number;
}

interface FoundHotkeyBlock extends BlockRange {
  readonly body: string;
}

const unlockSourceEditEffect = StateEffect.define<BlockRange | null>();

/**
 * 记录用户通过点击右上角 `</>` 按钮显式解锁源码编辑的代码块范围。
 * 光标移出该范围后自动清空并恢复可视化渲染；
 * 普通移动光标或点击面板左侧留白不会触发解锁，彻底避免误切回源码模式。
 */
const editingBlockField = StateField.define<BlockRange | null>({
  create: () => null,
  update(value, tr) {
    let next = value;
    if (next && tr.docChanged) {
      next = {
        from: tr.changes.mapPos(next.from),
        to: tr.changes.mapPos(next.to, 1),
      };
    }
    for (const effect of tr.effects) {
      if (effect.is(unlockSourceEditEffect)) {
        next = effect.value;
      }
    }
    if (next && tr.selection) {
      const { from, to } = tr.selection.main;
      if (to < next.from || from > next.to) {
        next = null;
      }
    }
    return next;
  },
});

function findTopLevelMameHotkeyBlocks(state: EditorState): FoundHotkeyBlock[] {
  const blocks: FoundHotkeyBlock[] = [];
  const doc = state.doc;
  const totalLines = doc.lines;
  let lineNo = 1;

  while (lineNo <= totalLines) {
    const line = doc.line(lineNo);
    const openMatch = line.text.match(/^(\s*)(`{3,}|~{3,})([^\r\n]*)$/);
    if (!openMatch) {
      lineNo += 1;
      continue;
    }

    const fence = openMatch[2]!;
    const fenceChar = fence[0]!;
    const fenceLen = fence.length;
    const info = (openMatch[3] ?? "").trim();

    if (fenceChar === "`" && info.includes("`")) {
      lineNo += 1;
      continue;
    }

    const isMameHotkey = /^mamehotkey$/i.test(info);
    let closeLineNo = -1;
    for (let j = lineNo + 1; j <= totalLines; j += 1) {
      const candidate = doc.line(j).text;
      const closeMatch = candidate.match(/^\s*(`{3,}|~{3,})\s*$/);
      if (
        closeMatch &&
        closeMatch[1]![0] === fenceChar &&
        closeMatch[1]!.length >= fenceLen
      ) {
        closeLineNo = j;
        break;
      }
    }

    if (closeLineNo === -1) {
      break;
    }

    if (isMameHotkey) {
      const closeLine = doc.line(closeLineNo);
      const bodyLines: string[] = [];
      for (let k = lineNo + 1; k < closeLineNo; k += 1) {
        bodyLines.push(doc.line(k).text);
      }
      blocks.push({
        from: line.from,
        to: closeLine.to,
        body: bodyLines.join("\n"),
      });
    }

    // 无论是否为 mamehotkey，都跳到闭合行之后（自动忽略嵌套在 markdown 示例块内的代码块）
    lineNo = closeLineNo + 1;
  }

  return blocks;
}

class MameHotkeyLiveWidget extends WidgetType {
  private readonly app: App;
  private readonly body: string;
  private readonly from: number;
  private readonly to: number;
  private root: Root | null = null;

  constructor(app: App, body: string, from: number, to: number) {
    super();
    this.app = app;
    this.body = body;
    this.from = from;
    this.to = to;
  }

  override eq(other: WidgetType): boolean {
    return (
      other instanceof MameHotkeyLiveWidget &&
      other.body === this.body &&
      other.from === this.from &&
      other.to === this.to
    );
  }

  override toDOM(view: EditorView): HTMLElement {
    const host = document.createElement("div");
    host.className = "mkn-live-widget-host";

    const bodyEl = document.createElement("div");
    bodyEl.className = "mkn-live-widget-body";
    host.appendChild(bodyEl);

    // 仅鼠标悬停在面板内部时于右上角显现 `</>` 源码编辑按钮
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "mkn-live-source-btn";
    editBtn.setAttribute("aria-label", "编辑代码块源码");
    editBtn.setAttribute("title", "编辑代码块源码");
    editBtn.textContent = "</>";
    editBtn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    editBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      view.dispatch({
        effects: unlockSourceEditEffect.of({ from: this.from, to: this.to }),
        selection: { anchor: this.from },
      });
      view.focus();
    });
    host.appendChild(editBtn);

    this.root = createRoot(bodyEl);
    this.root.render(renderMameHotkeyTree(this.app, this.body));
    return host;
  }

  override ignoreEvent(): boolean {
    return true;
  }

  override destroy(): void {
    if (this.root) {
      this.root.unmount();
      this.root = null;
    }
  }
}

export function createMameHotkeyLivePreviewExtension(app: App): Extension {
  const decorationsField = StateField.define<DecorationSet>({
    create(state) {
      return buildDecorations(app, state);
    },
    update(prev, tr) {
      const wasLive = tr.startState.field(editorLivePreviewField, false);
      const isLive = tr.state.field(editorLivePreviewField, false);
      const prevEdit = tr.startState.field(editingBlockField, false);
      const nextEdit = tr.state.field(editingBlockField, false);
      if (tr.docChanged || wasLive !== isLive || prevEdit !== nextEdit) {
        return buildDecorations(app, tr.state);
      }
      return prev;
    },
    provide: (field) => EditorView.decorations.from(field),
  });

  return [editingBlockField, decorationsField];
}

function buildDecorations(app: App, state: EditorState): DecorationSet {
  if (!state.field(editorLivePreviewField, false)) {
    return Decoration.none;
  }
  const editing = state.field(editingBlockField, false);
  const blocks = findTopLevelMameHotkeyBlocks(state);
  const builder = new RangeSetBuilder<Decoration>();

  for (const block of blocks) {
    if (editing && editing.from <= block.to && editing.to >= block.from) {
      continue;
    }
    builder.add(
      block.from,
      block.to,
      Decoration.replace({
        widget: new MameHotkeyLiveWidget(app, block.body, block.from, block.to),
        block: true,
      }),
    );
  }

  return builder.finish();
}
