// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_KEYCAP_GRID_CONFIG,
  type Binding,
  type KeycapGridConfig,
  type KeyboardLayout,
  type KeyDef,
  type SearchMatch,
} from "@mamekeynote/core";
import { KeyboardView } from "../src/index.js";

afterEach(() => {
  cleanup();
});

function makeKey(code: string, x: number, y: number): KeyDef {
  return { code, label: code, x, y, w: 1, h: 1 };
}

/** 自定义 KLE 小配列：首行从 y=0 起（数字行，非 F 行），无右侧导航区。 */
const SMALL_KLE_LAYOUT: KeyboardLayout = {
  id: "kle-small",
  name: "Small KLE",
  source: "kle",
  width: 4,
  height: 2,
  keys: [
    makeKey("Digit1", 0, 0),
    makeKey("Digit2", 1, 0),
    makeKey("KeyA", 0, 1),
    makeKey("KeyB", 1, 1),
  ],
};

function binding(code: string, category: string): Binding {
  return { mods: [], code, action: "动作", note: "", category };
}

describe("KeyboardView", () => {
  it("紧凑模式不裁剪自定义 KLE 小布局的全部按键", () => {
    const bindings = [binding("Digit1", "文件")];
    render(
      <KeyboardView
        layout={SMALL_KLE_LAYOUT}
        activeMods={[]}
        layerBindings={bindings}
        selectedCode={null}
        searchMatches={[]}
        onSelectKey={vi.fn()}
        compactMode
        sparseLayerCompact={false}
      />,
    );
    // 四个键全部保留：F 行判据（y<1）不得误伤首行数字键。
    for (const code of ["Digit1", "Digit2", "KeyA", "KeyB"]) {
      expect(
        document.querySelector(`[data-key-code="${code}"]`),
      ).not.toBeNull();
    }
  });

  it("用户显式自定义的分类色在关闭分类着色时仍生效", () => {
    const presetHex = "#be123c"; // 内置 12 档色板槽位 4
    const arbitraryHex = "#112233"; // 非预设任意自定义色
    render(
      <KeyboardView
        layout={SMALL_KLE_LAYOUT}
        activeMods={[]}
        layerBindings={[
          binding("Digit1", "预设类"),
          binding("Digit2", "任意自定义类"),
        ]}
        selectedCode={null}
        searchMatches={[]}
        onSelectKey={vi.fn()}
        categoryColors={{ 预设类: presetHex, 任意自定义类: arbitraryHex }}
        showCategoryColors={false}
      />,
    );
    const presetCap = document.querySelector(
      '[data-key-code="Digit1"]',
    ) as HTMLElement | null;
    expect(presetCap).not.toBeNull();
    expect(presetCap!.style.backgroundColor).toBe("var(--qp-cat-4-bg)");

    const arbitraryCap = document.querySelector(
      '[data-key-code="Digit2"]',
    ) as HTMLElement | null;
    expect(arbitraryCap).not.toBeNull();
    // 任意自定义色（非 12 档内置槽位）在浅色模式下输出 rgba(r, g, b, 0.14)。
    expect(arbitraryCap!.style.backgroundColor).toContain("rgba(17, 34, 51");
  });

  it("默认开启分类着色，有分类的绑定按键渲染对应分类色变量", () => {
    render(
      <KeyboardView
        layout={SMALL_KLE_LAYOUT}
        activeMods={[]}
        layerBindings={[binding("Digit1", "草图")]}
        selectedCode={null}
        searchMatches={[]}
        onSelectKey={vi.fn()}
      />,
    );
    const cap = document.querySelector(
      '[data-key-code="Digit1"]',
    ) as HTMLElement | null;
    expect(cap).not.toBeNull();
    expect(cap!.style.backgroundColor).toBe("var(--qp-cat-3-bg)");
    expect(cap!.style.color).toBe("var(--qp-cat-3-fg)");
  });

  it("关闭分类着色且无自定义色时保持主色浅底（无内联背景色）", () => {
    render(
      <KeyboardView
        layout={SMALL_KLE_LAYOUT}
        activeMods={[]}
        layerBindings={[binding("Digit1", "文件")]}
        selectedCode={null}
        searchMatches={[]}
        onSelectKey={vi.fn()}
        showCategoryColors={false}
      />,
    );
    const cap = document.querySelector(
      '[data-key-code="Digit1"]',
    ) as HTMLElement | null;
    expect(cap!.style.backgroundColor).toBe("");
    expect(cap!.classList.contains("qp-keycap-bound")).toBe(true);
  });

  it("跨层搜索命中时显示层提示徽章", () => {
    const match: SearchMatch = {
      binding: binding("Digit1", "文件"),
      layerKey: "Ctrl",
      layerLabel: "Ctrl",
      keyLabel: "Digit1",
      matchedFields: ["action"],
    };
    const { rerender } = render(
      <KeyboardView
        layout={SMALL_KLE_LAYOUT}
        activeMods={[]}
        layerBindings={[binding("Digit1", "文件")]}
        selectedCode={null}
        searchMatches={[match]}
        onSelectKey={vi.fn()}
      />,
    );
    const cap = document.querySelector(
      '[data-key-code="Digit1"]',
    ) as HTMLElement | null;
    expect(cap!.getAttribute("data-search-match")).toBe("other");
    const badge = cap!.querySelector(".qp-keycap-other-badge");
    expect(badge).not.toBeNull();
    expect(badge).toHaveTextContent("C");
    expect(badge).toHaveAttribute("title", "Ctrl");

    rerender(
      <KeyboardView
        layout={SMALL_KLE_LAYOUT}
        activeMods={[]}
        layerBindings={[binding("Digit1", "文件")]}
        selectedCode={null}
        searchMatches={[match]}
        compactModifierBadge={false}
        onSelectKey={vi.fn()}
      />,
    );
    const fullBadge = document.querySelector(
      '[data-key-code="Digit1"] .qp-keycap-other-badge',
    );
    expect(fullBadge).toHaveTextContent("Ctrl");
  });

  it("紧凑模式裁剪标准布局的无绑定 F 区", () => {
    const fullLayout: KeyboardLayout = {
      id: "ansi-test",
      name: "TKL",
      width: 18.25,
      height: 6.25,
      keys: [
        makeKey("Escape", 0, 0),
        makeKey("F1", 2, 0),
        makeKey("PrintScreen", 15.25, 0),
        makeKey("Digit1", 0, 1.25),
        makeKey("KeyA", 0, 2.25),
      ],
    };
    render(
      <KeyboardView
        layout={fullLayout}
        activeMods={[]}
        layerBindings={[binding("Digit1", "文件")]}
        selectedCode={null}
        searchMatches={[]}
        onSelectKey={vi.fn()}
        compactMode
        sparseLayerCompact={false}
      />,
    );
    // F 区与右侧导航区无绑定 -> 被裁；主区按键保留。
    expect(document.querySelector('[data-key-code="Escape"]')).toBeNull();
    expect(document.querySelector('[data-key-code="F1"]')).toBeNull();
    expect(document.querySelector('[data-key-code="PrintScreen"]')).toBeNull();
    expect(
      document.querySelector('[data-key-code="Digit1"]'),
    ).not.toBeNull();
    expect(document.querySelector('[data-key-code="KeyA"]')).not.toBeNull();
  });

  it("键帽副符号默认隐藏，开启后才以弱化灰色渲染", () => {
    const layout: KeyboardLayout = {
      id: "kle-sublabel",
      name: "Sublabel KLE",
      source: "kle",
      width: 2,
      height: 1,
      keys: [
        {
          code: "Digit1",
          label: "1",
          subLabel: "!",
          x: 0,
          y: 0,
          w: 1,
          h: 1,
        },
      ],
    };
    const props = {
      layout,
      activeMods: [],
      layerBindings: [],
      selectedCode: null,
      searchMatches: [],
      onSelectKey: vi.fn(),
    };
    const view = render(<KeyboardView {...props} />);
    expect(document.querySelector(".qp-keycap-sublabel")).toBeNull();

    view.rerender(<KeyboardView {...props} showSubLabels />);
    const sub = document.querySelector(".qp-keycap-sublabel");
    expect(sub).toHaveTextContent("!");
  });

  it("包围盒扣除 minX，左侧起点不与画布错位", () => {
    const layout: KeyboardLayout = {
      id: "kle-offset",
      name: "Offset KLE",
      source: "kle",
      width: 6,
      height: 2,
      keys: [
        makeKey("Digit1", 3, 1),
        makeKey("Digit2", 4, 1),
      ],
    };
    render(
      <KeyboardView
        layout={layout}
        activeMods={[]}
        layerBindings={[]}
        selectedCode={null}
        searchMatches={[]}
        onSelectKey={vi.fn()}
      />,
    );
    const canvas = screen.getByRole("group") as HTMLElement;
    // 包围盒宽 2u、高 1u；首键 x=3 必须映射为 left 0%，而不是 150%。
    // 固定 1u 基准（默认 medium 54px）下画布为 108px × 54px。
    expect(canvas.style.width).toBe("108px");
    expect(canvas.style.height).toBe("54px");
    const key = document.querySelector(
      '[data-key-code="Digit1"]',
    )!.parentElement as HTMLElement;
    expect(key.style.left).toBe("0%");
    expect(key.style.top).toBe("0%");
  });

  it("画布尺寸随可见按键动态计算而非写死 15u", () => {
    render(
      <KeyboardView
        layout={SMALL_KLE_LAYOUT}
        activeMods={[]}
        layerBindings={[]}
        selectedCode={null}
        searchMatches={[]}
        onSelectKey={vi.fn()}
        compactMode
      />,
    );
    const canvas = screen.getByRole("group") as HTMLElement;
    // 小布局包围盒宽 2u、高 2u，固定 1u 基准（默认 medium 54px）下画布为 108px × 108px。
    expect(canvas.style.width).toBe("108px");
    expect(canvas.style.height).toBe("108px");
  });

  it("稀疏层模式下仅渲染已绑定键、修饰键标蓝不计入绑定数，并提供开启完整键盘提示", () => {
    const onEnableFull = vi.fn();
    render(
      <KeyboardView
        layout={SMALL_KLE_LAYOUT}
        activeMods={["Ctrl"]}
        layerBindings={[binding("KeyA", "编辑"), binding("Digit1", "文件")]}
        selectedCode={null}
        searchMatches={[]}
        onSelectKey={vi.fn()}
        compactMode
        sparseLayerCompact
        sparseLayerThreshold={6}
        onEnableFullKeyboard={onEnableFull}
      />,
    );

    const stage = document.querySelector(".qp-keyboard-stage");
    expect(stage).toHaveAttribute("data-display-mode", "sparse");
    // 仅渲染 2 个已绑定键，按先上后下再左到右排序（Digit1 在 y=0，KeyA 在 y=1）
    const keys = Array.from(document.querySelectorAll("button[data-key-code]"));
    expect(keys.map((k) => k.getAttribute("data-key-code"))).toEqual([
      "Digit1",
      "KeyA",
    ]);
    // 修饰键前缀标蓝显示
    expect(document.querySelector(".qp-sparse-mod-badge")).toHaveTextContent(
      "Ctrl",
    );
    // 不再渲染舞台底部重复的「开启完整键盘」提示条（由舞台工具条开关统一控制）
    expect(document.querySelector(".qp-sparse-hint-bar")).toBeNull();
    expect(screen.queryByRole("button", { name: "开启完整键盘" })).toBeNull();
  });

  it("显式传入 keycapGrid 时优先采用网格字号/字重且描述不串染键帽字体", () => {
    const customGrid: KeycapGridConfig = {
      ...DEFAULT_KEYCAP_GRID_CONFIG,
      elements: {
        ...DEFAULT_KEYCAP_GRID_CONFIG.elements,
        label: { family: "JetBrains Mono", weight: 700, sizePx: 15 },
        action: { family: "", weight: 500, sizePx: 12 },
      },
    };
    render(
      <KeyboardView
        layout={SMALL_KLE_LAYOUT}
        activeMods={[]}
        layerBindings={[binding("KeyA", "编辑")]}
        selectedCode={null}
        searchMatches={[]}
        onSelectKey={vi.fn()}
        keycapGrid={customGrid}
        keyLabelFont={{ family: "LegacyFont", sizePx: 11 }}
        keyActionFont={{ family: "LegacyAction", sizePx: 9 }}
      />,
    );

    const keyBtn = document.querySelector(
      'button[data-key-code="KeyA"]',
    ) as HTMLElement;
    const labelSpan = keyBtn.querySelector(".qp-keycap-label") as HTMLElement;
    const actionSpan = keyBtn.querySelector(".qp-keycap-action") as HTMLElement;

    expect(labelSpan.style.fontSize).toBe("15px");
    expect(labelSpan.style.fontFamily).toContain("JetBrains Mono");
    expect(actionSpan.style.fontSize).toBe("12px");
    expect(actionSpan.style.fontFamily).toBe("var(--qp-font-sans)");
  });

  it("超长键帽操作名使用单个英文句号 '.' 省略（中英文一致）", () => {
    render(
      <KeyboardView
        layout={SMALL_KLE_LAYOUT}
        activeMods={[]}
        layerBindings={[
          {
            mods: [],
            code: "KeyA",
            action: "缩小时间轴缩放比例",
            note: "",
            category: "播放",
          },
          {
            mods: [],
            code: "Digit1",
            action: "SynchronizeTimelineZoom",
            note: "",
            category: "Tools",
          },
        ]}
        selectedCode={null}
        searchMatches={[]}
        onSelectKey={vi.fn()}
        fourCharMode={false}
      />,
    );

    const zhText = document
      .querySelector('button[data-key-code="KeyA"] .qp-keycap-action-text')
      ?.textContent?.trim();
    const enText = document
      .querySelector('button[data-key-code="Digit1"] .qp-keycap-action-text')
      ?.textContent?.trim();

    expect(zhText).toMatch(/\.$/);
    expect(zhText).not.toContain("...");
    expect(zhText).not.toContain("…");
    expect(enText).toMatch(/\.$/);
    expect(enText).not.toContain("...");
    expect(enText).not.toContain("…");
  });
});
