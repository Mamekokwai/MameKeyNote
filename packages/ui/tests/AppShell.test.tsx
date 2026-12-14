// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  KeymapValidationError,
  StorageConflictError,
  type Keymap,
  type Storage,
} from "@mamekeynote/core";
import { AppShell } from "../src/index.js";

afterEach(() => {
  cleanup();
});

function createMemoryStorage(
  initial: Record<string, Keymap | Error>,
  options: { dataDir?: string } = {},
) {
  const store = new Map<string, Keymap | Error>(Object.entries(initial));
  let currentDir = options.dataDir ?? "C:\\Users\\Demo\\MameKeyNote";
  const saveSpy = vi.fn(async (name: string, data: Keymap) => {
    store.set(name, structuredClone(data));
  });
  const forceSaveSpy = vi.fn(async (name: string, data: Keymap) => {
    store.set(name, structuredClone(data));
  });

  const storage: Storage = {
    async list() {
      return Array.from(store.keys());
    },
    async load(name: string) {
      const value = store.get(name);
      if (!value) {
        throw new Error(`not found: ${name}`);
      }
      if (value instanceof Error) {
        throw value;
      }
      return structuredClone(value);
    },
    save: saveSpy,
    forceSave: forceSaveSpy,
    async getDataDir() {
      return currentDir;
    },
    async chooseDataDir() {
      currentDir = "D:\\ObsidianVault\\Keymaps";
      return currentDir;
    },
    async resetDataDir() {
      currentDir = "C:\\Users\\Demo\\MameKeyNote";
      return currentDir;
    },
  };

  return { storage, store, saveSpy, forceSaveSpy };
}

