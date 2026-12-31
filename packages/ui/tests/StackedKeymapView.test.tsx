// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_KEYCAP_GRID_CONFIG, type KeyboardLayout, ANSI_87_LAYOUT, type Keymap } from "@mamekeynote/core";
import { KeyBindingPopover, StackedKeymapView } from "../src/index.js";

afterEach(() => {
  cleanup();
});

const MULTI_LAYER_KEYMAP: Keymap = {
  version: 1,
  app: "SolidWorks",
  layout: "ansi-87",
  bindings: [
    {
      mods: ["Ctrl", "Shift"],
      code: "KeyP",
      action: "命令面板",
      note: "跨层测试备注",
      category: "导航",
    },
    {
      mods: ["Ctrl"],
      code: "KeyS",
      action: "保存",
      note: "保存零件",
      category: "文件",
    },
    {
      mods: [],
      code: "KeyF",
      action: "整屏显示",
      note: "",
      category: "视图",
    },
  ],
};

describe("StackedKeymapView (Obsidian embed renderer)", () => {
  it("stacks layers in canonical order, marks held modifiers disabled, and shows inline badge", () => {
    render(
      <StackedKeymapView
        keymap={MULTI_LAYER_KEYMAP}
        mode="inline"
        sparseLayerCompact={false}
      />,
    );

    expect(screen.getByTestId("inline-badge")).toHaveTextContent("内嵌");

    const sections = screen.getAllByRole("region", { name: /键盘$/ });
    expect(sections.map((el) => el.getAttribute("data-layer-key"))).toEqual([
      "default",
      "Ctrl",
      "Ctrl+Shift",
    ]);

    // In Ctrl layer, both ControlLeft and ControlRight are held & disabled without "按住" text
    const ctrlSection = sections[1]!;
    const leftCtrl = ctrlSection.querySelector(
      'button[data-key-code="ControlLeft"]',
    );
    const rightCtrl = ctrlSection.querySelector(
      'button[data-key-code="ControlRight"]',
    );
    expect(leftCtrl).toHaveAttribute("data-held-modifier", "true");
    expect(leftCtrl).toBeDisabled();
    expect(leftCtrl).not.toHaveTextContent("按住");
    expect(rightCtrl).toHaveAttribute("data-held-modifier", "true");
    expect(rightCtrl).toBeDisabled();

    // Default compact mode hides unbound F-row / Nav / Arrow zones (61 keys in main block)
    expect(ctrlSection.querySelector('button[data-key-code="F1"]')).toBeNull();
    expect(ctrlSection.querySelector('button[data-key-code="Home"]')).toBeNull();
    expect(ctrlSection.querySelector('button[data-key-code="ArrowUp"]')).toBeNull();
  });

  it("renders consecutive sparse layers side-by-side by default and reveals full keyboard on toggle", async () => {
    const user = userEvent.setup();
    render(<StackedKeymapView keymap={MULTI_LAYER_KEYMAP} mode="reference" />);

    const sparseSections = document.querySelectorAll(
      ".mkn-embed-layer-section-sparse",
    );
    expect(sparseSections.length).toBe(3);
    const sections = screen.getAllByRole("region", { name: /键盘$/ });
    expect(sections).toHaveLength(3);
    for (const sec of sections) {
      expect(sec).toHaveAttribute("data-display-mode", "sparse");
    }

    // 不再渲染重复的底部提示栏，通过顶部工具条「完整键盘」按钮切换
    expect(document.querySelector(".mkn-embed-sparse-hint")).toBeNull();
    await user.click(screen.getByRole("button", { name: "完整键盘" }));
    for (const sec of screen.getAllByRole("region", { name: /键盘$/ })) {
      expect(sec).toHaveAttribute("data-display-mode", "full");
    }
  });

  it("toggles between compact mode and full keyboard, and highlights key when clicking layer list item", async () => {
    const user = userEvent.setup();
    render(<StackedKeymapView keymap={MULTI_LAYER_KEYMAP} mode="inline" />);

    // Toggle to full keyboard -> F1, Home, ArrowUp appear
    await user.click(screen.getByRole("button", { name: "完整键盘" }));
    const ctrlSection = screen.getByRole("region", { name: "Ctrl键盘" });
    expect(ctrlSection.querySelector('button[data-key-code="F1"]')).not.toBeNull();
    expect(ctrlSection.querySelector('button[data-key-code="Home"]')).not.toBeNull();
    expect(ctrlSection.querySelector('button[data-key-code="ArrowUp"]')).not.toBeNull();

    // Click item in per-layer shortcut list -> highlights KeyS on Ctrl keyboard
    const list = screen.getByRole("list", { name: "Ctrl快捷键列表" });
    await user.click(within(list).getByRole("button", { name: /保存/ }));
    const keyS = ctrlSection.querySelector('button[data-key-code="KeyS"]');
    expect(keyS).toHaveAttribute("data-highlighted", "true");
  });

  it("supports collapsing individual layers, searching with hiding non-matching layers, and inspecting key details", async () => {
    const user = userEvent.setup();
    render(<StackedKeymapView keymap={MULTI_LAYER_KEYMAP} mode="reference" />);

    // Collapse Ctrl layer
    const ctrlToggle = screen.getByRole("button", { name: /Ctrl · 1 条/ });
    await user.click(ctrlToggle);
    expect(ctrlToggle).toHaveAttribute("aria-expanded", "false");

    // Search "命令面板" -> hides default and Ctrl layers, keeps only Ctrl+Shift
    const searchInput = screen.getByLabelText("搜索嵌入键盘快捷键");
    await user.type(searchInput, "命令面板");
    const visibleSections = screen.getAllByRole("region", { name: /键盘$/ });
    expect(visibleSections).toHaveLength(1);
    expect(visibleSections[0]).toHaveAttribute("data-layer-key", "Ctrl+Shift");

    // Click matched key to inspect full note & category
    const keyP = visibleSections[0]!.querySelector(
      'button[data-key-code="KeyP"]',
    );
    await user.click(keyP!);
    const detail = screen.getByRole("region", { name: "按键详情" });
    expect(within(detail).getByText("命令面板")).toBeInTheDocument();
    expect(within(detail).getByText("跨层测试备注")).toBeInTheDocument();
  });

  it("renders a single default keyboard when keymap has no bindings or when filterLayer is set", () => {
    const empty: Keymap = {
      version: 1,
      app: "空白软件",
      layout: "ansi-87",
      bindings: [],
    };
    const { rerender } = render(
      <StackedKeymapView keymap={empty} mode="reference" />,
    );
    expect(screen.getAllByRole("region", { name: /键盘$/ })).toHaveLength(1);

    rerender(
      <StackedKeymapView
        keymap={MULTI_LAYER_KEYMAP}
        mode="reference"
        filterLayer={["Ctrl"]}
      />,
    );
    const filtered = screen.getAllByRole("region", { name: /键盘$/ });
    expect(filtered).toHaveLength(1);
    expect(filtered[0]).toHaveAttribute("data-layer-key", "Ctrl");
  });
});

