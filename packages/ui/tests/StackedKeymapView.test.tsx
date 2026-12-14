// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import type { Keymap } from "@mamekeynote/core";
import { StackedKeymapView } from "../src/index.js";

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
    render(<StackedKeymapView keymap={MULTI_LAYER_KEYMAP} mode="inline" />);

    expect(screen.getByTestId("inline-badge")).toHaveTextContent("内嵌");

    const sections = screen.getAllByRole("region", { name: /键盘$/ });
    expect(sections.map((el) => el.getAttribute("data-layer-key"))).toEqual([
      "default",
      "Ctrl",
      "Ctrl+Shift",
    ]);

    // In Ctrl layer, both ControlLeft and ControlRight are held & disabled
    const ctrlSection = sections[1]!;
    const leftCtrl = ctrlSection.querySelector(
      'button[data-key-code="ControlLeft"]',
    );
    const rightCtrl = ctrlSection.querySelector(
      'button[data-key-code="ControlRight"]',
    );
    expect(leftCtrl).toHaveAttribute("data-held-modifier", "true");
    expect(leftCtrl).toBeDisabled();
    expect(rightCtrl).toHaveAttribute("data-held-modifier", "true");
    expect(rightCtrl).toBeDisabled();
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
