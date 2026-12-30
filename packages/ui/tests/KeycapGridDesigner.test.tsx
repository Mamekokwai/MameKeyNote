// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_KEYCAP_GRID_CONFIG,
  type KeyboardScalePreset,
  type KeycapGridConfig,
} from "@mamekeynote/core";
import { KeycapGridDesigner } from "../src/index.js";

afterEach(() => {
  cleanup();
});

/**
 * 受控包装器：把 onChange / onChangeKeyboardScale 回灌到本地 state，
 * 以便测试涉及连续编辑（如新增方框后再删除）的场景。
 */
function renderDesigner(
  initial: KeycapGridConfig = DEFAULT_KEYCAP_GRID_CONFIG,
  initialScale: KeyboardScalePreset = "medium",
) {
  const onChange = vi.fn();
  const onChangeKeyboardScale = vi.fn();
  function Wrapper() {
    const [value, setValue] = useState<KeycapGridConfig>(initial);
    const [scale, setScale] = useState<KeyboardScalePreset>(initialScale);
    return (
      <KeycapGridDesigner
        value={value}
        keyboardScale={scale}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
        onChangeKeyboardScale={(s) => {
          setScale(s);
          onChangeKeyboardScale(s);
        }}
      />
    );
  }
  render(<Wrapper />);
  return { onChange, onChangeKeyboardScale };
}

