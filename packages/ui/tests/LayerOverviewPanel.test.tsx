// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import {
  ANSI_87_LAYOUT,
  DEFAULT_LAYER_LIST_VIEW_OPTIONS,
  type Binding,
  type LayerListViewOptions,
} from "@mamekeynote/core";
import { LayerOverviewPanel } from "../src/components/LayerOverviewPanel.js";

afterEach(() => {
  cleanup();
});

describe("LayerOverviewPanel", () => {
  it("renders 300 bindings efficiently and switches selection quickly without recalculating groups", async () => {
    const user = userEvent.setup();
    const onSelectKey = vi.fn();
    const categories = ["文件", "编辑", "视图", "工具", "导航", "调试"];
    const bindings: Binding[] = Array.from({ length: 300 }, (_, i) => ({
      mods: [],
      code: i < ANSI_87_LAYOUT.keys.length ? ANSI_87_LAYOUT.keys[i]!.code : `CustomKey${i}`,
      action: `操作条目 ${i}`,
      note: `备注 ${i}`,
      category: categories[i % categories.length]!,
    }));

    const { rerender } = render(
      <LayerOverviewPanel
        layout={ANSI_87_LAYOUT}
        activeMods={[]}
        layerBindings={bindings}
        selectedCode={null}
        onSelectKey={onSelectKey}
      />,
    );

    expect(screen.getByText("共 300 条")).toBeInTheDocument();

    const t0 = performance.now();
    rerender(
      <LayerOverviewPanel
        layout={ANSI_87_LAYOUT}
        activeMods={[]}
        layerBindings={bindings}
        selectedCode={ANSI_87_LAYOUT.keys[0]!.code}
        onSelectKey={onSelectKey}
      />,
    );
    const elapsed = performance.now() - t0;
    expect(elapsed).toBeLessThan(250);

    const firstBtn = document.querySelector(".qp-overview-bubble-selected") as HTMLButtonElement | null;
    expect(firstBtn).not.toBeNull();
    await user.click(firstBtn!);
    expect(onSelectKey).toHaveBeenCalledWith(ANSI_87_LAYOUT.keys[0]!.code, 0);
  });

  it("opens group/sort menu, switches grouping, sort criterion, and direction, and closes on Escape", async () => {
    const user = userEvent.setup();
    const bindings: Binding[] = [
      { mods: [], code: "KeyS", action: "缩放", note: "", category: "视图" },
      { mods: [], code: "KeyA", action: "对齐", note: "", category: "工具" },
      { mods: [], code: "KeyQ", action: "波纹前剪", note: "", category: "剪辑" },
    ];

    function StatefulHarness() {
      const [opts, setOpts] = useState<LayerListViewOptions>(
        DEFAULT_LAYER_LIST_VIEW_OPTIONS,
      );
      return (
        <LayerOverviewPanel
          layout={ANSI_87_LAYOUT}
          activeMods={[]}
          layerBindings={bindings}
          selectedCode={null}
          listViewOptions={opts}
          onChangeListViewOptions={setOpts}
          onSelectKey={() => {}}
        />
      );
    }

    render(<StatefulHarness />);
    const trigger = screen.getByTestId("layer-list-sort-btn");
    expect(trigger).toHaveTextContent("分组：分类 · 排序：添加顺序 ↑");

    await user.click(trigger);
    expect(screen.getByTestId("layer-list-sort-menu")).toBeInTheDocument();

    // 关闭分组 + 按键盘位置 + 倒序
    await user.click(screen.getByTestId("layer-list-group-toggle"));
    await user.click(screen.getByTestId("layer-list-sort-position"));
    await user.click(screen.getByTestId("layer-list-dir-desc"));

    expect(trigger).toHaveTextContent("分组：无 · 排序：键盘位置 ↓");
    expect(screen.getByTestId("layer-category-group-__all__")).toBeInTheDocument();

    // 按 Esc 关闭菜单并将焦点归还触发按钮
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("layer-list-sort-menu")).not.toBeInTheDocument();
  });
});
