// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  CategoryFilterBar,
  type CategoryFilterChip,
} from "../src/components/CategoryFilterBar.js";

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