describe("KeycapGridDesigner", () => {
  it("renders the default 3×3 grid and switches keyboard scale via real 1:1 keycap cards", async () => {
    const user = userEvent.setup();
    const { onChangeKeyboardScale } = renderDesigner();

    // 默认 3×3 网格：9 个单元格 + 三区默认方框
    expect(screen.getByTestId("grid-cell-0-0")).toBeInTheDocument();
    expect(screen.getByTestId("grid-cell-2-2")).toBeInTheDocument();
    expect(screen.getByTestId("grid-box-label-default")).toBeInTheDocument();
    expect(screen.getByTestId("grid-box-symbol-default")).toBeInTheDocument();
    expect(screen.getByTestId("grid-box-action-default")).toBeInTheDocument();

    await user.click(screen.getByTestId("scale-preset-small"));
    expect(onChangeKeyboardScale).toHaveBeenCalledWith("small");
    await user.click(screen.getByTestId("scale-preset-large"));
    expect(onChangeKeyboardScale).toHaveBeenCalledWith("large");
  });

  it("creates a 1.5u width rule via preset chip and rejects 1.3u invalid-step or duplicate 1.5u", async () => {
    const user = userEvent.setup();
    const { onChange } = renderDesigner();

    // 点击 1.5u 快捷芯片 → 克隆 base1u 创建 overrides["1.5"]
    await user.click(screen.getByTestId("width-preset-1.5"));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        overrides: expect.objectContaining({
          "1.5": expect.objectContaining({ widthU: 1.5 }),
        }),
      }),
    );

    // 1.3u 非 0.25u 步长 → 校验提示并拒绝
    const input = screen.getByTestId("custom-width-input") as HTMLInputElement;
    await user.clear(input);
    await user.type(input, "1.3");
    await user.click(screen.getByTestId("create-width-button"));
    expect(screen.getByTestId("custom-width-error")).toBeInTheDocument();

    // 重复 1.5u → 校验提示并拒绝（onChange 不应再被调用以新增）
    const callsBeforeDuplicate = onChange.mock.calls.length;
    await user.clear(input);
    await user.type(input, "1.5");
    await user.click(screen.getByTestId("create-width-button"));
    expect(screen.getByTestId("custom-width-error")).toBeInTheDocument();
    expect(onChange.mock.calls.length).toBe(callsBeforeDuplicate);
  });

  it("changes focused element font weight and base size via onChange", async () => {
    const user = userEvent.setup();
    const { onChange } = renderDesigner();

    // 默认聚焦键值（label，weight 600）→ 切到 700
    await user.click(screen.getByRole("radio", { name: "700" }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        elements: expect.objectContaining({
          label: expect.objectContaining({ weight: 700 }),
        }),
      }),
    );

    // 基准字号改为 15
    const sizeInput = screen.getByTestId("element-size-input") as HTMLInputElement;
    fireEvent.change(sizeInput, { target: { value: "15" } });
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        elements: expect.objectContaining({
          label: expect.objectContaining({ sizePx: 15 }),
        }),
      }),
    );
  });

  it("disables delete for the last label/action box, enables after adding a second label, and allows deleting symbol", async () => {
    const user = userEvent.setup();
    renderDesigner();

    // 选中唯一键值方框 → 删除禁用（last-label）
    await user.click(screen.getByTestId("grid-box-label-default"));
    expect(screen.getByTestId("delete-selected-grid-box")).toBeDisabled();

    // 选中描述方框 → 删除禁用（last-action）
    await user.click(screen.getByTestId("grid-box-action-default"));
    expect(screen.getByTestId("delete-selected-grid-box")).toBeDisabled();

    // 聚焦键值卡片后点击空白格 (1,0) 新增第二个键值方框
    await user.click(screen.getByTestId("element-card-label"));
    await user.click(screen.getByTestId("grid-cell-1-0"));

    // 选中键值方框 → 现有两个键值，删除其中一个允许
    await user.click(screen.getByTestId("grid-box-label-default"));
    expect(screen.getByTestId("delete-selected-grid-box")).not.toBeDisabled();

    // 选中符号方框 → 允许 0 个符号，可直接删除
    await user.click(screen.getByTestId("grid-box-symbol-default"));
    expect(screen.getByTestId("delete-selected-grid-box")).not.toBeDisabled();
  });

  it("renders floating drag ghost following pointer, disables text selection on grid canvas, and gives unselected width chips clear border/fill", () => {
    renderDesigner();

    // 画布禁用文字选中
    const canvas = screen.getByTestId("grid-canvas");
    expect(canvas).toHaveClass("select-none");

    // 未选中的键宽预设芯片应使用 qp-btn-secondary 而非无底透明 qp-btn-ghost
    const preset15 = screen.getByTestId("width-preset-1.5");
    expect(preset15).toHaveClass("qp-btn-secondary");
    expect(preset15).not.toHaveClass("qp-btn-ghost");

    // 拖拽顶层元素卡片时出现跟随指针的悬浮卡，松手/取消后消失
    const labelCard = screen.getByTestId("element-card-label");
    expect(screen.queryByTestId("grid-drag-ghost")).not.toBeInTheDocument();

    fireEvent(
      labelCard,
      new MouseEvent("pointerdown", {
        bubbles: true,
        button: 0,
        clientX: 120,
        clientY: 200,
      }),
    );
    const ghost = screen.getByTestId("grid-drag-ghost");
    expect(ghost).toHaveStyle({ left: "132px", top: "212px" });

    fireEvent(
      labelCard,
      new MouseEvent("pointermove", {
        bubbles: true,
        clientX: 180,
        clientY: 260,
      }),
    );
    expect(screen.getByTestId("grid-drag-ghost")).toHaveStyle({
      left: "192px",
      top: "272px",
    });

    fireEvent(labelCard, new MouseEvent("pointercancel", { bubbles: true }));
    expect(screen.queryByTestId("grid-drag-ghost")).not.toBeInTheDocument();
  });

  it("supports per-width & current-scale reset with undo banner, keyboard box movement/delete, and default font placeholder", async () => {
    const user = userEvent.setup();
    const { onChange } = renderDesigner();

    // 字体下拉无自定义字体时显示“默认字体”，新建键宽显示“自定义宽度，单位 u”
    expect(screen.getByPlaceholderText("默认字体")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("自定义宽度，单位 u")).toBeInTheDocument();

    // 选中符号方框后，方向键移动并支持 Delete 删除
    const symbolBox = screen.getByTestId("grid-box-symbol-default");
    fireEvent.keyDown(symbolBox, { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        base1u: expect.objectContaining({
          boxes: expect.arrayContaining([
            expect.objectContaining({ id: "symbol-default", col: 1 }),
          ]),
        }),
      }),
    );

    // 选中画布方框联动聚焦“当前元素”卡片
    expect(screen.getByTestId("element-card-symbol")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.keyDown(screen.getByTestId("grid-box-symbol-default"), {
      key: "Delete",
    });
    expect(
      screen.queryByTestId("grid-box-symbol-default"),
    ).not.toBeInTheDocument();

    // 点击「恢复仅 1u 默认」→ 恢复符号方框并弹出可撤销提示条
    await user.click(screen.getByTestId("reset-current-width"));
    expect(screen.getByTestId("grid-box-symbol-default")).toBeInTheDocument();
    expect(screen.getByTestId("designer-undo-banner")).toBeInTheDocument();

    // 点击撤销 → 回到删除符号方框后的状态
    await user.click(screen.getByTestId("designer-undo-button"));
    expect(
      screen.queryByTestId("grid-box-symbol-default"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("designer-undo-banner"),
    ).not.toBeInTheDocument();
  });
});
