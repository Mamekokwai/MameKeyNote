// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CategoryPicker } from "../src/components/CategoryPicker.js";

afterEach(() => {
  cleanup();
});

describe("CategoryPicker", () => {
  it("displays translated label in current locale and matches key/zh/en/builtin in bilingual pills", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(
      <CategoryPicker
        value="View"
        locale="zh"
        existingCategories={["View", "草图"]}
        categoryLabels={{ 草图: { en: "Sketch" } }}
        onSelectCategory={onSelect}
      />,
    );

    // 原始键是 "View"，中文界面应显示译名 "视图"
    const input = screen.getByRole("combobox", { name: "分类" });
    expect(input).toHaveValue("视图");

    // 展开下拉，展示双语胶囊，支持用英文 "sketch" 过滤命中中文键 "草图"
    await user.click(input);
    const listbox = screen.getByTestId("category-suggestions-popover");
    expect(within(listbox).getByText("视图")).toBeInTheDocument();
    expect(within(listbox).getByText("· View")).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, "sketch");
    expect(within(listbox).getAllByRole("option")).toHaveLength(1);

    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith("草图");
  });

  it("offers explicit '+ Create & assign' option for non-existing input and supports Enter to create", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(
      <CategoryPicker
        value="视图"
        locale="zh"
        existingCategories={["视图"]}
        onSelectCategory={onSelect}
      />,
    );

    const input = screen.getByRole("combobox", { name: "分类" });
    await user.click(input);
    await user.clear(input);
    await user.type(input, "装配体");

    const createOpt = screen.getByTestId("category-create-option");
    expect(createOpt).toHaveTextContent("新建并归入「装配体」");

    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith("装配体");
  });

  it("shows missing-translation hint in English locale and opens inline editor to update categoryLabels & color without renaming key", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onChangeLabel = vi.fn();
    const onChangeColor = vi.fn();

    render(
      <CategoryPicker
        value="草图"
        locale="en"
        existingCategories={["草图"]}
        onSelectCategory={onSelect}
        onChangeCategoryLabel={onChangeLabel}
        onChangeCategoryColor={onChangeColor}
      />,
    );

    // 英文模式下 "草图" 无英文名，显示回退提示与补填入口
    const hint = screen.getByTestId("category-missing-locale-hint");
    expect(hint).toHaveTextContent('No English name for "草图" yet');

    await user.click(screen.getByTestId("category-add-translation-btn"));
    const editor = screen.getByTestId("category-editor-panel");
    expect(editor).toBeInTheDocument();

    const enInput = within(editor).getByLabelText("English");
    await user.type(enInput, "Sketch");
    expect(onChangeLabel).toHaveBeenLastCalledWith("草图", "en", "h");
    expect(onSelect).not.toHaveBeenCalled();

    // 在编辑面板内可切换分类颜色
    const swatchBtns = within(editor).getAllByRole("button", {
      name: /^草图 #/,
    });
    expect(swatchBtns).toHaveLength(12);
    await user.click(swatchBtns[0]!);
    expect(onChangeColor).toHaveBeenCalledWith("草图", expect.stringMatching(/^#/));
  });

  it("renders circular rainbow + custom color dot (no native color input), validates hex in popover, and fills dot with ring when custom hex is active", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onChangeColor = vi.fn();

    const { rerender } = render(
      <CategoryPicker
        value="工具"
        locale="zh"
        existingCategories={["工具"]}
        onSelectCategory={onSelect}
        onChangeCategoryColor={onChangeColor}
      />,
    );

    await user.click(screen.getByTestId("category-edit-btn"));
    const editor = screen.getByTestId("category-editor-panel");

    // 不得露出浏览器原生 <input type="color">
    expect(editor.querySelector('input[type="color"]')).toBeNull();

    // 未选自定义色时：彩虹渐变描边 + "+" 图标圆点
    const customBtn = within(editor).getByTestId("category-custom-color-btn");
    expect(customBtn.className).toContain("qp-color-swatch-custom");
    expect(customBtn).toHaveAttribute("aria-pressed", "false");
    expect(customBtn.querySelector("svg")).not.toBeNull();

    // 点击打开弹出层（含 SV 取色区、色相条与十六进制输入）
    await user.click(customBtn);
    const popover = screen.getByTestId("category-custom-color-popover");
    expect(within(popover).getByTestId("custom-color-sv-area")).toBeInTheDocument();
    expect(within(popover).getByTestId("custom-color-hue-slider")).toBeInTheDocument();

    // 输入非法色值 -> 显示错误提示，不写入无效值
    const hexInput = within(popover).getByTestId("custom-color-hex-input");
    await user.clear(hexInput);
    await user.type(hexInput, "#12345z");
    expect(within(popover).getByTestId("custom-color-hex-error")).toBeInTheDocument();
    expect(onChangeColor).not.toHaveBeenCalled();

    // 输入合法 6 位色值 -> 清除错误并写入规范化后的小写 hex
    await user.clear(hexInput);
    await user.type(hexInput, "#4A90E2");
    expect(within(popover).queryByTestId("custom-color-hex-error")).toBeNull();
    expect(onChangeColor).toHaveBeenLastCalledWith("工具", "#4a90e2");

    // 当分类已选中自定义色时：圆点填成所选颜色并显示选中环，不再显示 "+"
    rerender(
      <CategoryPicker
        value="工具"
        locale="zh"
        existingCategories={["工具"]}
        categoryColors={{ 工具: "#4a90e2" }}
        onSelectCategory={onSelect}
        onChangeCategoryColor={onChangeColor}
      />,
    );
    const activeCustomBtn = screen.getByTestId("category-custom-color-btn");
    expect(activeCustomBtn).toHaveAttribute("aria-pressed", "true");
    expect(activeCustomBtn.className).toContain("qp-color-swatch-active");
    expect(activeCustomBtn.style.backgroundColor).toBe("rgb(74, 144, 226)");
    expect(activeCustomBtn.querySelector("svg")).toBeNull();
  });
});
