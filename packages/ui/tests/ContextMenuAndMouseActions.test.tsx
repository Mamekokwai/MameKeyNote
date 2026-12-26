// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Keymap, Storage } from "@mamekeynote/core";
import { AppShell } from "../src/components/AppShell.js";

afterEach(() => {
  cleanup();
});

function createMemoryStorage(initial: Record<string, Keymap>): Storage {
  const store = new Map<string, Keymap>(
    Object.entries(initial).map(([k, v]) => [k, structuredClone(v)]),
  );
  return {
    async list() {
      return Array.from(store.keys()).sort();
    },
    async load(name: string) {
      const found = store.get(name);
      if (!found) throw new Error(`Not found: ${name}`);
      return structuredClone(found);
    },
    async save(name: string, data: Keymap) {
      store.set(name, structuredClone(data));
    },
  };
}

describe("Context menus and mouse action keys", () => {
  it("removes glued delete X from non-empty combo tabs and requires right-click + confirmation dialog to clear layer", async () => {
    const storage = createMemoryStorage({
      Blender: {
        version: 1,
        app: "Blender",
        layout: "ansi-87",
        defaultLocale: "zh",
        bindings: [
          {
            mods: ["Ctrl", "Shift"],
            code: "KeyZ",
            action: "重做操作",
            note: "",
            category: "编辑",
          },
        ],
      },
    });

    render(<AppShell storage={storage} />);

    const comboBtn = await screen.findByRole("button", { name: /Ctrl\+Shift\s*1/ });
    // Non-empty combo tab must NOT have a glued × button next to it
    expect(
      screen.queryByRole("button", { name: /删除组合层|关闭空组合层/ }),
    ).toBeNull();

    // Right-click combo tab -> context menu appears
    fireEvent.contextMenu(comboBtn);
    const menu = await screen.findByRole("menu");
    const clearItem = within(menu).getByRole("menuitem", {
      name: /清空该层快捷键（1 条）|Clear 1 shortcuts in this layer/,
    });
    fireEvent.click(clearItem);

    // Must open explicit alertdialog confirmation (no silent deletion)
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/Ctrl\+Shift/)).toBeTruthy();

    // Canceling keeps the combo layer intact
    fireEvent.click(within(dialog).getByRole("button", { name: /取消|Cancel/ }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("button", { name: /Ctrl\+Shift\s*1/ })).toBeTruthy();

    // Confirming clears the layer
    fireEvent.contextMenu(screen.getByRole("button", { name: /Ctrl\+Shift\s*1/ }));
    const menu2 = await screen.findByRole("menu");
    fireEvent.click(
      within(menu2).getByRole("menuitem", {
        name: /清空该层快捷键（1 条）|Clear 1 shortcuts in this layer/,
      }),
    );
    const dialog2 = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog2).getByRole("button", { name: /确认清空|Clear layer/ }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /Ctrl\+Shift/ })).toBeNull();
    });
  });

  it("supports binding Shift + MouseRight via MouseActionStrip without missing-key warnings and supports keycap right-click delete", async () => {
    const storage = createMemoryStorage({
      Blender: {
        version: 1,
        app: "Blender",
        layout: "ansi-87",
        defaultLocale: "zh",
        bindings: [
          {
            mods: [],
            code: "KeyG",
            action: "移动物体",
            note: "",
            category: "变换",
          },
        ],
      },
    });

    render(<AppShell storage={storage} />);
    let keyGBtn: HTMLButtonElement | null = null;
    await waitFor(() => {
      keyGBtn = document.querySelector<HTMLButtonElement>(
        'button[data-key-code="KeyG"]',
      );
      expect(keyGBtn).not.toBeNull();
    });

    // Right-click bound keycap KeyG -> delete binding via context menu
    fireEvent.contextMenu(keyGBtn!);
    const keyMenu = await screen.findByRole("menu");
    expect(
      within(keyMenu).getByRole("menuitem", { name: /编辑快捷键|Edit shortcut/ }),
    ).toBeTruthy();
    expect(
      within(keyMenu).getByRole("menuitem", { name: /复制快捷键文本|Copy shortcut text/ }),
    ).toBeTruthy();
    fireEvent.click(
      within(keyMenu).getByRole("menuitem", { name: /删除此绑定|Delete binding/ }),
    );

    await waitFor(() => {
      expect(screen.queryByText("移动物体")).toBeNull();
    });

    // Switch to Shift layer and toggle MouseActionStrip
    fireEvent.click(screen.getByRole("button", { name: /^Shift\s*0$/ }));
    fireEvent.click(screen.getByTestId("toggle-mouse-strip-btn"));

    const mouseStrip = await screen.findByTestId("mouse-action-strip");
    const rightClickBtn = within(mouseStrip).getByRole("button", { name: /右键|RMB/ });
    fireEvent.click(rightClickBtn);

    // Edit Shift + MouseRight in inspector
    const actionInput = await screen.findByLabelText(/操作名|Action/);
    fireEvent.change(actionInput, { target: { value: "旋转视角" } });

    // Mouse binding appears in LayerOverviewPanel with localized label and NO orphan warning
    await waitFor(() => {
      expect(screen.getAllByText("旋转视角").length).toBeGreaterThan(0);
    });
    expect(screen.queryByText(/当前配列无此键|Not on layout/)).toBeNull();
  });
});
