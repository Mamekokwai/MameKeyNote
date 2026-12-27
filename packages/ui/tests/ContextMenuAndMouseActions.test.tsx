// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type {
  Keymap,
  KeymapSnapshotMeta,
  SaveSnapshotOptions,
  Storage,
} from "@mamekeynote/core";
import { AppShell } from "../src/components/AppShell.js";

afterEach(() => {
  cleanup();
});

function createMemoryStorage(initial: Record<string, Keymap>): {
  storage: Storage;
  store: Map<string, Keymap>;
  snapshots: Map<string, Array<{ meta: KeymapSnapshotMeta; data: Keymap }>>;
} {
  const store = new Map<string, Keymap>(
    Object.entries(initial).map(([k, v]) => [k, structuredClone(v)]),
  );
  const snapshots = new Map<
    string,
    Array<{ meta: KeymapSnapshotMeta; data: Keymap }>
  >();
  let seq = 1;

  const storage: Storage = {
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
    async saveSnapshot(
      name: string,
      data: Keymap,
      options: SaveSnapshotOptions,
    ) {
      const list = snapshots.get(name) ?? [];
      const id = `${Date.now() + seq}-${options.reason}`;
      seq += 1;
      const serialized = JSON.stringify(data);
      const meta: KeymapSnapshotMeta = {
        id,
        fileName: name,
        createdAt: new Date().toISOString(),
        reason: options.reason,
        bindingCount: data.bindings.length,
        bytes: serialized.length,
      };
      list.unshift({ meta, data: structuredClone(data) });
      const maxCount = options.maxCount ?? 20;
      if (list.length > maxCount) {
        list.length = maxCount;
      }
      snapshots.set(name, list);
      return meta;
    },
    async listSnapshots(name: string) {
      return (snapshots.get(name) ?? []).map((item) => item.meta);
    },
    async loadSnapshot(name: string, snapshotId: string) {
      const found = (snapshots.get(name) ?? []).find(
        (item) => item.meta.id === snapshotId,
      );
      if (!found) throw new Error(`Snapshot not found: ${snapshotId}`);
      return structuredClone(found.data);
    },
  };

  return { storage, store, snapshots };
}