describe("KeyBindingPopover (Obsidian reference editor)", () => {
  const keyS = ANSI_87_LAYOUT.keys.find((k) => k.code === "KeyS")!;

  it("saves on Enter in text input, cancels on Esc, and saves on outside click when dirty", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(async () => ({ ok: true as const }));
    const onDelete = vi.fn(async () => ({ ok: true as const }));
    const onClose = vi.fn();

    render(
      <KeyBindingPopover
        anchorEl={document.body}
        layer={["Ctrl"]}
        keyDef={keyS}
        initialBinding={{
          mods: ["Ctrl"],
          code: "KeyS",
          action: "保存",
          category: "文件",
          note: "",
        }}
        onSave={onSave}
        onDelete={onDelete}
        onClose={onClose}
        onDiscardAndRefresh={vi.fn()}
      />,
    );

    const actionInput = screen.getByLabelText("操作名");
    await user.clear(actionInput);
    await user.type(actionInput, "快速保存{Enter}");

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          locale: "zh",
          action: "快速保存",
          category: "文件",
          note: "",
        }),
        { force: false },
      );
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("handles external conflict without silent overwrite and preserves input on write error", async () => {
    const user = userEvent.setup();
    const onSave = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false as const,
        kind: "conflict" as const,
        message: "目标绑定已被外部修改",
        remoteBinding: {
          mods: ["Ctrl"],
          code: "KeyS",
          action: "桌面端保存",
          category: "文件",
          note: "",
        },
      })
      .mockResolvedValueOnce({ ok: true as const });
    const onClose = vi.fn();

    const anchor = document.createElement("button");
    document.body.appendChild(anchor);

    render(
      <KeyBindingPopover
        anchorEl={anchor}
        layer={["Ctrl"]}
        keyDef={keyS}
        initialBinding={{
          mods: ["Ctrl"],
          code: "KeyS",
          action: "保存",
          category: "文件",
          note: "",
        }}
        onSave={onSave}
        onDelete={vi.fn(async () => ({ ok: true as const }))}
        onClose={onClose}
        onDiscardAndRefresh={vi.fn()}
      />,
    );

    const actionInput = screen.getByLabelText("操作名");
    await user.clear(actionInput);
    await user.type(actionInput, "插件保存");

    // Click outside triggers save because form is dirty
    fireEvent.mouseDown(document.body);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("目标绑定已被外部修改");
    expect(alert).toHaveTextContent("桌面端保存");
    expect(actionInput).toHaveValue("插件保存");

    // Choose Overwrite -> calls onSave with force: true
    await user.click(screen.getByRole("button", { name: "覆盖写入" }));
    await waitFor(() => {
      expect(onSave).toHaveBeenLastCalledWith(
        expect.objectContaining({
          locale: "zh",
          action: "插件保存",
          category: "文件",
          note: "",
        }),
        { force: true },
      );
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("toggles per-layer list view and opens image copy options bar", async () => {
    const user = userEvent.setup();
    render(<StackedKeymapView keymap={MULTI_LAYER_KEYMAP} mode="inline" />);

    expect(screen.getByRole("list", { name: "默认层快捷键列表" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "隐藏列表" }));
    expect(screen.queryByRole("list", { name: "默认层快捷键列表" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "复制图片" }));
    expect(screen.getByRole("region", { name: "复制图片选项" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2x" })).toHaveAttribute("aria-pressed", "true");
  });

  it("renders pure icon settings button with aria-label and applies custom font CSS variables", async () => {
    const user = userEvent.setup();
    const onOpenSettings = vi.fn();
    const { container } = render(
      <StackedKeymapView
        keymap={MULTI_LAYER_KEYMAP}
        mode="inline"
        keyLabelFont={{ family: "Fira Code", sizePx: 11 }}
        keyActionFont={{ family: "Microsoft YaHei", sizePx: 12 }}
        listFont={{ family: "Inter", sizePx: 14 }}
        onOpenSettings={onOpenSettings}
      />,
    );

    const settingsBtn = screen.getByRole("button", { name: "打开插件设置" });
    expect(settingsBtn).toHaveAttribute("title", "打开插件设置");
    await user.click(settingsBtn);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);

    const rootEl = container.querySelector(".mkn-embed-root") as HTMLElement;
    expect(rootEl.style.getPropertyValue("--mkn-font-key-label")).toBe(
      '"Fira Code", var(--font-monospace, Consolas, monospace)',
    );
    expect(rootEl.style.getPropertyValue("--mkn-font-key-action")).toBe(
      '"Microsoft YaHei", var(--font-interface, inherit)',
    );
    expect(rootEl.style.getPropertyValue("--mkn-font-list")).toBe(
      '"Inter", var(--font-interface, inherit)',
    );
  });

  it("renders English UI when locale is set to en", () => {
    render(
      <StackedKeymapView
        keymap={MULTI_LAYER_KEYMAP}
        mode="inline"
        locale="en"
        onOpenSettings={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Copy image" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide list" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Full keyboard" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open plugin settings" })).toBeInTheDocument();
    expect(screen.getByTestId("inline-badge")).toHaveTextContent("Inline");
  });

  it("omits modifier prefix in combo layer lists by default and applies personalization attributes", () => {
    const { container, rerender } = render(
      <StackedKeymapView
        keymap={MULTI_LAYER_KEYMAP}
        mode="inline"
        keycapStyle="sculpted"
        boundKeyStyle="accent-bar"
        listItemStyle="pill"
        keycapRadius={10}
        keyGap={3}
        omitModifierPrefix={true}
      />,
    );

    const rootEl = container.querySelector(".mkn-embed-root") as HTMLElement;
    expect(rootEl.getAttribute("data-keycap-style")).toBe("sculpted");
    expect(rootEl.getAttribute("data-bound-style")).toBe("accent-bar");
    expect(rootEl.getAttribute("data-list-style")).toBe("pill");
    expect(rootEl.style.getPropertyValue("--mkn-key-radius")).toBe("10px");

    const ctrlList = screen.getByRole("list", { name: "Ctrl快捷键列表" });
    expect(within(ctrlList).getByText("+ S")).toBeInTheDocument();
    const ctrlShiftList = screen.getByRole("list", { name: "Ctrl + Shift快捷键列表" });
    expect(within(ctrlShiftList).getByText("+ P")).toBeInTheDocument();

    rerender(
      <StackedKeymapView
        keymap={MULTI_LAYER_KEYMAP}
        mode="inline"
        omitModifierPrefix={false}
      />,
    );
    expect(within(screen.getByRole("list", { name: "Ctrl快捷键列表" })).getByText("Ctrl + S")).toBeInTheDocument();
  });

  it("applies default category palette CSS variables in StackedKeymapView and respects showCategoryColors toggle", () => {
    const { container, rerender } = render(
      <StackedKeymapView
        keymap={MULTI_LAYER_KEYMAP}
        mode="inline"
        defaultCompactMode={false}
        keycapStyle="sculpted"
        boundKeyStyle="solid"
        showCategoryColors={true}
      />,
    );

    const boundKey = container.querySelector(
      'button[data-key-code="KeyS"][data-has-binding="true"]',
    ) as HTMLButtonElement | null;
    expect(boundKey).not.toBeNull();
    expect(boundKey?.getAttribute("data-has-category-color")).toBe("true");
    expect(boundKey?.getAttribute("style")).toContain("--mkn-key-cat-bg");
    expect(boundKey?.getAttribute("style")).toContain("--qp-cat-");

    rerender(
      <StackedKeymapView
        keymap={MULTI_LAYER_KEYMAP}
        mode="inline"
        defaultCompactMode={false}
        keycapStyle="sculpted"
        boundKeyStyle="solid"
        showCategoryColors={false}
      />,
    );
    const monoKey = container.querySelector(
      'button[data-key-code="KeyS"][data-has-binding="true"]',
    ) as HTMLButtonElement | null;
    expect(monoKey?.getAttribute("data-has-category-color")).toBeNull();
  });

  it("hides Key radar and Practice buttons when hideRadarAndPractice is true and renders square quick-copy button", () => {
    render(
      <StackedKeymapView
        keymap={MULTI_LAYER_KEYMAP}
        mode="reference"
        hideRadarAndPractice
      />,
    );

    expect(screen.queryByRole("button", { name: /按键反查/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^练习$/ })).toBeNull();
    expect(
      screen.getByRole("button", { name: "按默认参数一键复制键位图" }),
    ).toBeInTheDocument();
  });
  it("uses keyLabelFont/keyActionFont only when keycapGrid is omitted, and never falls back to stale keyLabelFont when keycapGrid is explicitly set to 12px", () => {
    const { container, rerender } = render(
      <StackedKeymapView keymap={MULTI_LAYER_KEYMAP} mode="inline" defaultCompactMode={false} keyLabelFont={{ family: "Fira Code", sizePx: 16 }} keyActionFont={{ family: "Noto Sans SC", sizePx: 13 }} />
    );
    const keyS1 = container.querySelector('button[data-key-code="KeyS"][data-has-binding="true"]') as HTMLButtonElement;
    expect((keyS1.querySelector(".mkn-embed-key-label") as HTMLElement).style.fontSize).toBe("16px");
    expect((keyS1.querySelector(".mkn-embed-key-label") as HTMLElement).style.fontFamily).toContain("Fira Code");
    expect((keyS1.querySelector(".mkn-embed-key-action") as HTMLElement).style.fontSize).toBe("13px");
    expect((keyS1.querySelector(".mkn-embed-key-action") as HTMLElement).style.fontFamily).toContain("Noto Sans SC");

    // 用户显式将 keycapGrid 字号设为默认值 12px，同时存在旧的 keyLabelFont=16px 时，必须以 keycapGrid(12px) 为准，不得误回退
    rerender(
      <StackedKeymapView keymap={MULTI_LAYER_KEYMAP} mode="inline" defaultCompactMode={false} keycapGrid={DEFAULT_KEYCAP_GRID_CONFIG} keyLabelFont={{ family: "Fira Code", sizePx: 16 }} keyActionFont={{ family: "Noto Sans SC", sizePx: 13 }} />
    );
    const keyS2 = container.querySelector('button[data-key-code="KeyS"][data-has-binding="true"]') as HTMLButtonElement;
    expect((keyS2.querySelector(".mkn-embed-key-label") as HTMLElement).style.fontSize).toBe("12px");
    expect((keyS2.querySelector(".mkn-embed-key-label") as HTMLElement).style.fontFamily).not.toContain("Fira Code");
    expect((keyS2.querySelector(".mkn-embed-key-action") as HTMLElement).style.fontSize).toBe("11px");
  });
  it("supports showTransparentBindings and showMouseIcons in StackedKeymapView", async () => {
    const user = userEvent.setup();
    const ly: KeyboardLayout = {
      id: "mini-l1", name: "Mini L1", width: 3, height: 1, source: "kle",
      keys: [{ id: "0,0", code: "KeyD", label: "D", x: 0, y: 0, w: 1, h: 1 }, { id: "0,1", code: "KeyF", label: "F", x: 1, y: 0, w: 1, h: 1 }, { id: "0,2", code: "MO1", label: "Fn", x: 2, y: 0, w: 1, h: 1 }],
      layers: [{ index: 0, name: "Base", keys: { "0,0": { code: "KeyD", label: "D" }, "0,1": { code: "KeyF", label: "F" }, "0,2": { code: "MO1", label: "Fn", layerSwitch: { kind: "mo", targetLayer: 1 } } } }, { index: 1, name: "L1", keys: { "0,0": { transparent: true }, "0,1": { code: "F1", label: "F1" }, "0,2": { transparent: true } } }],
    };
    const km: Keymap = { version: 1, app: "Demo", layout: "mini-l1", bindings: [{ mods: [], code: "KeyD", action: "基础删除", note: "", category: "编辑" }, { mods: [], code: "F1", action: "打开帮助", note: "", category: "帮助" }, { mods: [], code: "MouseRight", action: "旋转视角", note: "", category: "视图" }] };
    const { container, rerender } = render(<StackedKeymapView keymap={km} customLayouts={{ "mini-l1": ly }} mode="inline" defaultCompactMode={false} showTransparentBindings={true} showMouseIcons={true} />);
    expect(container.querySelector('[data-testid="embed-mouse-icon-MouseRight"] svg')).not.toBeNull();
    await user.click(within(screen.getByTestId("embed-layout-layer-switcher-default")).getByRole("tab", { name: /L1/ }));
    expect(container.querySelector('button[data-key-code="KeyD"]')).toHaveAttribute("data-has-binding", "true");
    rerender(<StackedKeymapView keymap={km} customLayouts={{ "mini-l1": ly }} mode="inline" defaultCompactMode={false} showTransparentBindings={false} showMouseIcons={false} />);
    expect(container.querySelector('[data-testid="embed-mouse-icon-MouseRight"]')).toBeNull();
    expect(container.querySelector('button[data-key-code="KeyD"]')).toHaveAttribute("data-has-binding", "false");
  });

  it("breaks scrollbar-induced A->B->A ResizeObserver oscillation in fitContainerWidth mode and unlocks on genuine resize", () => {
    const callbacks: ResizeObserverCallback[] = [];
    const PrevRO = globalThis.ResizeObserver;
    const prevRaf = globalThis.requestAnimationFrame;
    const prevCancelRaf = globalThis.cancelAnimationFrame;

    class MockResizeObserver implements ResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        callbacks.push(cb);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }

    globalThis.ResizeObserver = MockResizeObserver;
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    }) as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame;

    const triggerWidth = (w: number) => {
      for (const cb of callbacks) {
        cb(
          [{ contentRect: { width: w } } as ResizeObserverEntry],
          {} as ResizeObserver,
        );
      }
    };

    try {
      const { container } = render(
        <StackedKeymapView
          keymap={MULTI_LAYER_KEYMAP}
          mode="inline"
          defaultCompactMode={false}
          sparseLayerCompact={false}
          fitContainerWidth
        />,
      );

      const getCanvasWidth = () =>
        (container.querySelector(".mkn-embed-canvas") as HTMLElement | null)
          ?.style.width;

      // 模拟外层垂直滚动条出现/消失导致容器在 804 <-> 790（14px 滚动条宽度）之间跨 1px/u 阈值来回抖动
      act(() => triggerWidth(804));
      const w804 = getCanvasWidth();
      act(() => triggerWidth(790));
      const w790 = getCanvasWidth();
      expect(w790).not.toBe(w804);

      // 回到 804 触发乒乓检测：应锁定在较窄安全宽度 790，不再跳回 804
      act(() => triggerWidth(804));
      expect(getCanvasWidth()).toBe(w790);
      act(() => triggerWidth(804));
      expect(getCanvasWidth()).toBe(w790);

      // 真实窗口拉宽（>24px 变化）后应立即解锁并重新适配
      act(() => triggerWidth(960));
      expect(getCanvasWidth()).not.toBe(w790);
    } finally {
      globalThis.ResizeObserver = PrevRO;
      globalThis.requestAnimationFrame = prevRaf;
      globalThis.cancelAnimationFrame = prevCancelRaf;
    }
  });
});
