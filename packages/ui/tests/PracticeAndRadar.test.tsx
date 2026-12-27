// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ANSI_87_LAYOUT,
  type Keymap,
  type Storage,
} from "@mamekeynote/core";
import {
  AppShell,
  buildPracticeDeck,
  extractPhysicalCombo,
  isPracticeComboMatch,
  StackedKeymapView,
} from "../src/index.js";

const SAMPLE_KEYMAP: Keymap = {
  version: 1,
  app: "SolidWorks",
  layout: "ansi-87",
  bindings: [
    {
      mods: [],
      code: "KeyF",
      action: "整屏显示",
      note: "缩放至全图",
      category: "视图",
    },
    {
      mods: ["Ctrl"],
      code: "KeyS",
      action: "保存零件",
      note: "",
      category: "文件",
    },
  ],
};

function createMemoryStorage(initial: Record<string, Keymap>): Storage {
  const map = new Map<string, Keymap>(
    Object.entries(initial).map(([k, v]) => [k, structuredClone(v)]),
  );
  return {
    list: async () => Array.from(map.keys()),
    load: async (name) => structuredClone(map.get(name)!),
    save: async (name, km) => {
      map.set(name, structuredClone(km));
    },
    getDataDir: async () => "C:\\Demo\\MameKeyNote",
  };
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  Object.defineProperty(navigator, "language", {
    value: "zh-CN",
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("practiceEngine utilities", () => {
  it("builds practice decks by scope and extracts physical combos with custom modifiers", () => {
    const allDeck = buildPracticeDeck(SAMPLE_KEYMAP, ANSI_87_LAYOUT, {
      scope: "all",
      shuffle: false,
    });
    expect(allDeck).toHaveLength(2);
    expect(allDeck[0]!.shortcutText).toBe("F");
    expect(allDeck[1]!.shortcutText).toBe("Ctrl + S");

    const ctrlOnly = buildPracticeDeck(SAMPLE_KEYMAP, ANSI_87_LAYOUT, {
      scope: "current",
      activeMods: ["Ctrl"],
      shuffle: false,
    });
    expect(ctrlOnly).toHaveLength(1);
    expect(ctrlOnly[0]!.binding.code).toBe("KeyS");

    expect(
      extractPhysicalCombo({
        code: "ControlLeft",
        ctrlKey: true,
        shiftKey: false,
        altKey: false,
        metaKey: false,
      }),
    ).toBeNull();

    const combo = extractPhysicalCombo(
      {
        code: "KeyL",
        ctrlKey: true,
        shiftKey: false,
        altKey: false,
        metaKey: false,
      },
      new Set(["Space"]),
    );
    expect(combo).toEqual({
      mods: ["Ctrl", "Space"],
      code: "KeyL",
      layerKey: "Ctrl+Space",
    });
    expect(
      isPracticeComboMatch(
        { layerKey: "Ctrl", code: "KeyS" },
        ctrlOnly[0]!,
      ),
    ).toBe(true);
  });
});

describe("StackedKeymapView Practice Mode & Live Key Radar", () => {
  it("runs interactive practice mode with wrong feedback, hint highlight, completion, and retry missed", async () => {
    const user = userEvent.setup();
    vi.spyOn(Math, "random").mockReturnValue(0.99);

    render(<StackedKeymapView keymap={SAMPLE_KEYMAP} mode="inline" />);

    await user.click(screen.getByRole("button", { name: "练习" }));
    const bar = screen.getByTestId("practice-session-bar");
    expect(bar).toBeInTheDocument();
    // 练习模式下隐藏下方快捷键列表，防止透题
    expect(
      screen.queryByRole("list", { name: "默认层快捷键列表" }),
    ).not.toBeInTheDocument();

    // 第一题（确定性顺序为 整屏显示 -> F）
    const firstAction = screen.getByTestId("practice-prompt-action").textContent;
    expect(firstAction).toBe("整屏显示");

    // 故意按错一次 -> 记录错题、显示提示反馈
    fireEvent.keyDown(window, { code: "KeyA" });
    expect(bar).toHaveTextContent("按成了 A");
    expect(screen.getByTestId("practice-streak")).toHaveTextContent("连击 0");

    // 点击提示 -> 展示答案 F 并高亮提示键帽
    await user.click(within(bar).getByRole("button", { name: "提示" }));
    expect(screen.getByTestId("practice-hint-answer")).toHaveTextContent("F");

    // 按正确物理键 F -> 连击 +1 并进入第二题（保存零件 -> Ctrl + S）
    fireEvent.keyDown(window, { code: "KeyF" });
    expect(screen.getByTestId("practice-streak")).toHaveTextContent("连击 1");
    expect(screen.getByTestId("practice-prompt-action")).toHaveTextContent(
      "保存零件",
    );

    // 按正确物理组合键 Ctrl + S -> 完成本轮练习
    fireEvent.keyDown(window, { code: "KeyS", ctrlKey: true });
    expect(bar).toHaveTextContent("本轮练习完成");
    expect(bar).toHaveTextContent("错题复练 (1)");

    // 点击错题复练 -> 仅复练曾答错的「整屏显示」
    await user.click(within(bar).getByRole("button", { name: /错题复练/ }));
    expect(screen.getByTestId("practice-prompt-action")).toHaveTextContent(
      "整屏显示",
    );
    expect(bar).toHaveTextContent("进度 1/1");
  });

  it("locates and expands matching layer in Live Key Radar and exits on Escape", async () => {
    const user = userEvent.setup();
    render(<StackedKeymapView keymap={SAMPLE_KEYMAP} mode="inline" />);

    // 先折叠 Ctrl 层
    const ctrlHeading = screen.getByRole("button", { name: /Ctrl · 1 条/ });
    await user.click(ctrlHeading);
    expect(ctrlHeading).toHaveAttribute("aria-expanded", "false");

    // 开启按键反查雷达
    await user.click(screen.getByRole("button", { name: "按键反查" }));
    const banner = screen.getByTestId("embed-radar-banner");
    expect(banner).toHaveTextContent("实体键盘雷达监听中");

    // 按下 Ctrl + S -> 自动展开 Ctrl 层并高亮 KeyS，同时展示操作说明
    fireEvent.keyDown(window, { code: "KeyS", ctrlKey: true });
    expect(ctrlHeading).toHaveAttribute("aria-expanded", "true");
    expect(banner).toHaveTextContent("Ctrl + S");
    expect(banner).toHaveTextContent("保存零件");
    const ctrlSection = screen.getByRole("region", { name: "Ctrl键盘" });
    const keyS = ctrlSection.querySelector('button[data-key-code="KeyS"]');
    expect(keyS).toHaveClass("mkn-embed-key-radar");

    // 按 Escape 关闭雷达
    fireEvent.keyDown(window, { code: "Escape" });
    expect(screen.queryByTestId("embed-radar-banner")).not.toBeInTheDocument();
  });
});

describe("AppShell Workbench Practice Mode & Live Key Radar", () => {
  it("supports physical key radar layer following and interactive practice mode in workbench", async () => {
    const user = userEvent.setup();
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const storage = createMemoryStorage({ SolidWorks: SAMPLE_KEYMAP });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "选择软件" })).toHaveTextContent(
        "SolidWorks",
      );
    });

    // 开启「实体键跟随」后按 Ctrl+S -> 自动切至 Ctrl 层并高亮选中 KeyS，但不自动展开已收起的编辑侧边栏
    await user.click(screen.getByRole("button", { name: "实体键跟随" }));
    fireEvent.keyDown(window, { code: "KeyS", ctrlKey: true });
    expect(screen.queryByLabelText("操作名")).not.toBeInTheDocument();
    const keySBtn = document.querySelector('button[data-key-code="KeyS"]');
    expect(keySBtn).toHaveAttribute("aria-pressed", "true");
    expect(keySBtn?.textContent).toContain("保存零件");

    // 切入「练习」模式 -> 隐藏本层快捷键总览，直接敲击物理键完成一轮
    await user.click(screen.getByRole("button", { name: "练习" }));
    expect(screen.getByTestId("practice-session-bar")).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "本层快捷键总览" }),
    ).not.toBeInTheDocument();

    fireEvent.keyDown(window, { code: "KeyF" });
    fireEvent.keyDown(window, { code: "KeyS", ctrlKey: true });
    expect(screen.getByTestId("practice-session-bar")).toHaveTextContent(
      "本轮练习完成",
    );
  });

  it("prevents default on standalone Alt keydown/keyup in workbench radar, StackedKeymapView radar, and practice mode so Windows menu focus is never triggered", async () => {
    const user = userEvent.setup();
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const storage = createMemoryStorage({ SolidWorks: SAMPLE_KEYMAP });

    // 1) Workbench 实体键跟随 + 练习模式
    const { unmount } = render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "选择软件" })).toHaveTextContent("SolidWorks");
    });

    await user.click(screen.getByRole("button", { name: "实体键跟随" }));
    const altDownWb = new KeyboardEvent("keydown", { code: "AltLeft", key: "Alt", altKey: true, cancelable: true });
    window.dispatchEvent(altDownWb);
    expect(altDownWb.defaultPrevented).toBe(true);

    const altUpWb = new KeyboardEvent("keyup", { code: "AltLeft", key: "Alt", altKey: false, cancelable: true });
    window.dispatchEvent(altUpWb);
    expect(altUpWb.defaultPrevented).toBe(true);

    // 松开 Alt 后继续按 Ctrl+S 仍正常响应（选中 KeyS 且不自动弹出侧栏）
    fireEvent.keyDown(window, { code: "KeyS", ctrlKey: true });
    expect(screen.queryByLabelText("操作名")).not.toBeInTheDocument();
    expect(document.querySelector('button[data-key-code="KeyS"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // 切入练习模式，单按 Alt 同样 preventDefault
    await user.click(screen.getByRole("button", { name: "练习" }));
    const altDownPr = new KeyboardEvent("keydown", { code: "AltRight", key: "Alt", altKey: true, cancelable: true });
    window.dispatchEvent(altDownPr);
    expect(altDownPr.defaultPrevented).toBe(true);
    const altUpPr = new KeyboardEvent("keyup", { code: "AltRight", key: "Alt", altKey: false, cancelable: true });
    window.dispatchEvent(altUpPr);
    expect(altUpPr.defaultPrevented).toBe(true);

    unmount();

    // 2) StackedKeymapView 按键反查
    render(<StackedKeymapView keymap={SAMPLE_KEYMAP} mode="inline" />);
    await user.click(screen.getByRole("button", { name: "按键反查" }));
    const altDownSkv = new KeyboardEvent("keydown", { code: "AltLeft", key: "Alt", altKey: true, cancelable: true });
    window.dispatchEvent(altDownSkv);
    expect(altDownSkv.defaultPrevented).toBe(true);
    const altUpSkv = new KeyboardEvent("keyup", { code: "AltLeft", key: "Alt", altKey: false, cancelable: true });
    window.dispatchEvent(altUpSkv);
    expect(altUpSkv.defaultPrevented).toBe(true);
  });
});