describe("Context menus and mouse action keys", () => {
  it("removes glued delete X from non-empty combo tabs and requires right-click + confirmation dialog to clear layer", async () => {
    const { storage } = createMemoryStorage({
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

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);

    const comboBtn = await screen.findByRole("button", { name: /Ctrl\+Shift\s*1/ });
    // Non-empty combo tab must NOT have a glued × button next to it
    expect(
      screen.queryByRole("button", { name: /删除组合层|关闭空组合层/ }),
    ).toBeNull();

    // Right-click combo tab -> compact context menu appears with simplified labels
    fireEvent.contextMenu(comboBtn);
    const menu = await screen.findByRole("menu");
    expect(menu.className).toContain("qp-context-menu");
    const clearItem = within(menu).getByRole("menuitem", {
      name: /删除「Ctrl\+Shift」层|Delete "Ctrl\+Shift" layer/,
    });
    expect(clearItem).toHaveTextContent(/删除|Delete/);
    fireEvent.click(clearItem);

    // Must open explicit alertdialog confirmation stating exact binding count
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/Ctrl\+Shift/)).toBeTruthy();
    expect(
      within(dialog).getByText(/将删除 1 条快捷键|delete 1 shortcuts/),
    ).toBeTruthy();

    // Canceling keeps the combo layer intact
    fireEvent.click(within(dialog).getByRole("button", { name: /取消|Cancel/ }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("button", { name: /Ctrl\+Shift\s*1/ })).toBeTruthy();

    // Confirming clears the layer and shows Undo notice
    fireEvent.contextMenu(screen.getByRole("button", { name: /Ctrl\+Shift\s*1/ }));
    const menu2 = await screen.findByRole("menu");
    fireEvent.click(
      within(menu2).getByRole("menuitem", {
        name: /删除「Ctrl\+Shift」层|Delete "Ctrl\+Shift" layer/,
      }),
    );
    const dialog2 = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog2).getByRole("button", { name: /确认清空|Clear layer/ }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /Ctrl\+Shift/ })).toBeNull();
    });
    expect(screen.getByTestId("notice-action-btn")).toHaveTextContent(/撤销|Undo/);
  });

  it("E2E: deletes a 9-binding layer -> autosaves -> undoes to restore disk -> deletes again, reopens, and restores from history snapshot", async () => {
    const nineKeys = [
      "KeyQ",
      "KeyW",
      "KeyE",
      "KeyR",
      "KeyT",
      "KeyY",
      "KeyU",
      "KeyI",
      "KeyO",
    ];
    const { storage, store, snapshots } = createMemoryStorage({
      Blender: {
        version: 1,
        app: "Blender",
        layout: "ansi-87",
        defaultLocale: "zh",
        bindings: nineKeys.map((code, idx) => ({
          mods: ["Ctrl", "Shift"],
          code,
          action: `批量操作 ${idx + 1}`,
          note: "",
          category: "编辑",
        })),
      },
    });

    const firstRender = render(
      <AppShell storage={storage} autoSaveDelayMs={20} />,
    );

    const comboBtn = await screen.findByRole("button", {
      name: /Ctrl\+Shift\s*9/,
    });

    // 1) Delete the 9-binding layer via context menu + confirmation dialog
    fireEvent.contextMenu(comboBtn);
    const menu = await screen.findByRole("menu");
    fireEvent.click(
      within(menu).getByRole("menuitem", {
        name: /删除「Ctrl\+Shift」层|Delete "Ctrl\+Shift" layer/,
      }),
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText(/将删除 9 条快捷键|delete 9 shortcuts/),
    ).toBeTruthy();
    fireEvent.click(
      within(dialog).getByRole("button", { name: /确认清空|Clear layer/ }),
    );

    // Wait for autosave to persist 0 bindings to disk and snapshot to be saved
    await waitFor(() => {
      expect(store.get("Blender")?.bindings).toHaveLength(0);
    });
    await waitFor(() => {
      const snaps = snapshots.get("Blender") ?? [];
      expect(snaps.some((s) => s.meta.bindingCount === 9)).toBe(true);
    });

    // 2) Click Undo in the 8s toast -> restores all 9 bindings and autosaves back to disk
    const undoBtn = screen.getByTestId("notice-action-btn");
    fireEvent.click(undoBtn);
    await waitFor(() => {
      expect(store.get("Blender")?.bindings).toHaveLength(9);
    });
    expect(
      await screen.findByRole("button", { name: /Ctrl\+Shift\s*9/ }),
    ).toBeTruthy();

    // 3) Delete the 9-binding layer again, autosave 0 bindings, then close (unmount) & reopen (remount)
    fireEvent.contextMenu(
      screen.getByRole("button", { name: /Ctrl\+Shift\s*9/ }),
    );
    const menu2 = await screen.findByRole("menu");
    fireEvent.click(
      within(menu2).getByRole("menuitem", {
        name: /删除「Ctrl\+Shift」层|Delete "Ctrl\+Shift" layer/,
      }),
    );
    const dialog2 = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(dialog2).getByRole("button", { name: /确认清空|Clear layer/ }),
    );
    await waitFor(() => {
      expect(store.get("Blender")?.bindings).toHaveLength(0);
    });

    firstRender.unmount();

    // 4) Reopen app: in-memory undo stack is gone, restore from History Snapshots modal
    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByRole("button", { name: /(?:默认|Base)\s*0/ });
    expect(screen.queryByRole("button", { name: /Ctrl\+Shift/ })).toBeNull();

    fireEvent.click(
      screen.getByRole("button", {
        name: /更多选项|More options/,
      }),
    );
    const moreMenu = await screen.findByRole("menu", {
      name: /更多选项|More options/,
    });
    fireEvent.click(
      within(moreMenu).getByRole("menuitem", {
        name: /历史版本|Version History/,
      }),
    );

    const historyModal = await screen.findByTestId("history-snapshot-modal");
    const targetSnap = (snapshots.get("Blender") ?? []).find(
      (s) => s.meta.bindingCount === 9,
    );
    expect(targetSnap).toBeDefined();

    const snapRow = within(historyModal).getByTestId(
      `snapshot-item-${targetSnap!.meta.id}`,
    );
    fireEvent.click(
      within(snapRow).getByRole("button", { name: /恢复此版本|Restore/ }),
    );
    fireEvent.click(
      within(snapRow).getByRole("button", { name: /确认恢复|Confirm Restore/ }),
    );

    // Disk file restored to 9 bindings and a before-restore safety snapshot was written
    await waitFor(() => {
      expect(store.get("Blender")?.bindings).toHaveLength(9);
    });
    expect(
      (snapshots.get("Blender") ?? []).some(
        (s) => s.meta.reason === "before-restore",
      ),
    ).toBe(true);
    expect(
      await screen.findByRole("button", { name: /Ctrl\+Shift\s*9/ }),
    ).toBeTruthy();
  });

  it("supports binding Shift + MouseRight via MouseActionStrip without missing-key warnings and supports keycap right-click delete", async () => {
    const { storage } = createMemoryStorage({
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
    // 0 绑定标准修饰层已收纳进「组合 / 修饰键」，从弹出面板选择 Shift 切入
    fireEvent.click(screen.getByRole("button", { name: /组合 \/ 修饰键|Combo \/ Mod/ }));
    const comboDialog = screen.getByRole("dialog", { name: /组合层与自定义修饰键|Combo layer/ });
    fireEvent.click(within(comboDialog).getByRole("button", { name: /^Shift$/ }));
    fireEvent.click(within(comboDialog).getByRole("button", { name: /切换到 Shift|Switch to Shift/ }));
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
    expect(screen.queryByText(/当前配列没有这个键|Not on layout/)).toBeNull();
    // 底部列表鼠标徽章即使开启图标模式也应显示鼠标键名（如「鼠标右键」）
    expect(screen.getByTestId("mouse-icon-badge-MouseRight")).toHaveTextContent(/鼠标右键|Right Click/);
  });
});
