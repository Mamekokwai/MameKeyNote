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
    expect(swatchBtns.length).toBeGreaterThan(0);
    await user.click(swatchBtns[0]!);
    expect(onChangeColor).toHaveBeenCalledWith("草图", expect.stringMatching(/^#/));
  });
});
