import { describe, expect, it } from "vitest";
import {
  CodeBlockParseError,
  findReferencingNotes,
  generateInlineCodeBlock,
  generateReferenceCodeBlock,
  parseCodeBlockContent,
  rewriteCodeBlockFileReferences,
  wrapCodeFence,
  type Keymap,
} from "../src/index.js";

const SAMPLE_KEYMAP: Keymap = {
  version: 1,
  app: "SolidWorks",
  layout: "ansi-87",
  bindings: [
    {
      mods: ["Ctrl"],
      code: "KeyS",
      action: "保存",
      note: "包含 ``` 反引号的备注",
      category: "文件",
    },
  ],
};

describe("codeblock parse & generate", () => {
  it("parses reference syntax with .json and .mamekey paths and optional layer", () => {
    const refAll = parseCodeBlockContent("file: 快捷键/SolidWorks.json");
    expect(refAll).toEqual({
      kind: "reference",
      file: "快捷键/SolidWorks.json",
      layer: undefined,
    });

    const refLayer = parseCodeBlockContent(
      "file: 快捷键\\SolidWorks.mamekey\nlayer: Shift + Ctrl",
    );
    expect(refLayer).toEqual({
      kind: "reference",
      file: "快捷键/SolidWorks.mamekey",
      layer: ["Ctrl", "Shift"],
    });

    const refDefault = parseCodeBlockContent(
      "file: demo.json\nlayer: 默认",
    );
    expect(refDefault).toEqual({
      kind: "reference",
      file: "demo.json",
      layer: [],
    });
  });

  it("rejects absolute paths, path traversal, and unsupported extensions", () => {
    expect(() => parseCodeBlockContent("file: /etc/passwd.json")).toThrow(
      CodeBlockParseError,
    );
    expect(() => parseCodeBlockContent("file: ../secret.json")).toThrow(
      CodeBlockParseError,
    );
    expect(() => parseCodeBlockContent("file: notes/keymap.txt")).toThrow(
      CodeBlockParseError,
    );
    expect(() => parseCodeBlockContent("layer: Ctrl")).toThrow(
      CodeBlockParseError,
    );
  });

  it("parses inline JSON syntax with optional view.layer", () => {
    const inline = parseCodeBlockContent(
      JSON.stringify({
        ...SAMPLE_KEYMAP,
        view: { layer: ["Shift", "Ctrl"] },
      }),
    );
    expect(inline.kind).toBe("inline");
    if (inline.kind === "inline") {
      expect(inline.keymap.app).toBe("SolidWorks");
      expect(inline.layer).toEqual(["Ctrl", "Shift"]);
    }
  });

  it("generates reference and inline fenced codeblocks and extends fence length when content has backticks", () => {
    const refBlock = generateReferenceCodeBlock({
      file: "快捷键/SolidWorks.json",
      layer: ["Shift", "Ctrl"],
    });
    expect(refBlock).toBe(
      "```mamehotkey\nfile: 快捷键/SolidWorks.json\nlayer: Ctrl+Shift\n```",
    );

    // SAMPLE_KEYMAP note contains ``` -> outer fence must be ```` (4 backticks)
    const inlineBlock = generateInlineCodeBlock(SAMPLE_KEYMAP, {
      layer: ["Ctrl"],
    });
    expect(inlineBlock.startsWith("````mamehotkey\n")).toBe(true);
    expect(inlineBlock.endsWith("\n````")).toBe(true);

    // Verify round-trip of inner body
    const inner = inlineBlock
      .replace(/^`+mamehotkey\n/, "")
      .replace(/\n`+$/, "");
    const reparsed = parseCodeBlockContent(inner);
    expect(reparsed.kind).toBe("inline");
    if (reparsed.kind === "inline") {
      expect(reparsed.layer).toEqual(["Ctrl"]);
      expect(reparsed.keymap.bindings[0]?.note).toContain("```");
    }

    expect(wrapCodeFence("plain")).toBe("```mamehotkey\nplain\n```");
  });

  it("finds referencing notes and rewrites only matching file: lines", () => {
    const noteA = [
      "# SolidWorks 笔记",
      "```mamehotkey",
      "file: 快捷键/SolidCraft.json",
      "layer: Ctrl",
      "```",
      "正文里的 file: 快捷键/SolidCraft.json 不应被修改。",
    ].join("\n");

    const noteB = [
      "# 其他笔记",
      "```mamehotkey",
      "file: 快捷键/VSCode.json",
      "```",
    ].join("\n");

    const refs = findReferencingNotes("快捷键/SolidCraft.json", [
      { path: "建模/SolidWorks.md", content: noteA },
      { path: "开发/VSCode.md", content: noteB },
    ]);
    expect(refs).toEqual(["建模/SolidWorks.md"]);

    const rewritten = rewriteCodeBlockFileReferences(
      noteA,
      "快捷键/SolidCraft.json",
      "快捷键/SolidWorks.json",
    );
    expect(rewritten.replacedCount).toBe(1);
    expect(rewritten.content).toContain("file: 快捷键/SolidWorks.json\nlayer: Ctrl");
    expect(rewritten.content).toContain(
      "正文里的 file: 快捷键/SolidCraft.json 不应被修改。",
    );
  });

  it("ignores nested markdown examples and supports tilde fences and callout quotes", () => {
    const doc = [
      "````markdown",
      "```mamehotkey",
      "file: 快捷键/SolidCraft.json",
      "```",
      "````",
      "",
      "~~~mamehotkey",
      "file: 快捷键/SolidCraft.json",
      "~~~",
      "",
      "> [!tip] 常用快捷键",
      "> ```mamehotkey",
      "> file: 快捷键/SolidCraft.json",
      "> layer: Shift",
      "> ```",
    ].join("\n");

    const refs = findReferencingNotes("快捷键/SolidCraft.json", [
      { path: "教程.md", content: doc },
    ]);
    expect(refs).toEqual(["教程.md"]);

    const rewritten = rewriteCodeBlockFileReferences(
      doc,
      "快捷键/SolidCraft.json",
      "快捷键/SolidWorks.json",
    );
    expect(rewritten.replacedCount).toBe(2);
    // 嵌套在 ````markdown 示例块里的保持原样
    expect(rewritten.content).toContain(
      "````markdown\n```mamehotkey\nfile: 快捷键/SolidCraft.json\n```\n````",
    );
    // ~~~ 围栏和 > callout 内的均被正确更新
    expect(rewritten.content).toContain(
      "~~~mamehotkey\nfile: 快捷键/SolidWorks.json\n~~~",
    );
    expect(rewritten.content).toContain(
      "> ```mamehotkey\n> file: 快捷键/SolidWorks.json\n> layer: Shift\n> ```",
    );
  });
});
