// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  ANSI_87_LAYOUT,
  type KeyboardLayout,
  type Keymap,
  type Storage,
} from "@mamekeynote/core";
import { AppShell, StackedKeymapView } from "../src/index.js";

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  Object.defineProperty(navigator, "language", {
    value: "zh-CN",
    configurable: true,
  });
  if (typeof window.localStorage?.clear === "function") {
    window.localStorage.clear();
  }
});

function createNy43Layout(): KeyboardLayout {
  return {
    id: "ny43",
    name: "NY43",
    width: 8,
    height: 2,
    source: "kle",
    keys: [
      { id: "0,0", matrix: [0, 0], code: "Escape", label: "Esc", x: 0, y: 0, w: 1, h: 1 },
      { id: "0,1", matrix: [0, 1], code: "KeyQ", label: "Q", x: 1, y: 0, w: 1, h: 1 },
      { id: "0,2", matrix: [0, 2], code: "KeyT", label: "T", x: 2, y: 0, w: 1, h: 1 },
      { id: "0,3", matrix: [0, 3], code: "KeyR", label: "R", x: 3, y: 0, w: 1, h: 1 },
      { id: "0,4", matrix: [0, 4], code: "KeyE", label: "E", x: 4, y: 0, w: 1, h: 1 },
      { id: "1,0", matrix: [1, 0], code: "ControlLeft", label: "Ctrl", x: 0, y: 1, w: 1, h: 1, isModifier: true, modifier: "Ctrl" },
      { id: "1,1", matrix: [1, 1], code: "TT1", label: "TT1", x: 1, y: 1, w: 2, h: 1 },
      { id: "1,2", matrix: [1, 2], code: "TT2", label: "TT2", x: 3, y: 1, w: 2, h: 1 },
    ],
    layers: [
      {
        index: 0,
        name: "Base",
        keys: {
          "1,1": { code: "TT1", label: "TT1", layerSwitch: { kind: "tt", targetLayer: 1 } },
          "1,2": { code: "TT2", label: "TT2", layerSwitch: { kind: "mo", targetLayer: 2 } },
        },
      },
      {
        index: 1,
        name: "L1",
        keys: {
          "0,2": { code: "F1", label: "F1" },
          "0,4": { blocked: true },
          "1,0": { transparent: true },
        },
      },
      {
        index: 2,
        name: "L2",
        keys: {
          "0,3": { code: "F12", label: "F12" },
          "1,0": { code: "AudioVolumeMute", label: "Mute" },
        },
      },
    ],
  };
}

function createMemoryStorage(initial: Record<string, Keymap>): {
  storage: Storage;
  saveSpy: ReturnType<typeof vi.fn>;
} {
  const data = new Map<string, Keymap>(
    Object.entries(initial).map(([k, v]) => [k, structuredClone(v)]),
  );
  const saveSpy = vi.fn(async (name: string, km: Keymap) => {
    data.set(name, structuredClone(km));
  });
  return {
    storage: {
      list: async () => Array.from(data.keys()),
      load: async (name: string) => structuredClone(data.get(name)!),
      save: saveSpy,
    },
    saveSpy,
  };
}

