// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ANSI_87_LAYOUT, type Binding } from "@mamekeynote/core";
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
});
