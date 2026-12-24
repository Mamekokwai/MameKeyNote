import { describe, expect, it, vi } from "vitest";
import {
  clampKeycapRadius,
  clampKeyGap,
  clampListColumns,
  escapeXml,
  estimateTextWidth,
  formatKeycapActionLines,
  renderKeymapSvg,
  truncateTextToWidth,
  type Keymap,
} from "../src/index.js";

const SAMPLE_KEYMAP: Keymap = {
  version: 1,
  app: "SolidWorks <2026> & CAD",
  layout: "ansi-87",
  bindings: [
    {
      mods: [],
      code: "KeyF",
      action: "整屏显示全部实体模型并自适应居中",
      note: "视图缩放",
      category: "视图",
    },
    {
      mods: ["Ctrl"],
      code: "KeyS",
      action: "保存 & 导出",
      note: "",
      category: "文件",
    },
    {
      mods: ["Ctrl", "Shift"],
      code: "KeyE",
      action: "拉伸切除",
      note: "特征操作",
      category: "特征",
    },
  ],
};

describe("exportSvg (pure core SVG renderer)", () => {
  it("escapes XML special characters safely", () => {
    expect(escapeXml(`A & B <C> "D" 'E'`)).toBe(
      "A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos;",
    );
  });

  it("handles CJK width estimation and custom injected text measurer for truncation", () => {
    const cnW = estimateTextWidth("整屏显示", 12);
    const enW = estimateTextWidth("View", 12);
    expect(cnW).toBeGreaterThan(enW);

    const customMeasure = vi.fn((text: string, size: number) => text.length * size);
    const truncated = truncateTextToWidth(
      "这是一段非常非常长的中文操作名称",
      60,
      12,
      "sans-serif",
      customMeasure,
    );
    expect(customMeasure).toHaveBeenCalled();
    expect(truncated.endsWith(".")).toBe(true);
    expect(truncated.length).toBeLessThan("这是一段非常非常长的中文操作名称".length);
  });

  it("stiches only expanded/visible layers tightly (omits collapsed middle layer)", () => {
    const full = renderKeymapSvg({
      keymap: SAMPLE_KEYMAP,
      layers: [[], ["Ctrl"], ["Ctrl", "Shift"]],
      includeList: true,
      theme: "light",
    });

    // 模拟 b 层（Ctrl）收起，只输出 a（默认层）和 c（Ctrl+Shift）
    const stitched = renderKeymapSvg({
      keymap: SAMPLE_KEYMAP,
      layers: [[], ["Ctrl", "Shift"]],
      includeList: true,
      theme: "light",
    });

    expect(stitched.layerCount).toBe(2);
    expect(stitched.height).toBeLessThan(full.height);
    expect(stitched.svg).toContain("默认层 · 1 条");
    expect(stitched.svg).toContain("Ctrl + Shift · 1 条");
    expect(stitched.svg).not.toContain("Ctrl · 1 条");
    expect(stitched.svg).not.toContain("保存 &amp; 导出");
    // XML 转义正确
    expect(stitched.svg).toContain("SolidWorks &lt;2026&gt; &amp; CAD");
    // 不包含按钮/搜索框/折叠箭头等交互标签
    expect(stitched.svg).not.toContain("<button");
    expect(stitched.svg).not.toContain("<input");
  });

  it("toggles per-layer binding list and light/dark themes", () => {
    const withList = renderKeymapSvg({
      keymap: SAMPLE_KEYMAP,
      layers: [["Ctrl"]],
      includeList: true,
      theme: "light",
    });
    const withoutList = renderKeymapSvg({
      keymap: SAMPLE_KEYMAP,
      layers: [["Ctrl"]],
      includeList: false,
      theme: "dark",
    });

    expect(withList.height).toBeGreaterThan(withoutList.height);
    expect(withList.svg).toContain("Ctrl + S");
    expect(withoutList.svg).not.toContain("Ctrl + S");
    expect(withList.svg).toContain('fill="#ffffff"');
    expect(withoutList.svg).toContain('fill="#1b1e24"');
  });

  it("formats fourCharMode keycap lines without silent chopping or hard Latin dot truncation", () => {
    expect(formatKeycapActionLines("线条", true)).toEqual({
      lines: ["线条"],
      twoLine: false,
    });
    expect(formatKeycapActionLines("命令板", true)).toEqual({
      lines: ["命令", "板"],
      twoLine: true,
    });
    // 超 4 字时不静默丢弃第 5 字以后，交给键帽实际宽度加省略号
    expect(formatKeycapActionLines("重复上次操作", true)).toEqual({
      lines: ["重复", "上次操作"],
      twoLine: true,
    });
    expect(formatKeycapActionLines("重复上次操作", false)).toEqual({
      lines: ["重复上次操作"],
      twoLine: false,
    });
    // 英文按单词双排（不硬切 6 字符加 `.`；单词标记 wrapSingleWord 由键帽实际宽度处理）
    expect(formatKeycapActionLines("Center Rect", true)).toEqual({
      lines: ["Center", "Rect"],
      twoLine: true,
    });
    expect(formatKeycapActionLines("Circle", true)).toEqual({
      lines: ["Circle"],
      twoLine: false,
      wrapSingleWord: true,
    });
    expect(formatKeycapActionLines("Construction Line", true)).toEqual({
      lines: ["Construction", "Line"],
      twoLine: true,
    });

    const svgFour = renderKeymapSvg({
      keymap: SAMPLE_KEYMAP,
      layers: [[]],
      fourCharMode: true,
      includeList: true,
    });
    // 键帽上拆成「整屏」「显示」两行（长词带省略号），简化描述模式下列表同步显示简化结果
    expect(svgFour.svg).toContain(">整屏</text>");
    expect(svgFour.svg).toContain("显示");

    const svgFull = renderKeymapSvg({
      keymap: SAMPLE_KEYMAP,
      layers: [[]],
      fourCharMode: false,
      includeList: true,
    });
    expect(svgFull.svg).toContain("整屏显示全部实体模型并自适应居中");

    // 英文单长词与 i18n short 渲染校验
    const i18nKeymap: Keymap = {
      version: 1,
      app: "VSCode",
      layout: "ansi-87",
      defaultLocale: "zh",
      bindings: [
        {
          mods: [],
          code: "F8",
          action: "转到下一个错误或警告",
          note: "在诊断列表中跳转",
          category: "导航",
          i18n: {
            zh: {
              action: "转到下一个错误或警告",
              short: "下个错误",
              note: "在诊断列表中跳转",
            },
            en: {
              action: "Go to Next Problem",
              short: "Diagnostics",
              note: "Jump to next error or warning",
            },
          },
        },
      ],
    };
    const svgZhShort = renderKeymapSvg({
      keymap: i18nKeymap,
      layers: [[]],
      locale: "zh",
      fourCharMode: true,
      includeList: true,
    });
    expect(svgZhShort.svg).toContain(">下个</text>");
    expect(svgZhShort.svg).toContain(">错误</text>");
    expect(svgZhShort.svg).toContain("下个错误");

    const svgEnShort = renderKeymapSvg({
      keymap: i18nKeymap,
      layers: [[]],
      locale: "en",
      fourCharMode: true,
      includeList: true,
    });
    // 英文列表显示 Diagnostics，键帽按像素宽度折行（绝不硬切成 Diagn.）
    expect(svgEnShort.svg).not.toContain("Diagn.");
    expect(svgEnShort.svg).toContain("Diagnostics");
    expect(svgEnShort.svg).not.toContain("在诊断列表中跳转");
  });

  it("supports compact flowing list and column-aligned grid list with clamped columns", () => {
    expect(clampListColumns(0)).toBe(1);
    expect(clampListColumns(99)).toBe(6);
    expect(clampListColumns(undefined)).toBe(2);
    expect(clampListColumns(3.6)).toBe(4);

    const multiKeymap: Keymap = {
      version: 1,
      app: "Blender",
      layout: "ansi-87",
      bindings: [
        { mods: [], code: "KeyG", action: "Grab", note: "", category: "" },
        { mods: [], code: "KeyR", action: "Rotate", note: "", category: "" },
        { mods: [], code: "KeyS", action: "Scale", note: "", category: "" },
        { mods: [], code: "KeyE", action: "Extrude", note: "", category: "" },
      ],
    };

    const compactRes = renderKeymapSvg({
      keymap: multiKeymap,
      layers: [[]],
      includeList: true,
      compactList: true,
    });
    const grid3Res = renderKeymapSvg({
      keymap: multiKeymap,
      layers: [[]],
      includeList: true,
      compactList: false,
      listColumns: 3,
    });
    const grid1Res = renderKeymapSvg({
      keymap: multiKeymap,
      layers: [[]],
      includeList: true,
      compactList: false,
      listColumns: 1,
    });

    // 紧凑列表 4 个短项可排在 1 行，3 列对齐需 2 行，1 列对齐需 4 行
    expect(grid3Res.height).toBeGreaterThan(compactRes.height);
    expect(grid1Res.height).toBeGreaterThan(grid3Res.height);
  });

  it("highlights custom modifier keys (e.g. Space) and applies custom categoryColors in SVG", () => {
    const customKeymap: Keymap = {
      version: 1,
      app: "CAD",
      layout: "ansi-87",
      customModifiers: ["Space"],
      categoryColors: { 草图: "#d97706" },
      bindings: [
        {
          mods: ["Space"],
          code: "KeyL",
          action: "直线",
          note: "",
          category: "草图",
        },
      ],
    };

    const res = renderKeymapSvg({
      keymap: customKeymap,
      layers: [["Space"]],
      includeList: true,
    });
    expect(res.svg).toContain("Space · 1 条");
    expect(res.svg).toContain("Space + L");
    expect(res.svg).toContain('fill="#d97706"');
  });

  it("supports omitModifierPrefix and personalized keycap/list visual styles in SVG export", () => {
    expect(clampKeycapRadius(0)).toBe(2);
    expect(clampKeycapRadius(99)).toBe(12);
    expect(clampKeyGap(0)).toBe(1);
    expect(clampKeyGap(99)).toBe(5);

    const sculpted = renderKeymapSvg({
      keymap: SAMPLE_KEYMAP,
      layers: [["Ctrl"], ["Ctrl", "Shift"]],
      includeList: true,
      omitModifierPrefix: true,
      keycapStyle: "sculpted",
      boundKeyStyle: "accent-bar",
      keycapRadius: 10,
      keyGap: 3,
      listItemStyle: "pill",
      showCategoryDot: true,
    });

    expect(sculpted.svg).toContain(">+ S</text>");
    expect(sculpted.svg).toContain(">+ E</text>");
    expect(sculpted.svg).not.toContain(">Ctrl + S</text>");
    expect(sculpted.svg).toContain('rx="10"');
    expect(sculpted.svg).toContain('rx="15"');
    expect(sculpted.svg).toContain("<circle ");

    const tinted = renderKeymapSvg({
      keymap: SAMPLE_KEYMAP,
      layers: [["Ctrl"]],
      includeList: true,
      keycapStyle: "outlined",
      boundKeyStyle: "tinted",
      listItemStyle: "minimal",
    });
    expect(tinted.svg).toContain('fill-opacity="0.14"');
  });

  it("aligns outlined+accent-bar (colored border, no bottom bar), sculpted category skirt, and showCategoryColors toggle in SVG export", () => {
    // 1) 线框 + 色条（极简蓝图 · 方案 B）：取消底部 height="2" 色条，使用分类色作为描边
    const blueprint = renderKeymapSvg({
      keymap: SAMPLE_KEYMAP,
      layers: [["Ctrl"]],
      compactMode: false,
      includeList: false,
      keycapStyle: "outlined",
      boundKeyStyle: "accent-bar",
      showCategoryColors: true,
    });
    expect(blueprint.svg).not.toContain('height="2" rx="1"');
    expect(blueprint.svg).toContain('fill="none" stroke="#1d4f91"');

    // 2) 扁平 + 色条：保留 height="2" 色条，不遮挡文字
    const flatBar = renderKeymapSvg({
      keymap: SAMPLE_KEYMAP,
      layers: [["Ctrl"]],
      compactMode: false,
      includeList: false,
      keycapStyle: "flat",
      boundKeyStyle: "accent-bar",
      showCategoryColors: true,
    });
    expect(flatBar.svg).toContain('height="2" rx="1" fill="#1d4f91"');

    // 3) 拟真机械 + 实心（有分类色）：采用同色相顶面(#dbe8fb)与暗一档裙边(#a6bddd)，不使用默认单色边框(#244b86)
    const sculptedCat = renderKeymapSvg({
      keymap: SAMPLE_KEYMAP,
      layers: [["Ctrl"]],
      compactMode: false,
      includeList: false,
      keycapStyle: "sculpted",
      boundKeyStyle: "solid",
      showCategoryColors: true,
    });
    expect(sculptedCat.svg).toContain('fill="#dbe8fb"');
    expect(sculptedCat.svg).toContain('fill="#a6bddd"');
    expect(sculptedCat.svg).not.toContain('stroke="#244b86"');

    // 4) 关闭 showCategoryColors 时回退到单色主题高亮
    const mono = renderKeymapSvg({
      keymap: SAMPLE_KEYMAP,
      layers: [["Ctrl"]],
      compactMode: false,
      includeList: false,
      keycapStyle: "sculpted",
      boundKeyStyle: "solid",
      showCategoryColors: false,
    });
    expect(mono.svg).toContain('stroke="#244b86"');
    expect(mono.svg).toContain('fill="#2f5fa7"');
  });

  it("estimates uppercase M and W wider than lowercase m and w", () => {
    expect(estimateTextWidth("W", 10)).toBeGreaterThan(estimateTextWidth("w", 10));
    expect(estimateTextWidth("M", 10)).toBeGreaterThan(estimateTextWidth("m", 10));
  });
});