describe("Multi-layer keyboard UI integration (stage 1a-2)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.localStorage?.clear();
  });

  it("supports layout layer switching, path badges, modifier-unavailable vs missing warnings, manual mapping add/remove, and auto-reset on switching to ANSI 87", async () => {
    const user = userEvent.setup();
    const ny43 = createNy43Layout();
    const keymap: Keymap = {
      version: 1,
      app: "SolidCraft",
      layout: "ny43",
      bindings: [
        { mods: [], code: "KeyQ", action: "圆心直径", note: "", category: "草图" },
        { mods: [], code: "F1", action: "帮助文档", note: "", category: "软件" },
        { mods: [], code: "F24", action: "自定义宏", note: "", category: "软件" },
        { mods: ["Ctrl"], code: "F12", action: "导出配置", note: "", category: "软件" },
      ],
    };
    const { storage } = createMemoryStorage({ SolidCraft: keymap });
    const saveLayoutSpy = vi.fn(async () => undefined);

    render(
      <AppShell
        storage={storage}
        autoSaveDelayMs={20}
        loadCustomLayouts={async () => ({
          layouts: { ny43 },
          errors: {},
        })}
        saveCustomLayout={saveLayoutSpy}
      />,
    );

    const overview = await screen.findByRole("region", { name: "本层快捷键总览" });

    // 1) F1 经由 TT1+T 可达：不在警告组，在「软件」组并显示 ⟨TT1+T⟩；F24 在警告组显示「当前配列没有这个键」
    await waitFor(() => {
      expect(within(overview).getByTestId("binding-path-badge-F1")).toHaveTextContent(
        "⟨TT1+T⟩",
      );
    });
    const warningGroup = within(overview).getByTestId(
      "layer-category-group-__orphan_warning__",
    );
    expect(within(warningGroup).getByTestId("binding-missing-badge-F24")).toHaveTextContent(
      "当前配列没有这个键",
    );
    expect(within(warningGroup).queryByText("帮助文档")).not.toBeInTheDocument();

    // 2) 配列层分段控件仅在存在经由换层绑定时出现，切换到 L1：
    // 先验证稀疏模式下仅聚焦显示激活换层键 TT1 + 当前层原生绑定键 F1（不列出透明穿透的 KeyQ），
    // 再切到「全配列」验证完整键帽重画（T -> F1，TT1 高亮，Esc 透明淡显，E 阻断不可点）
    const switcher = screen.getByTestId("workbench-layout-layer-switcher");
    await user.click(within(switcher).getByRole("tab", { name: /L1/ }));
    expect(document.querySelector('[data-layer-switch-active="true"]')).not.toBeNull();
    expect(document.querySelector('button[data-key-code="F1"]')).not.toBeNull();
    expect(document.querySelector('button[data-key-code="KeyQ"]')).toBeNull();

    await user.click(screen.getByRole("switch", { name: "完整键盘" }));
    const f1KeyBtn = document.querySelector('button[data-key-code="F1"]') as HTMLButtonElement | null;
    expect(f1KeyBtn).not.toBeNull();
    const tt1KeyBtn = document.querySelector('button[data-layer-switch-active="true"]') as HTMLButtonElement | null;
    expect(tt1KeyBtn).not.toBeNull();
    // 宽键帽 (2u) 保留完整状态文案，且副文案由带 ellipsis 的内层 span 包裹
    expect(tt1KeyBtn?.querySelector(".qp-keycap-action-text")).toHaveTextContent(
      "按住 / 已切换",
    );
    const escKeyBtn = document.querySelector('button[data-key-code="Escape"]') as HTMLButtonElement | null;
    expect(escKeyBtn?.getAttribute("data-layer-transparent")).toBe("true");
    const blockedBtn = document.querySelector('button[data-layer-blocked="true"]') as HTMLButtonElement | null;
    expect(blockedBtn).not.toBeNull();
    expect(blockedBtn?.disabled).toBe(true);

    // 点击当前激活的换层键不误触发选中
    await user.click(tt1KeyBtn!);
    expect(screen.queryByTestId("sidebar-layer-path-info")).not.toBeInTheDocument();

    // 点击 L1 映射键 F1 正确选中并展示路径详情，且底部显示「删除绑定」按钮（即使 F1 不在基础层 layout.keys 中）
    await user.click(f1KeyBtn!);
    expect(screen.getByTestId("sidebar-layer-path-info")).toHaveTextContent("⟨TT1+T⟩");
    expect(screen.getByRole("button", { name: "删除绑定" })).toBeInTheDocument();

    // 3) 切到 Ctrl 层：Ctrl+F12 在 L2 下 Ctrl 被覆盖 -> 警告组内显示琥珀色「该路径下 Ctrl 不可用」，而非「当前配列没有这个键」
    await user.click(screen.getByRole("button", { name: /^Ctrl\s+\d+$/ }));
    await waitFor(() => {
      expect(screen.getByTestId("binding-mod-unavail-badge-F12")).toHaveTextContent(
        "切层时无法同时按 Ctrl",
      );
    });
    // Ctrl 层虽无可用 layered 绑定，但工作台保留已定义非基础层入口（不显示绑定计数），便于直接切入录入
    const ctrlSwitcher = screen.getByTestId("workbench-layout-layer-switcher");
    expect(within(ctrlSwitcher).getByRole("tab", { name: "L1" })).toBeInTheDocument();
    expect(within(ctrlSwitcher).getByRole("tab", { name: "L2" })).toBeInTheDocument();

    // 4) 切回默认层，为缺失键 F24 添加手动映射，随后移除该配列映射
    await user.click(screen.getByRole("button", { name: /^默认\s+\d+$/ }));
    const f24Bubble = within(overview).getByTestId("binding-missing-badge-F24").closest("button")!;
    await user.click(f24Bubble);
    await user.click(screen.getByTestId("open-manual-mapping-btn"));
    const form = screen.getByTestId("manual-mapping-form");
    await user.click(within(form).getByRole("button", { name: "保存映射" }));

    await waitFor(() => {
      expect(saveLayoutSpy).toHaveBeenCalled();
      expect(within(overview).getByTestId("binding-path-badge-F24")).toBeInTheDocument();
      expect(within(overview).queryByTestId("binding-missing-badge-F24")).not.toBeInTheDocument();
    });

    // 移除手动映射后恢复为「当前配列没有这个键」
    await user.click(screen.getByTestId("remove-manual-mapping-btn"));
    await waitFor(() => {
      expect(within(overview).getByTestId("binding-missing-badge-F24")).toBeInTheDocument();
    });

    // 5) 切换到普通无层配列 ANSI 87：路径标签与配列层分段控件全部消失
    const layoutTrigger = screen.getByRole("combobox", { name: "切换键盘配列" });
    await user.click(layoutTrigger);
    await user.click(screen.getByRole("option", { name: "ANSI 87 键 (TKL)" }));
    await waitFor(() => {
      expect(screen.queryByTestId("workbench-layout-layer-switcher")).not.toBeInTheDocument();
      expect(screen.queryByTestId("binding-path-badge-F1")).not.toBeInTheDocument();
    });
  });

  it("renders per-card layout layer switcher in StackedKeymapView only on cards with layered bindings and distinguishes modifier-unavailable vs missing", async () => {
    const user = userEvent.setup();
    const ny43 = createNy43Layout();
    const keymap: Keymap = {
      version: 1,
      app: "SolidCraft",
      layout: "ny43",
      bindings: [
        { mods: [], code: "KeyQ", action: "圆心直径", note: "", category: "草图" },
        { mods: [], code: "F1", action: "帮助文档", note: "", category: "软件" },
        { mods: [], code: "F24", action: "自定义宏", note: "", category: "软件" },
        { mods: ["Ctrl"], code: "F12", action: "导出配置", note: "", category: "软件" },
        { mods: ["Alt"], code: "KeyQ", action: "仅基础键", note: "", category: "软件" },
      ],
    };

    const { rerender } = render(
      <StackedKeymapView
        keymap={keymap}
        mode="inline"
        customLayouts={{ ny43 }}
        defaultCompactMode={false}
      />,
    );

    // 默认层卡片有 F1（L1）-> 显示配列层分段控件；Alt 层卡片无换层绑定 -> 不显示
    const defaultSwitcher = screen.getByTestId("embed-layout-layer-switcher-default");
    expect(defaultSwitcher).toBeInTheDocument();
    expect(screen.queryByTestId("embed-layout-layer-switcher-Alt")).not.toBeInTheDocument();

    // 列表区分：F1 路径标签、F12 修饰键不可用、F24 当前配列没有这个键；且只读模式无手动映射写入按钮
    expect(screen.getByTestId("embed-path-badge-F1")).toHaveTextContent("⟨TT1+T⟩");
    expect(screen.getByTestId("embed-mod-unavail-badge-F12")).toHaveTextContent(
      "切层时无法同时按 Ctrl",
    );
    expect(screen.getByTestId("embed-missing-badge-F24")).toHaveTextContent(
      "当前配列没有这个键",
    );
    expect(screen.queryByTestId("open-manual-mapping-btn")).not.toBeInTheDocument();

    // 切换默认层卡片到 L1 后重画 F1 与换层键高亮
    await user.click(within(defaultSwitcher).getByRole("tab", { name: /L1/ }));
    expect(document.querySelector('button[data-key-code="F1"]')).not.toBeNull();
    expect(
      document.querySelector('button[data-layer-switch-active="true"]'),
    ).not.toBeNull();

    // 切换为普通配列 ANSI 87 后路径标签与分段控件消失
    rerender(
      <StackedKeymapView
        keymap={{ ...keymap, layout: ANSI_87_LAYOUT.id }}
        mode="inline"
        customLayouts={{ ny43 }}
        defaultCompactMode={false}
      />,
    );
    expect(screen.queryByTestId("embed-layout-layer-switcher-default")).not.toBeInTheDocument();
    expect(screen.queryByTestId("embed-path-badge-F1")).not.toBeInTheDocument();
  });

  it("exposes all defined non-base layout layers in workbench even when 0 bindings exist, allowing direct entry to record bindings", async () => {
    const user = userEvent.setup();
    const ny43 = createNy43Layout();
    const emptyKeymap: Keymap = {
      version: 1,
      app: "FreshApp",
      layout: "ny43",
      bindings: [],
    };
    const { storage } = createMemoryStorage({ FreshApp: emptyKeymap });

    render(
      <AppShell
        storage={storage}
        loadCustomLayouts={async () => ({ layouts: { ny43 }, errors: {} })}
        autoSaveDelayMs={20}
      />,
    );

    // 即使 0 条快捷键绑定，工作台依然展示 基础层 | L1 | L2 切换器（打破先有鸡先有蛋死锁）
    const switcher = await screen.findByTestId("workbench-layout-layer-switcher");
    expect(within(switcher).getByRole("tab", { name: "默认层" })).toBeInTheDocument();
    const l1Tab = within(switcher).getByRole("tab", { name: "L1" });
    const l2Tab = within(switcher).getByRole("tab", { name: "L2" });
    expect(l1Tab).toBeInTheDocument();
    expect(l2Tab).toBeInTheDocument();

    // 直接切到空的 L1 层，能够看到该层的 F1 键并点击录入快捷键
    await user.click(l1Tab);
    expect(l1Tab).toHaveAttribute("aria-selected", "true");
    const f1Key = document.querySelector('button[data-key-code="F1"]') as HTMLButtonElement;
    expect(f1Key).not.toBeNull();
    await user.click(f1Key);
    const actionInput = screen.getByLabelText("操作名");
    await user.type(actionInput, "新建帮助");
    expect(actionInput).toHaveValue("新建帮助");
  });

  it("edits Ctrl+Shift+Alt+P when clicking L1 MEH(KC_P), hides base shortcuts on transparent keys by default in light/dark themes, and reveals them on toggle", async () => {
    const user = userEvent.setup();
    const comboLayout: KeyboardLayout = {
      id: "combo-repro-board",
      name: "Combo Repro",
      width: 6,
      height: 1,
      source: "kle",
      keys: [
        { id: "0,0", code: "KeyP", label: "P", x: 0, y: 0, w: 1, h: 1 },
        { id: "0,1", code: "KeyD", label: "D", x: 1, y: 0, w: 1, h: 1 },
        { id: "0,2", code: "ControlLeft", label: "Ctrl", x: 2, y: 0, w: 1, h: 1, isModifier: true, modifier: "Ctrl" },
        { id: "0,3", code: "ShiftLeft", label: "Shift", x: 3, y: 0, w: 1, h: 1, isModifier: true, modifier: "Shift" },
        { id: "0,4", code: "AltLeft", label: "Alt", x: 4, y: 0, w: 1, h: 1, isModifier: true, modifier: "Alt" },
        { id: "0,5", code: "MO1", label: "Fn", x: 5, y: 0, w: 1, h: 1 },
      ],
      layers: [
        {
          index: 0,
          name: "Base",
          keys: {
            "0,0": { code: "KeyP", label: "P" },
            "0,1": { code: "KeyD", label: "D" },
            "0,2": { code: "ControlLeft", label: "Ctrl" },
            "0,3": { code: "ShiftLeft", label: "Shift" },
            "0,4": { code: "AltLeft", label: "Alt" },
            "0,5": { code: "MO1", label: "Fn", layerSwitch: { kind: "mo", targetLayer: 1 } },
          },
        },
        {
          index: 1,
          name: "L1",
          keys: {
            "0,0": {
              code: "KeyP",
              mods: ["Ctrl", "Shift", "Alt"],
              label: "Ctrl+Shift+Alt+P",
              rawToken: "MEH(KC_P)",
            },
            "0,1": { transparent: true },
            "0,2": { transparent: true },
            "0,3": { transparent: true },
            "0,4": { transparent: true },
            "0,5": { transparent: true },
          },
        },
      ],
    };

    const km: Keymap = {
      version: 1,
      app: "DemoApp",
      layout: "combo-repro-board",
      defaultLocale: "zh",
      bindings: [
        { mods: [], code: "KeyP", action: "默认钢笔", note: "", category: "工具" },
        { mods: [], code: "KeyD", action: "基础删除", note: "", category: "编辑" },
      ],
    };

    const { storage } = createMemoryStorage({ DemoApp: km });

    render(
      <AppShell
        storage={storage}
        loadCustomLayouts={async () => ({
          layouts: { "combo-repro-board": comboLayout },
          errors: {},
        })}
        autoSaveDelayMs={20}
      />,
    );

    const switcher = await screen.findByTestId("workbench-layout-layer-switcher");
    await user.click(within(switcher).getByRole("tab", { name: /L1/ }));

    // 1) 透明穿透键 KeyD 在 L1 默认淡显且不重复标注基础层「基础删除」（浅色主题）
    const rootEl = document.querySelector(".mkn-root") as HTMLElement;
    expect(rootEl.getAttribute("data-theme")).toBe("light");
    const transparentDLight = document.querySelector(
      'button[data-key-code="KeyD"]',
    ) as HTMLButtonElement;
    expect(transparentDLight).toHaveAttribute("data-layer-transparent", "true");
    expect(transparentDLight).toHaveAttribute("data-has-binding", "false");
    expect(transparentDLight.className).toContain("qp-keycap-layer-transparent");

    // 切换深色主题后，透明穿透键依然淡显且不重复标注基础层快捷键
    await user.click(screen.getByRole("button", { name: /深色|Dark/ }));
    expect(rootEl.getAttribute("data-theme")).toBe("dark");
    const transparentDDark = document.querySelector(
      'button[data-key-code="KeyD"]',
    ) as HTMLButtonElement;
    expect(transparentDDark).toHaveAttribute("data-layer-transparent", "true");
    expect(transparentDDark).toHaveAttribute("data-has-binding", "false");
    expect(transparentDDark.className).toContain("qp-keycap-layer-transparent");

    // 2) 舞台工具栏不再出现「显示穿透键的快捷键」按钮，该开关已移至「设置 → 键帽与布局 → 配列层」
    expect(screen.queryByTestId("toggle-transparent-bindings-btn")).toBeNull();
    await user.click(screen.getByRole("button", { name: /^设置$|^Settings$/ }));
    const keycapsTab = await screen.findByRole("button", {
      name: /键帽与布局|Keycaps & Layout/,
    });
    await user.click(keycapsTab);
    const transparentSwitch = await screen.findByRole("switch", {
      name: /显示穿透键的快捷键|Show shortcuts on transparent keys/,
    });
    expect(transparentSwitch).toHaveAttribute("aria-checked", "false");
    await user.click(transparentSwitch);
    expect(transparentSwitch).toHaveAttribute("aria-checked", "true");

    // 切回工作台并切到 L1 后，KeyD 才显示基础层标注
    await user.click(screen.getByRole("button", { name: /^工作台$|^Workbench$/ }));
    const switcher2 = await screen.findByTestId("workbench-layout-layer-switcher");
    await user.click(within(switcher2).getByRole("tab", { name: /L1/ }));
    expect(
      document.querySelector('button[data-key-code="KeyD"]'),
    ).toHaveAttribute("data-has-binding", "true");

    // 3) 在 L1 点击 MEH(KC_P)，应自动切换到 Ctrl+Shift+Alt 修饰层新建/编辑，而非默认层「默认钢笔」
    const mehP = document.querySelector(
      'button[data-key-code="KeyP"][data-output-mods="Ctrl+Shift+Alt"]',
    ) as HTMLButtonElement;
    expect(mehP).not.toBeNull();
    await user.click(mehP);
    expect(screen.getByTestId("active-layer-label")).toHaveTextContent(
      /Ctrl\s*\+\s*Shift\s*\+\s*Alt/,
    );
    const actionInput = screen.getByLabelText("操作名");
    expect(actionInput).toHaveValue("");
    await user.type(actionInput, "全局搜索面板");
    expect(actionInput).toHaveValue("全局搜索面板");
  });

  it("allows editing individual physical key output on custom layouts via right-click or sidebar pencil without altering saved shortcuts, and hides the entry on built-in ANSI-87", async () => {
    const user = userEvent.setup();
    const customBoard: KeyboardLayout = {
      id: "wave-mini",
      name: "Wave Mini",
      width: 3,
      height: 1,
      source: "kle",
      keys: [
        { id: "0,0", code: "Delete", label: "Del", x: 0, y: 0, w: 1, h: 1 },
        { id: "0,1", code: "KeyA", label: "A", x: 1, y: 0, w: 1, h: 1 },
      ],
    };
    const km: Keymap = {
      version: 1,
      app: "3dsMax",
      layout: "wave-mini",
      defaultLocale: "zh",
      bindings: [
        { mods: [], code: "Delete", action: "删除对象", note: "", category: "编辑" },
      ],
    };
    const { storage } = createMemoryStorage({ "3dsMax": km });
    const saveLayoutSpy = vi.fn(async (_layout: KeyboardLayout) => {});

    const first = render(
      <AppShell
        storage={storage}
        loadCustomLayouts={async () => ({
          layouts: { "wave-mini": customBoard },
          errors: {},
        })}
        saveCustomLayout={saveLayoutSpy}
        autoSaveDelayMs={20}
      />,
    );

    const delKey = await waitFor(() => {
      const btn = document.querySelector(
        'button[data-key-code="Delete"]',
      ) as HTMLButtonElement | null;
      expect(btn).not.toBeNull();
      return btn!;
    });

    // 1) 右键键帽 -> 点击「编辑属性」展开编辑面板，且不与「操作名」等快捷键基础字段同时出现
    fireEvent.contextMenu(delKey);
    const menu = await screen.findByRole("menu");
    expect(
      within(menu).getByRole("menuitem", { name: /编辑快捷键|Edit shortcut/ }),
    ).toBeInTheDocument();
    await user.click(
      within(menu).getByRole("menuitem", {
        name: /编辑属性|Edit properties/,
      }),
    );
    const editor = await screen.findByTestId("layout-key-output-editor");
    expect(editor).toBeInTheDocument();
    expect(screen.queryByLabelText("操作名")).toBeNull();
    // 精简后的标签、占位符与 ? 详情展开
    const codeInput = within(editor).getByLabelText("输出逻辑键码");
    expect(codeInput).toHaveAttribute("placeholder", "如 End、KeyP、F1");
    const labelInput = within(editor).getByLabelText("键帽显示名");
    expect(labelInput).toHaveAttribute("placeholder", "留空自动推导");
    expect(within(editor).queryByTestId("layout-key-output-help-detail")).toBeNull();
    await user.click(within(editor).getByTestId("layout-key-output-help-btn"));
    expect(within(editor).getByTestId("layout-key-output-help-detail")).toBeInTheDocument();

    // 2) 使用实体键录制将物理键改为 End，并保存到当前配列
    await user.click(within(editor).getByTestId("record-layout-key-output-btn"));
    fireEvent.keyDown(window, { code: "End", key: "End" });
    await user.click(within(editor).getByTestId("save-layout-key-output-btn"));

    await waitFor(() => {
      expect(saveLayoutSpy).toHaveBeenCalledTimes(1);
    });
    const savedLayout = saveLayoutSpy.mock.calls[0]?.[0];
    expect(savedLayout?.keys.find((k) => k.id === "0,0")).toMatchObject({
      code: "End",
      label: "End",
    });

    // 原绑定在 Delete 上的软件快捷键完整保留，未被篡改或删除
    expect((await storage.load("3dsMax")).bindings).toEqual(km.bindings);
    // 面板关闭，且画布上的物理键已更新为 End
    expect(screen.queryByTestId("layout-key-output-editor")).toBeNull();
    expect(document.querySelector('button[data-key-code="End"]')).not.toBeNull();

    // 3) 内置 ANSI-87 配列不暴露「修改此键输出」入口
    first.unmount();
    const { storage: ansiStorage } = createMemoryStorage({
      BuiltinApp: { ...km, app: "BuiltinApp", layout: "ansi-87" },
    });
    render(<AppShell storage={ansiStorage} autoSaveDelayMs={20} />);
    const ansiDelKey = await waitFor(() => {
      const btn = document.querySelector(
        'button[data-key-code="Delete"]',
      ) as HTMLButtonElement | null;
      expect(btn).not.toBeNull();
      return btn!;
    });
    await user.click(ansiDelKey);
    expect(screen.queryByTestId("edit-layout-key-output-btn")).toBeNull();
  });

  it("prompts before switching to a layout that introduces mismatched bindings, uses humanized warning labels, and supports one-click cleanup with undo", async () => {
    const user = userEvent.setup();
    const tinyLayout: KeyboardLayout = {
      id: "tiny-2key",
      name: "Tiny 2-Key",
      width: 2,
      height: 1,
      keys: [
        { id: "k0", code: "KeyA", label: "A", x: 0, y: 0, w: 1, h: 1 },
        { id: "k1", code: "KeyB", label: "B", x: 1, y: 0, w: 1, h: 1 },
      ],
    };
    const keymap: Keymap = {
      version: 1,
      app: "LayoutSwitchApp",
      layout: "ansi-87",
      bindings: [
        { mods: [], code: "KeyA", action: "保留键A", note: "", category: "常用" },
        { mods: [], code: "KeyZ", action: "缺失键Z", note: "", category: "常用" },
      ],
    };
    const { storage } = createMemoryStorage({ LayoutSwitchApp: keymap });
    render(
      <AppShell
        storage={storage}
        autoSaveDelayMs={20}
        loadCustomLayouts={async () => ({
          layouts: { [tinyLayout.id]: tinyLayout },
          errors: {},
        })}
      />,
    );

    await screen.findByRole("region", { name: "本层快捷键总览" });

    // 1) 从 ANSI-87 切到缺少 KeyZ 的 Tiny 2-Key -> 弹出失配提示条，尚未切换
    await user.click(screen.getByRole("combobox", { name: "切换键盘配列" }));
    await user.click(screen.getByRole("option", { name: "Tiny 2-Key" }));
    const banner = await screen.findByTestId("layout-switch-mismatch-banner");
    expect(banner).toHaveTextContent("Tiny 2-Key");
    expect(banner).toHaveTextContent("1");

    // 点击取消 -> 保持原配列 ANSI-87
    await user.click(within(banner).getByRole("button", { name: "取消" }));
    expect(screen.queryByTestId("layout-switch-mismatch-banner")).toBeNull();

    // 2) 再次切换并点击「继续切换」 -> 切换成功，底部「需要处理」分组显示人话化标签与「一键清理」按钮
    await user.click(screen.getByRole("combobox", { name: "切换键盘配列" }));
    await user.click(screen.getByRole("option", { name: "Tiny 2-Key" }));
    const banner2 = await screen.findByTestId("layout-switch-mismatch-banner");
    await user.click(within(banner2).getByRole("button", { name: "继续切换" }));

    const overview = screen.getByRole("region", { name: "本层快捷键总览" });
    const warnGroup = await within(overview).findByTestId("layer-category-group-__orphan_warning__");
    expect(warnGroup).toHaveTextContent("需要处理");
    expect(within(warnGroup).getByTestId("binding-missing-badge-KeyZ")).toHaveTextContent("当前配列没有这个键");

    // 3) 点击「一键清理」 -> 移除失配项 KeyZ，保留 KeyA；点击撤销可恢复
    await user.click(within(warnGroup).getByTestId("cleanup-orphan-bindings-btn"));
    await waitFor(() => {
      expect(within(overview).queryByTestId("layer-category-group-__orphan_warning__")).toBeNull();
    });
    expect(within(overview).getByText("保留键A")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /撤销/ }));
    expect(await within(overview).findByTestId("binding-missing-badge-KeyZ")).toBeInTheDocument();
  });
});
