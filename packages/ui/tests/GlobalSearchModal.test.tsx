// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GlobalSearchIndex,
  type GlobalSearchBindingResult,
  type Keymap,
  type Storage,
} from "@mamekeynote/core";
import { AppShell, GlobalSearchModal } from "../src/index.js";

afterEach(() => cleanup());

const KEYMAP: Keymap = {
  version: 1,
  app: "导出工具",
  layout: "ansi-87",
  bindings: Array.from({ length: 6 }, (_, idx) => ({
    mods: idx === 5 ? ["Ctrl"] : [],
    code: `Key${String.fromCharCode(81 + idx)}`,
    action: `导出 ${idx + 1}`,
    note: "",
    category: "文件",
  })),
};

function memoryStorage(files: Record<string, Keymap | Error>): Storage {
  return {
    async list() {
      return Object.keys(files);
    },
    async load(name: string) {
      const value = files[name];
      if (!value) throw new Error(`missing: ${name}`);
      if (value instanceof Error) throw value;
      return structuredClone(value);
    },
    async save(name: string, data: Keymap) {
      files[name] = structuredClone(data);
    },
    async remove(name: string) {
      delete files[name];
    },
  };
}

beforeEach(() => {
  Object.defineProperty(navigator, "language", { value: "zh-CN", configurable: true });
  window.localStorage?.clear();
});

function mountModal({
  index,
  onOpenBinding = vi.fn(),
  onOpenSetting = vi.fn(),
}: {
  readonly index: GlobalSearchIndex;
  readonly onOpenBinding?: (result: GlobalSearchBindingResult) => void;
  readonly onOpenSetting?: (id: string) => void;
}) {
  const props = {
    index,
    onOpenBinding,
    onOpenApp: vi.fn(),
    onOpenSetting,
    onRunCommand: vi.fn(),
    onOpenPage: vi.fn(),
  };
  let open = false;
  const view = render(<GlobalSearchModal open={open} onClose={() => setOpen(false)} {...props} />);
  function setOpen(next: boolean) {
    open = next;
    view.rerender(<GlobalSearchModal open={open} onClose={() => setOpen(false)} {...props} />);
  }
  return { setOpen, onOpenBinding };
}

describe("GlobalSearchModal", () => {
  it("展示 5 组结果、总数徽章与默认 5 条 + 展开全部", async () => {
    const user = userEvent.setup();
    const index = new GlobalSearchIndex(memoryStorage({ 导出工具: KEYMAP }));
    const { setOpen } = mountModal({ index });
    setOpen(true);
    await user.type(screen.getByRole("searchbox", { name: "全局搜索输入" }), "导出");

    expect(await screen.findByRole("dialog", { name: "全局搜索" })).toBeInTheDocument();
    for (const label of ["快捷键绑定", "软件", "设置项", "命令", "页面"]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
    expect(screen.getByRole("button", { name: "展开全部 (6)" })).toBeInTheDocument();
    const visibleBindings = screen
      .getAllByRole("option")
      .filter((node) => /导出 \d/.test(node.textContent ?? ""));
    expect(visibleBindings).toHaveLength(5);

    await user.click(screen.getByRole("button", { name: "展开全部 (6)" }));
    expect(screen.queryByRole("button", { name: "展开全部 (6)" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("option").length).toBeGreaterThan(8);
  });

  it("键盘上下循环高亮，Enter 执行，Esc 关闭并保留最近记录", async () => {
    const user = userEvent.setup();
    const onOpenBinding = vi.fn();
    const index = new GlobalSearchIndex(memoryStorage({ 导出工具: KEYMAP }));
    const { setOpen } = mountModal({ index, onOpenBinding });
    setOpen(true);
    await user.type(screen.getByRole("searchbox", { name: "全局搜索输入" }), "导出 6");

    const dialog = screen.getByRole("dialog", { name: "全局搜索" });
    await waitFor(() => expect(screen.getAllByRole("option").length).toBeGreaterThan(0));
    fireEvent.keyDown(dialog, { key: "ArrowDown" });
    fireEvent.keyDown(dialog, { key: "ArrowDown" });
    fireEvent.keyDown(dialog, { key: "ArrowUp" });
    fireEvent.keyDown(dialog, { key: "Enter" });
    expect(onOpenBinding).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "全局搜索" })).not.toBeInTheDocument(),
    );

    setOpen(true);
    expect(screen.getByText("最近使用")).toBeInTheDocument();
    expect(screen.getAllByRole("option").length).toBeGreaterThan(0);
    fireEvent.keyDown(screen.getByRole("dialog", { name: "全局搜索" }), { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "全局搜索" })).not.toBeInTheDocument(),
    );
  });

  it("损坏文件计数在顶部弱提示", async () => {
    const index = new GlobalSearchIndex(
      memoryStorage({ 导出工具: KEYMAP, Broken: new Error("corrupted") }),
    );
    const { setOpen } = mountModal({ index });
    setOpen(true);
    expect(await screen.findByText("已跳过 1 个损坏的快捷键文件")).toBeInTheDocument();
  });

  it("无结果时给出明确空状态", async () => {
    const user = userEvent.setup();
    const index = new GlobalSearchIndex(memoryStorage({ 导出工具: KEYMAP }));
    const { setOpen } = mountModal({ index });
    setOpen(true);
    await user.type(
      screen.getByRole("searchbox", { name: "全局搜索输入" }),
      "zzzznotfoundqqqq",
    );
    await waitFor(
      () => expect(screen.getByText("没有找到匹配结果")).toBeInTheDocument(),
      { timeout: 5000 },
    );
  });
});

describe("GlobalSearchModal AppShell 联动", () => {
  it("Ctrl+K 开关面板，选中绑定跳到软件与对应层/键", async () => {
    const files: Record<string, Keymap | Error> = {
      导出工具: structuredClone(KEYMAP),
    };
    const storage = memoryStorage(files);
    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByRole("combobox", { name: "选择软件" });

    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const dialog = await screen.findByRole("dialog", { name: "全局搜索" });
    await userEvent.setup().type(
      screen.getByRole("searchbox", { name: "全局搜索输入" }),
      "导出 6",
    );
    const option = await screen.findByRole("option", { name: /导出 6/ });
    fireEvent.click(option);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "全局搜索" })).not.toBeInTheDocument(),
    );
    expect(dialog).not.toBeInTheDocument();
    await waitFor(() => {
      const target = document.querySelector('[data-key-code="KeyV"]');
      expect(target).toHaveAttribute("aria-pressed", "true");
    });
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(await screen.findByRole("dialog", { name: "全局搜索" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "全局搜索" })).not.toBeInTheDocument(),
    );
  });

  it("选中设置项切到对应分区并触发 1.5 秒高亮", async () => {
    const user = userEvent.setup();
    const storage = memoryStorage({ 导出工具: KEYMAP });
    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByRole("combobox", { name: "选择软件" });
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    await user.type(
      screen.getByRole("searchbox", { name: "全局搜索输入" }),
      "主题配色",
    );
    const option = await screen.findByRole("option", { name: /主题配色/ });
    await user.click(option);

    await waitFor(() => {
      const row = document.querySelector('[data-setting-id="appearance.scheme"]');
      expect(row).toHaveClass("qp-setting-row-highlight");
    });
  });
});
