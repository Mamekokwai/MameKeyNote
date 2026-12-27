// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  CategoryFilterBar,
  type CategoryFilterChip,
} from "../src/components/CategoryFilterBar.js";
import { LayerOverviewPanel } from "../src/components/LayerOverviewPanel.js";
import type { Binding, KeyboardLayout } from "@mamekeynote/core";

const CHIPS: readonly CategoryFilterChip[] = [
  { key: "file", label: "文件", count: 3, slot: 0 },
  { key: "edit", label: "编辑", count: 2, slot: 1 },
];

describe("CategoryFilterBar", () => {
  afterEach(() => {
    cleanup();
  });
  it("supports multi-select toggle, deselect, clear-all, and uses stable keys", () => {
    const onToggle = vi.fn();
    const onClear = vi.fn();
    const onCollapsedChange = vi.fn();

    const { rerender } = render(
      <CategoryFilterBar
        appName="VSCode"
        categoryLabels={{
          file: { zh: "文件", en: "File" },
          edit: { zh: "编辑", en: "Edit" },
        }}
        locale="en"
        themeVariant="light"
        chips={CHIPS}
        totalCount={5}
        selectedCategories={[]}
        collapsed={false}
        onToggleCategory={onToggle}
        onClearCategories={onClear}
        onCollapsedChange={onCollapsedChange}
      />,
    );

    expect(screen.getByText("File")).toBeTruthy();
    expect(screen.getByText("Edit")).toBeTruthy();
    expect(screen.getByTestId("category-chip-all").getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByTestId("category-chip-file"));
    expect(onToggle).toHaveBeenCalledWith("file");

    rerender(
      <CategoryFilterBar
        appName="VSCode"
        categoryLabels={{
          file: { zh: "文件", en: "File" },
          edit: { zh: "编辑", en: "Edit" },
        }}
        locale="zh"
        themeVariant="light"
        chips={CHIPS}
        totalCount={5}
        selectedCategories={["file", "edit"]}
        collapsed={false}
        onToggleCategory={onToggle}
        onClearCategories={onClear}
        onCollapsedChange={onCollapsedChange}
      />,
    );

    expect(screen.getByText("文件")).toBeTruthy();
    expect(screen.getByText("编辑")).toBeTruthy();
    expect(screen.getByTestId("category-chip-file").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("category-chip-edit").getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByTestId("category-chip-file"));
    expect(onToggle).toHaveBeenCalledWith("file");

    fireEvent.click(screen.getByTestId("category-chip-all"));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("is controlled by collapsed prop and calls onCollapsedChange without localStorage", () => {
    const onCollapsedChange = vi.fn();
    render(
      <CategoryFilterBar
        locale="zh"
        themeVariant="dark"
        chips={CHIPS}
        totalCount={5}
        selectedCategories={[]}
        collapsed={false}
        onToggleCategory={vi.fn()}
        onClearCategories={vi.fn()}
        onCollapsedChange={onCollapsedChange}
      />,
    );

    const toggle = screen.getByTestId("category-bar-toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);
    expect(onCollapsedChange).toHaveBeenCalledWith(true);
  });
});

describe("LayerOverviewPanel grouping order", () => {
  afterEach(() => {
    cleanup();
  });

  it("pins orphan bindings under '警告' first, '未分类' second, and restores normal category once fixed", () => {
    const miniLayout: KeyboardLayout = {
      id: "mini",
      name: "Mini",
      width: 2,
      height: 1,
      keys: [
        { code: "KeyQ", label: "Q", x: 0, y: 0, w: 1, h: 1 },
        { code: "KeyS", label: "S", x: 1, y: 0, w: 1, h: 1 },
      ],
    };
    const fullLayout: KeyboardLayout = {
      ...miniLayout,
      width: 3,
      keys: [
        ...miniLayout.keys,
        { code: "F2", label: "F2", x: 2, y: 0, w: 1, h: 1 },
      ],
    };
    const bindings: Binding[] = [
      { mods: [], code: "KeyQ", action: "圆心直径", note: "", category: "草图" },
      { mods: [], code: "KeyS", action: "测量", note: "", category: "" },
      { mods: [], code: "F2", action: "重命名", note: "", category: "软件" },
    ];

    const { container, rerender } = render(
      <LayerOverviewPanel
        layout={miniLayout}
        activeMods={[]}
        layerBindings={bindings}
        selectedCode={null}
        onSelectKey={vi.fn()}
      />,
    );

    const groupsBefore = Array.from(
      container.querySelectorAll('[data-testid^="layer-category-group-"]'),
    ).map((el) => el.getAttribute("data-testid"));

    expect(groupsBefore).toEqual([
      "layer-category-group-__orphan_warning__",
      "layer-category-group-__uncategorized__",
      "layer-category-group-草图",
    ]);
    expect(screen.getByText("需要处理")).toBeTruthy();
    expect(screen.getByText("未分类")).toBeTruthy();

    // 当配列包含 F2 后，自动回到原分类「软件」，「未分类」仍保持在最前且不参与排序
    rerender(
      <LayerOverviewPanel
        layout={fullLayout}
        activeMods={[]}
        layerBindings={bindings}
        selectedCode={null}
        onSelectKey={vi.fn()}
      />,
    );

    const groupsAfter = Array.from(
      container.querySelectorAll('[data-testid^="layer-category-group-"]'),
    ).map((el) => el.getAttribute("data-testid"));

    expect(groupsAfter).toEqual([
      "layer-category-group-__uncategorized__",
      "layer-category-group-草图",
      "layer-category-group-软件",
    ]);
  });
});
