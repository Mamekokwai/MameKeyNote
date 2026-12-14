// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  KeymapValidationError,
  StorageConflictError,
  type Keymap,
  type Storage,
} from "@mamekeynote/core";
import {
  AppShell,
  checkForAppUpdate,
  COLOR_SCHEMES,
  compareSemver,
  contrastRatio,
  deriveThemeTokens,
  getCategoryColorVars,
  loadDeviceSettings,
  resetAllShortcuts,
  resetDeviceSettings,
  saveDeviceSettings,
} from "../src/index.js";

beforeEach(() => {
  Object.defineProperty(navigator, "language", {
    value: "zh-CN",
    configurable: true,
  });
  if (typeof window.localStorage?.clear === "function") {
    window.localStorage.clear();
  }
  resetAllShortcuts();
});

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
  const removeSpy = vi.fn(async (name: string) => {
    store.delete(name);
  });
  const renameSpy = vi.fn(
    async (oldName: string, newName: string, data: Keymap) => {
      store.delete(oldName);
      store.set(newName, structuredClone(data));
    },
  );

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
    remove: removeSpy,
    rename: renameSpy,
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

  return { storage, store, saveSpy, forceSaveSpy, removeSpy, renameSpy };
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

describe("Quiet Pro Design Tokens", () => {
  it("guarantees WCAG AA (>= 4.5:1) contrast on primary buttons across all 11 schemes in light and dark modes", () => {
    for (const variant of ["light", "dark"] as const) {
      for (const scheme of COLOR_SCHEMES) {
        const tokens = deriveThemeTokens(variant, scheme);
        const ratio = contrastRatio(
          tokens["--qp-button-primary-bg"],
          tokens["--qp-text-on-accent"],
        );
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("assigns deterministic CSS variable pairs per category name", () => {
    const fileToneA = getCategoryColorVars("文件");
    const fileToneB = getCategoryColorVars("文件");
    const customToneA = getCategoryColorVars("装配体约束");
    const customToneB = getCategoryColorVars("装配体约束");
    expect(fileToneA).toEqual(fileToneB);
    expect(customToneA).toEqual(customToneB);
    expect(customToneA.bgVar).toMatch(/^var\(--qp-cat-[0-5]-bg\)$/);
  });
});

describe("AppShell UI", () => {
  it("renders ANSI-87 keys, switches modifier layers, and edits/deletes bindings with autosave", async () => {
    const user = userEvent.setup();
    const { storage, saveSpy } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);

    // Base layer shows KeyF action in keyboard & layer overview
    const overview = await screen.findByRole("region", {
      name: "本层快捷键总览",
    });
    expect(within(overview).getByText("整屏显示")).toBeInTheDocument();
    expect(screen.queryByText("保存")).not.toBeInTheDocument();

    // Modifier bar shows binding counts & category legend
    const modRegion = screen.getByRole("region", { name: "修饰键层切换" });
    const ctrlLayerBtn = within(modRegion).getByRole("button", {
      name: /Ctrl\s*1/,
    });
    await user.click(ctrlLayerBtn);
    expect(screen.getByTestId("active-layer-label")).toHaveTextContent("Ctrl");
    expect(within(overview).getByText("保存")).toBeInTheDocument();

    // Clicking item in LayerOverviewPanel selects the key and populates BindingSidebar
    await user.click(within(overview).getByRole("button", { name: /保存/ }));

    const actionInput = screen.getByLabelText("操作名 (action)");
    expect(actionInput).toHaveValue("保存");
    await user.clear(actionInput);
    await user.type(actionInput, "快速保存");

    await waitFor(() => {
      const lastSaved = saveSpy.mock.calls.at(-1)?.[1];
      expect(
        lastSaved?.bindings.find((b) => b.code === "KeyS" && b.mods[0] === "Ctrl")
          ?.action,
      ).toBe("快速保存");
    });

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
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "选择软件" })).toHaveTextContent(
        "SolidWorks",
      );
    });

    await user.click(screen.getByRole("button", { name: "新建软件" }));
    const nameInput = screen.getByLabelText("新软件名称");

    await user.type(nameInput, "solidworks");
    await user.click(screen.getByRole("button", { name: "确认创建" }));
    expect(screen.getByRole("alert")).toHaveTextContent("已存在同名");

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
      expect(screen.getByRole("combobox", { name: "选择软件" })).toHaveTextContent(
        "VSCode",
      );
    });

    const searchInput = screen.getByLabelText("搜索快捷键");
    await user.type(searchInput, "命令面板");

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

  it("flushes pending debounced save before switching apps via QuietSelect or data directory", async () => {
    const user = userEvent.setup();
    const { storage, saveSpy } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
      VSCode: VSCODE_KEYMAP,
    });

    render(<AppShell storage={storage} autoSaveDelayMs={60_000} />);
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "选择软件" })).toHaveTextContent(
        "SolidWorks",
      );
    });

    const keyF = document.querySelector('button[data-key-code="KeyF"]');
    await user.click(keyF!);
    const actionInput = screen.getByLabelText("操作名 (action)");
    await user.type(actionInput, "2");
    expect(saveSpy).not.toHaveBeenCalled();

    // Open QuietSelect dropdown and pick VSCode
    await user.click(screen.getByRole("combobox", { name: "选择软件" }));
    await user.click(screen.getByRole("option", { name: "VSCode" }));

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

    const keyA = document.querySelector('button[data-key-code="KeyA"]');
    await user.click(keyA!);
    await user.type(screen.getByLabelText("操作名 (action)"), "全选测试");
    const callsBeforeDirSwitch = saveSpy.mock.calls.length;

    // Data directory setting now lives in SettingsView
    await user.click(screen.getByRole("button", { name: "设置" }));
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

    saveSpy.mockRejectedValue(new StorageConflictError("SolidWorks"));

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByRole("region", { name: "本层快捷键总览" });

    const keyF = document.querySelector('button[data-key-code="KeyF"]');
    await user.click(keyF!);
    await user.type(screen.getByLabelText("操作名 (action)"), "修改");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("已被外部程序修改");
    expect(forceSaveSpy).not.toHaveBeenCalled();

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

  it("switches themes and records custom shortcuts in SettingsView synced with QuietTooltip", async () => {
    const user = userEvent.setup();
    const { storage } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "选择软件" })).toHaveTextContent(
        "SolidWorks",
      );
    });

    // Navigate to Settings
    await user.click(screen.getByRole("button", { name: "设置" }));
    expect(screen.getByText("界面外观与主题色卡")).toBeInTheDocument();

    // Switch to Dark mode + Catppuccin scheme
    const appearanceGroup = screen.getByRole("radiogroup", { name: "外观模式" });
    await user.click(within(appearanceGroup).getByRole("radio", { name: "深色" }));
    expect(document.documentElement.dataset.theme).toBe("dark");

    const catppuccinBtn = screen.getByRole("button", { name: "Catppuccin" });
    await user.click(catppuccinBtn);
    expect(catppuccinBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      document.documentElement.style.getPropertyValue("--qp-accent-default"),
    ).toBe(deriveThemeTokens("dark", "catppuccin")["--qp-accent-default"]);

    // Record custom shortcut for app.newSoftware -> Ctrl+Shift+N
    const recordBtn = screen.getByRole("button", {
      name: "录制快捷键：新建软件档案",
    });
    await user.click(recordBtn);
    expect(recordBtn).toHaveTextContent("请按键...");

    fireEvent.keyDown(window, {
      key: "n",
      ctrlKey: true,
      shiftKey: true,
    });
    expect(recordBtn).toHaveTextContent("Ctrl+Shift+N");

    // Return to workbench and hover "新建软件" -> QuietTooltip displays Ctrl+Shift+N
    await user.click(screen.getByRole("button", { name: "工作台" }));
    const newAppBtn = screen.getByRole("button", { name: "新建软件" });
    await user.hover(newAppBtn);

    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent("新建软件档案");
    expect(tooltip).toHaveTextContent("Ctrl+Shift+N");
  });

  it("compares semver versions, checks GitHub Releases updates, and opens sponsor dialog in AboutView", async () => {
    expect(compareSemver("0.3.0", "0.2.0")).toBeGreaterThan(0);
    expect(compareSemver("v0.2.0", "0.2.0")).toBe(0);

    const mockFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: "v0.3.0",
        html_url: "https://github.com/demo/mamekeynote-releases/releases/tag/v0.3.0",
        body: "新增按键录制与分类着色",
      }),
    })) as unknown as typeof fetch;

    const directResult = await checkForAppUpdate(
      { releaseRepo: "demo/mamekeynote-releases", channel: "stable" },
      mockFetch,
    );
    expect(directResult.status).toBe("available");
    expect(directResult.latestVersion).toBe("0.3.0");

    const user = userEvent.setup();
    const { storage } = createMemoryStorage({ SolidWorks: SOLIDWORKS_KEYMAP });
    render(
      <AppShell
        storage={storage}
        onCheckUpdate={(cfg) => checkForAppUpdate(cfg, mockFetch)}
      />,
    );
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "选择软件" })).toHaveTextContent(
        "SolidWorks",
      );
    });

    await user.click(screen.getByRole("button", { name: "关于" }));
    const repoInput = screen.getByLabelText("公开分发仓库（格式 owner/repo）");
    await user.clear(repoInput);
    await user.type(repoInput, "demo/mamekeynote-releases");
    await user.click(screen.getByRole("button", { name: "检查更新" }));

    const statusBox = await screen.findByRole("status");
    expect(statusBox).toHaveTextContent("发现新版本 v0.3.0");

    // Verify sponsor dialog opens and shows WeChat + Ko-fi
    await user.click(screen.getByRole("button", { name: "赞助项目" }));
    const sponsorDialog = await screen.findByRole("dialog", { name: "赞助项目" });
    expect(sponsorDialog).toHaveTextContent("微信赞赏");
    expect(sponsorDialog).toHaveTextContent("Ko-fi");
  });

  it("supports renaming and deleting software from the software dropdown", async () => {
    const user = userEvent.setup();
    const { storage, renameSpy, removeSpy } = createMemoryStorage({
      solidcraft: { ...SOLIDWORKS_KEYMAP, app: "solidcraft" },
      VSCode: VSCODE_KEYMAP,
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByRole("region", { name: "本层快捷键总览" });

    // Open dropdown -> click rename on solidcraft
    await user.click(screen.getByRole("combobox", { name: "选择软件" }));
    await user.click(screen.getByRole("button", { name: "重命名软件：solidcraft" }));

    const renameInput = screen.getByLabelText("重命名软件名称");
    await user.clear(renameInput);
    await user.type(renameInput, "SolidWorks");
    await user.click(screen.getByRole("button", { name: "确认重命名" }));

    await waitFor(() => {
      expect(renameSpy).toHaveBeenCalledWith(
        "solidcraft",
        "SolidWorks",
        expect.objectContaining({ app: "SolidWorks" }),
      );
      expect(screen.getByRole("combobox", { name: "选择软件" })).toHaveTextContent(
        "SolidWorks",
      );
    });

    // Open dropdown -> click delete on SolidWorks -> confirm -> switches to VSCode
    await user.click(screen.getByRole("combobox", { name: "选择软件" }));
    await user.click(screen.getByRole("button", { name: "删除软件：SolidWorks" }));
    await user.click(screen.getByRole("button", { name: "确认删除" }));

    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledWith("SolidWorks");
      expect(screen.getByRole("combobox", { name: "选择软件" })).toHaveTextContent(
        "VSCode",
      );
    });
  });

  it("copies reference codeblock after flushing pending save, handles missing .obsidian, and copies inline latest data", async () => {
    const user = userEvent.setup();
    const writeTextSpy = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextSpy },
      configurable: true,
    });

    const { storage, saveSpy } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
    });
    const resolvePath = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true as const,
        relativePath: "快捷键/SolidWorks.json",
      })
      .mockResolvedValueOnce({
        ok: false as const,
        reason: "未找到 .obsidian 文件夹",
      });

    render(
      <AppShell
        storage={storage}
        autoSaveDelayMs={60_000}
        resolveObsidianPath={resolvePath}
      />,
    );
    await screen.findByRole("region", { name: "本层快捷键总览" });

    // Make an unsaved edit -> click 复制引用 -> must flush save first!
    const keyF = document.querySelector('button[data-key-code="KeyF"]');
    await user.click(keyF!);
    await user.type(screen.getByLabelText("操作名 (action)"), "Pro");
    expect(saveSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "复制引用" }));
    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
      expect(writeTextSpy).toHaveBeenCalledWith(
        "```mamehotkey\nfile: 快捷键/SolidWorks.json\n```",
      );
    });

    // Second click when .obsidian not found -> opens 3-choice CopyFallbackModal
    await user.click(screen.getByRole("button", { name: "复制引用" }));
    const dialog = await screen.findByRole("dialog", {
      name: "未找到 Obsidian 仓库目录",
    });
    expect(dialog).toHaveTextContent("未找到 .obsidian 文件夹");

    // Click "改为复制内嵌" -> copies latest in-memory JSON fenced block
    await user.click(within(dialog).getByRole("button", { name: /改为复制内嵌/ }));
    await waitFor(() => {
      const lastCopied = String(writeTextSpy.mock.calls.at(-1)?.[0] ?? "");
      expect(lastCopied).toContain("```mamehotkey\n{");
      expect(lastCopied).toContain("整屏显示Pro");
    });
  });

  it("supports duplicating software from the software dropdown and CopyFallbackModal vault/export actions", async () => {
    const user = userEvent.setup();
    const writeTextSpy = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextSpy },
      configurable: true,
    });

    const { storage, saveSpy } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
    });
    const saveToVaultSpy = vi.fn(async () => ({
      ok: true as const,
      relativePath: "快捷键/SolidWorks.json",
    }));
    const exportSpy = vi.fn(async () => "D:\\Backup\\SolidWorks.json");

    render(
      <AppShell
        storage={storage}
        autoSaveDelayMs={20}
        resolveObsidianPath={async () => ({
          ok: false,
          reason: "不在仓库内",
        })}
        saveToPickedVaultDir={saveToVaultSpy}
        exportKeymapToFile={exportSpy}
      />,
    );
    await screen.findByRole("region", { name: "本层快捷键总览" });

    // Duplicate SolidWorks from dropdown
    await user.click(screen.getByRole("combobox", { name: "选择软件" }));
    await user.click(screen.getByRole("button", { name: "复制软件：SolidWorks" }));
    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith(
        "SolidWorks (2)",
        expect.objectContaining({ app: "SolidWorks (2)" }),
      );
      expect(screen.getByRole("combobox", { name: "选择软件" })).toHaveTextContent(
        "SolidWorks (2)",
      );
    });

    // Open CopyFallbackModal and test vault dir pick + export file
    await user.click(screen.getByRole("button", { name: "复制引用" }));
    const dialog1 = await screen.findByRole("dialog", {
      name: "未找到 Obsidian 仓库目录",
    });
    await user.click(
      within(dialog1).getByRole("button", { name: /指定其他保存目录/ }),
    );
    await waitFor(() => {
      expect(saveToVaultSpy).toHaveBeenCalled();
      expect(writeTextSpy).toHaveBeenCalledWith(
        "```mamehotkey\nfile: 快捷键/SolidWorks.json\n```",
      );
    });

    await user.click(screen.getByRole("button", { name: "复制引用" }));
    const dialog2 = await screen.findByRole("dialog", {
      name: "未找到 Obsidian 仓库目录",
    });
    await user.click(
      within(dialog2).getByRole("button", { name: /导出文件到任意位置/ }),
    );
    await waitFor(() => {
      expect(exportSpy).toHaveBeenCalled();
    });
  });

  it("persists device-local settings per scope in localStorage", () => {
    const store = new Map<string, string>();
    const originalStorage = Object.getOwnPropertyDescriptor(
      window,
      "localStorage",
    );
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
        clear: () => {
          store.clear();
        },
      },
    });
    try {
      const scope = "obsidian:TestVault";
      const initial = loadDeviceSettings(scope);
      expect(initial.dataDir).toBe("MameKeyNote");
      expect(initial.compactMode).toBe(true);

      saveDeviceSettings(
        {
          ...initial,
          dataDir: "_数据库",
          exportScale: 3,
          showNotes: false,
        },
        scope,
      );
      const reloaded = loadDeviceSettings(scope);
      expect(reloaded.dataDir).toBe("_数据库");
      expect(reloaded.exportScale).toBe(3);
      expect(reloaded.showNotes).toBe(false);

      // Different scope remains isolated
      expect(loadDeviceSettings("obsidian:OtherVault").dataDir).toBe(
        "MameKeyNote",
      );

      resetDeviceSettings(scope);
      expect(loadDeviceSettings(scope).dataDir).toBe("MameKeyNote");
    } finally {
      if (originalStorage) {
        Object.defineProperty(window, "localStorage", originalStorage);
      }
    }
  });

  it("opens ExportImageModal and exports standalone SVG with selected theme and scope", async () => {
    const user = userEvent.setup();
    const { storage } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
    });
    const exportSvgSpy = vi.fn(
      async (_fileName: string, _svgText: string) => "D:\\Exports\\SolidWorks.svg",
    );

    render(
      <AppShell
        storage={storage}
        autoSaveDelayMs={20}
        exportSvgToFile={exportSvgSpy}
      />,
    );
    await screen.findByRole("region", { name: "本层快捷键总览" });

    await user.click(screen.getByRole("button", { name: "导出图片" }));
    const dialog = await screen.findByRole("dialog", { name: "复制与导出图片" });
    await user.click(within(dialog).getByRole("radio", { name: "深色" }));
    await user.click(within(dialog).getByRole("button", { name: "导出 SVG" }));

    await waitFor(() => {
      expect(exportSvgSpy).toHaveBeenCalledWith(
        "SolidWorks",
        expect.stringContaining('<svg xmlns="http://www.w3.org/2000/svg"'),
      );
      const svgArg = String(exportSvgSpy.mock.calls[0]?.[1] ?? "");
      expect(svgArg).toContain('fill="#1b1e24"');
      expect(svgArg).toContain("整屏显示");
    });
  });
});