const SOLIDWORKS_KEYMAP: Keymap = {
  version: 1,
  app: "SolidWorks",
  layout: "ansi-87",
  bindings: [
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

const VSCODE_KEYMAP: Keymap = {
  version: 1,
  app: "VSCode",
  layout: "ansi-87",
  bindings: [
    {
      mods: ["Ctrl", "Shift"],
      code: "KeyP",
      action: "命令面板",
      note: "",
      category: "导航",
    },
  ],
};

describe("AppShell UI", () => {
  it("renders ANSI-87 keys, switches modifier layers, and edits/deletes bindings with autosave", async () => {
    const user = userEvent.setup();
    const { storage, saveSpy } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);

    // Base layer shows KeyF action "整屏显示"
    expect(await screen.findByText("整屏显示")).toBeInTheDocument();
    expect(screen.queryByText("保存")).not.toBeInTheDocument();

    // Switch to Ctrl layer -> shows KeyS action "保存"
    const modRegion = screen.getByRole("region", { name: "修饰键层切换" });
    await user.click(within(modRegion).getByRole("button", { name: "Ctrl" }));
    expect(screen.getByTestId("active-layer-label")).toHaveTextContent("Ctrl");
    expect(screen.getByText("保存")).toBeInTheDocument();

    // Click KeyS and edit action
    const keyS = document.querySelector('button[data-key-code="KeyS"]');
    expect(keyS).not.toBeNull();
    await user.click(keyS!);

    const actionInput = screen.getByLabelText("操作名 (action)");
    expect(actionInput).toHaveValue("保存");
    await user.clear(actionInput);
    await user.type(actionInput, "快速保存");

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
    const lastSaved = saveSpy.mock.calls.at(-1)?.[1];
    expect(
      lastSaved?.bindings.find((b) => b.code === "KeyS" && b.mods[0] === "Ctrl")
        ?.action,
    ).toBe("快速保存");

    // Delete binding
    await user.click(screen.getByRole("button", { name: "删除绑定" }));
    await waitFor(() => {
      const latest = saveSpy.mock.calls.at(-1)?.[1];
      expect(
        latest?.bindings.some((b) => b.code === "KeyS" && b.mods[0] === "Ctrl"),
      ).toBe(false);
    });
  });

  it("supports creating Chinese app names and rejects duplicate/illegal names", async () => {
    const user = userEvent.setup();
    const { storage, saveSpy } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByText("整屏显示");

    await user.click(screen.getByRole("button", { name: "+ 新建软件" }));
    const nameInput = screen.getByLabelText("新软件名称");

    // Duplicate (case-insensitive)
    await user.type(nameInput, "solidworks");
    await user.click(screen.getByRole("button", { name: "确认创建" }));
    expect(screen.getByRole("alert")).toHaveTextContent("已存在同名");

    // Chinese name succeeds
    await user.clear(nameInput);
    await user.type(nameInput, "剪映专业版");
    await user.click(screen.getByRole("button", { name: "确认创建" }));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith(
        "剪映专业版",
        expect.objectContaining({ app: "剪映专业版", layout: "ansi-87" }),
      );
    });
  });

  it("searches across layers, displays layer labels, and jumps to matched layer on click", async () => {
    const user = userEvent.setup();
    const { storage } = createMemoryStorage({
      VSCode: VSCODE_KEYMAP,
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await waitFor(() => {
      expect(screen.getByLabelText("选择软件")).toHaveValue("VSCode");
    });

    const searchInput = screen.getByLabelText("搜索快捷键");
    await user.type(searchInput, "命令面板");

    // Match appears with Ctrl + Shift layer indicator
    const matchBtn = await screen.findByRole("button", {
      name: /命令面板.*Ctrl \+ Shift/,
    });
    expect(matchBtn).toBeInTheDocument();

    await user.click(matchBtn);
    expect(screen.getByTestId("active-layer-label")).toHaveTextContent(
      "Ctrl + Shift",
    );
    expect(screen.getByLabelText("操作名 (action)")).toHaveValue("命令面板");
  });

  it("flushes pending debounced save before switching apps or data directory", async () => {
    const user = userEvent.setup();
    const { storage, saveSpy } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
      VSCode: VSCODE_KEYMAP,
    });

    // Long debounce delay to ensure normal timer hasn't fired yet
    render(<AppShell storage={storage} autoSaveDelayMs={60_000} />);
    await screen.findByText("整屏显示");

    const keyF = document.querySelector('button[data-key-code="KeyF"]');
    await user.click(keyF!);
    const actionInput = screen.getByLabelText("操作名 (action)");
    await user.type(actionInput, "2");
    expect(saveSpy).not.toHaveBeenCalled();

    // Switching app flushes pending save first
    await user.selectOptions(screen.getByLabelText("选择软件"), "VSCode");
    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith(
        "SolidWorks",
        expect.objectContaining({
          bindings: expect.arrayContaining([
            expect.objectContaining({ code: "KeyF", action: "整屏显示2" }),
          ]),
        }),
      );
    });

    // Edit VSCode and switch data directory -> flushes pending save first
    const keyA = document.querySelector('button[data-key-code="KeyA"]');
    await user.click(keyA!);
    await user.type(screen.getByLabelText("操作名 (action)"), "全选测试");
    const callsBeforeDirSwitch = saveSpy.mock.calls.length;

    await user.click(screen.getByRole("button", { name: "选择数据目录" }));
    await waitFor(() => {
      expect(saveSpy.mock.calls.length).toBeGreaterThan(callsBeforeDirSwitch);
      expect(screen.getByTestId("data-dir-path")).toHaveTextContent(
        "D:\\ObsidianVault\\Keymaps",
      );
    });
  });

  it("locks corrupted files read-only and never overwrites them", async () => {
    const { storage, saveSpy } = createMemoryStorage({
      BrokenApp: new KeymapValidationError("JSON 解析失败"),
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("只读保护模式");
    expect(screen.getByTestId("save-status")).toHaveTextContent("文件损坏");
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it("prompts reload or overwrite on external modification conflict without silent overwrite", async () => {
    const user = userEvent.setup();
    const { storage, saveSpy, forceSaveSpy } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
    });

    saveSpy.mockRejectedValueOnce(new StorageConflictError("SolidWorks"));

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByText("整屏显示");

    const keyF = document.querySelector('button[data-key-code="KeyF"]');
    await user.click(keyF!);
    await user.type(screen.getByLabelText("操作名 (action)"), "修改");

    // Conflict alert appears with Reload and Overwrite choices
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("已被外部程序修改");
    expect(forceSaveSpy).not.toHaveBeenCalled();

    // User chooses Overwrite -> calls forceSave
    await user.click(screen.getByRole("button", { name: "覆盖保存" }));
    await waitFor(() => {
      expect(forceSaveSpy).toHaveBeenCalledWith(
        "SolidWorks",
        expect.objectContaining({
          bindings: expect.arrayContaining([
            expect.objectContaining({ code: "KeyF", action: "整屏显示修改" }),
          ]),
        }),
      );
    });
  });
});
