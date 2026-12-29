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
  parseKeymapJson,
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
  resolveInstallerFromRelease,
  resetAllShortcuts,
  resetDeviceSettings,
  saveDeviceSettings,
} from "../src/index.js";

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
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
  vi.restoreAllMocks();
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
  defaultLocale: "zh",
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
  defaultLocale: "zh",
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

    const actionInput = screen.getByLabelText("操作名");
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

  it("filters across layers on search: highlights matching layers/keys/overview items and dims non-matching keys without showing a search result list", async () => {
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

    // 顶部不再渲染独立的搜索结果列表，改为输入框内显示匹配总数
    expect(
      screen.queryByRole("region", { name: "软件内快捷键搜索结果" }),
    ).toBeNull();
    expect(screen.getByTestId("search-match-count")).toHaveTextContent("1 项");

    // 修饰层标签：命中的 Ctrl+Shift 高亮，未命中的默认层暗淡
    const comboBtn = screen.getByRole("button", { name: /Ctrl\+Shift\s*1/ });
    const baseBtn = screen.getByRole("button", { name: /默认\s*0/ });
    expect(comboBtn).toHaveAttribute("data-search-layer", "hit");
    expect(baseBtn).toHaveAttribute("data-search-layer", "dim");

    // 切换到命中的 Ctrl+Shift 层后，目标键 KeyP 高亮，其余键（含未设置快捷键的键）暗淡
    await user.click(comboBtn);
    expect(screen.getByTestId("active-layer-label")).toHaveTextContent(
      "Ctrl + Shift",
    );
    const keyP = document.querySelector('button[data-key-code="KeyP"]');
    expect(keyP).toHaveAttribute("data-search-match", "current");
    expect(keyP?.className).not.toContain("qp-keycap-search-dimmed");

    // 点击命中的 KeyP 即可编辑
    await user.click(keyP!);
    expect(screen.getByLabelText("操作名")).toHaveValue("命令面板");
  });

  it("moves search scope toggles into an in-input filter popover with narrowed badge, keyboard navigation, and scope filtering", async () => {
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

    // 默认不渲染裸露的「描 / 类 / 键」小按钮，占位文字保持不变
    expect(screen.queryByTestId("search-scope-toggles")).toBeNull();
    const searchInput = screen.getByLabelText("搜索快捷键");
    expect(searchInput).toHaveAttribute(
      "placeholder",
      "搜索操作名、分类或按键...",
    );

    // 默认全部范围选中，触发图标无收窄小圆点
    const trigger = screen.getByTestId("search-scope-trigger");
    expect(trigger).toHaveAttribute("data-scope-narrowed", "false");
    expect(screen.queryByTestId("search-scope-dot")).toBeNull();

    // 输入 "KeyP" 默认全部范围能命中 1 项
    await user.type(searchInput, "KeyP");
    expect(screen.getByTestId("search-match-count")).toHaveTextContent("1 项");

    // 键盘打开弹出层（聚焦触发器后按 ArrowDown），方向键导航并用 Enter 取消「键值」
    trigger.focus();
    await user.keyboard("{ArrowDown}");
    const popover = await screen.findByTestId("search-scope-popover");
    const descItem = within(popover).getByTestId("search-scope-description");
    const catItem = within(popover).getByTestId("search-scope-category");
    const keyItem = within(popover).getByTestId("search-scope-key");

    await waitFor(() => {
      expect(descItem).toHaveFocus();
    });
    expect(descItem).toHaveAttribute("aria-checked", "true");
    expect(catItem).toHaveAttribute("aria-checked", "true");
    expect(keyItem).toHaveAttribute("aria-checked", "true");

    await user.keyboard("{ArrowDown}");
    expect(catItem).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(keyItem).toHaveFocus();
    await user.keyboard("{Enter}");

    // 取消「键值」后：图标右上角显示小圆点，搜索 KeyP 变为 0 项
    expect(keyItem).toHaveAttribute("aria-checked", "false");
    expect(trigger).toHaveAttribute("data-scope-narrowed", "true");
    expect(screen.getByTestId("search-scope-dot")).toBeInTheDocument();
    expect(screen.getByTestId("search-match-count")).toHaveTextContent("0 项");

    // 按 Esc 关闭弹出层并将焦点交回触发器
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("search-scope-popover")).toBeNull();
    expect(trigger).toHaveFocus();

    // 重新打开并点击「全部」恢复全部范围，小圆点消失且 KeyP 再次命中 1 项
    await user.click(trigger);
    const popover2 = await screen.findByTestId("search-scope-popover");
    await user.click(within(popover2).getByTestId("search-scope-reset-all"));
    expect(trigger).toHaveAttribute("data-scope-narrowed", "false");
    expect(screen.queryByTestId("search-scope-dot")).toBeNull();
    expect(screen.getByTestId("search-match-count")).toHaveTextContent("1 项");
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
    const actionInput = screen.getByLabelText("操作名");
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
    await user.type(screen.getByLabelText("操作名"), "全选测试");
    const callsBeforeDirSwitch = saveSpy.mock.calls.length;

    // Data directory setting now lives in SettingsView > Data section
    await user.click(screen.getByRole("button", { name: "设置" }));
    await user.click(await screen.findByRole("button", { name: "数据" }));
    await user.click(screen.getByRole("button", { name: "选择数据目录" }));
    await waitFor(() => {
      expect(saveSpy.mock.calls.length).toBeGreaterThan(callsBeforeDirSwitch);
      expect(screen.getByTestId("data-dir-path")).toHaveTextContent(
        "D:\\ObsidianVault\\Keymaps",
      );
    });
  });

  it("shows a readable nesting-depth error instead of RangeError when opening a deeply nested keymap file", async () => {
    const deepRaw = `{"version":1,"app":"DeepFile","layout":"ansi-87","__deep__":${"[".repeat(120)}1${"]".repeat(120)},"bindings":[]}`;
    const storage: Storage = {
      list: async () => ["DeepFile"],
      load: async () => parseKeymapJson(deepRaw),
      save: async () => {},
      rename: async () => {},
      remove: async () => {},
    };
    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("文件嵌套层级过深（超过 64 层），已拒绝加载");
    expect(alert.textContent).not.toMatch(/RangeError|Maximum call stack/i);
  });

  it("locks corrupted files read-only and never overwrites them", async () => {
    const { storage, saveSpy } = createMemoryStorage({
      BrokenApp: new KeymapValidationError("JSON 解析失败"),
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("只读保护模式");
    const expandBtn = screen.queryByTestId("toggle-inspector-btn");
    if (expandBtn) {
      fireEvent.click(expandBtn);
    }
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
    await user.type(screen.getByLabelText("操作名"), "修改");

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
    expect(await screen.findByText("界面外观与主题色卡")).toBeInTheDocument();

    // Switch to Dark mode + Catppuccin scheme
    const appearanceGroup = screen.getByRole("radiogroup", { name: "外观模式" });
    await user.click(within(appearanceGroup).getByRole("radio", { name: "深色" }));
    expect(document.documentElement.dataset.theme).toBe("dark");

    // 主题色卡收在折叠区，先展开
    await user.click(screen.getByRole("button", { name: /主题配色/ }));
    const catppuccinBtn = screen.getByRole("button", { name: "Catppuccin" });
    await user.click(catppuccinBtn);
    expect(catppuccinBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      document.documentElement.style.getPropertyValue("--qp-accent-default"),
    ).toBe(deriveThemeTokens("dark", "catppuccin")["--qp-accent-default"]);

    // 快捷键分组默认展开：直接切到快捷键分类即可录制
    await user.click(screen.getByRole("button", { name: "快捷键" }));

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

    const installerName = "MameKeyNote_9.9.0_x64-setup.exe";
    const installerDirectUrl =
      "https://github.com/demo/mamekeynote-releases/releases/download/v9.9.0/MameKeyNote_9.9.0_x64-setup.exe";
    const mockFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: "v9.9.0",
        html_url: "https://github.com/demo/mamekeynote-releases/releases/tag/v9.9.0",
        body: "新增按键录制与分类着色",
        assets: [
          {
            name: installerName,
            browser_download_url: installerDirectUrl,
            digest: `sha256:${"a".repeat(64)}`,
          },
        ],
      }),
    })) as unknown as typeof fetch;

    const directResult = await checkForAppUpdate(
      { releaseRepo: "demo/mamekeynote-releases", channel: "stable" },
      mockFetch,
    );
    expect(directResult.status).toBe("available");
    expect(directResult.latestVersion).toBe("9.9.0");
    // 下载源优先走 Release 资产直链，官网 downloads 作为备用。
    expect(directResult.downloadUrl).toBe(installerDirectUrl);
    expect(directResult.fallbackUrl).toBe(
      `https://mamekeynote.nywerya.xyz/downloads/${encodeURIComponent(installerName)}`,
    );
    expect(directResult.sha256).toBe("a".repeat(64));
    expect(directResult.installerFileName).toBe(installerName);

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
    await user.click(await screen.findByRole("button", { name: /高级.*更新源设置/ }));
    const repoInput = screen.getByLabelText("公开分发仓库（格式 owner/repo）");
    await user.clear(repoInput);
    await user.type(repoInput, "demo/mamekeynote-releases");
    await user.click(screen.getByRole("button", { name: "检查更新" }));

    const statusBox = await screen.findByRole("status");
    expect(statusBox).toHaveTextContent("发现新版本 v9.9.0");

    // Verify What's New modal opens and closes cleanly
    await user.click(screen.getByRole("button", { name: "更新内容" }));
    const releaseModal = await screen.findByTestId("release-notes-modal");
    expect(releaseModal).toHaveTextContent("在 GitHub 上查看");
    await user.click(within(releaseModal).getByRole("button", { name: "关闭" }));

    // Verify sponsor dialog opens and shows WeChat + Ko-fi
    await user.click(screen.getByRole("button", { name: "赞助项目" }));
    const sponsorDialog = await screen.findByRole("dialog", { name: "赞助项目" });
    expect(sponsorDialog).toHaveTextContent("微信赞赏");
    expect(sponsorDialog).toHaveTextContent("Ko-fi");
  });

  it("resolveInstallerFromRelease derives installer file name and falls back by version", () => {
    // 命中真实安装包资产：返回资产直链与文件名。
    const withAsset = resolveInstallerFromRelease(
      {
        tag_name: "v0.4.0",
        html_url: "https://github.com/demo/repo/releases/tag/v0.4.0",
        assets: [
          {
            name: "MameKeyNote_0.4.0_x64-setup.exe",
            browser_download_url: "https://github.com/demo/repo/releases/download/v0.4.0/MameKeyNote_0.4.0_x64-setup.exe",
            digest: `sha256:${"b".repeat(64)}`,
          },
        ],
      },
      "0.4.0",
    );
    expect(withAsset.installerFileName).toBe("MameKeyNote_0.4.0_x64-setup.exe");
    expect(withAsset.downloadUrl).toBe(
      "https://github.com/demo/repo/releases/download/v0.4.0/MameKeyNote_0.4.0_x64-setup.exe",
    );
    expect(withAsset.sha256).toBe("b".repeat(64));

    // 无安装包资产（0.3.0+ 合规发布形态，GitHub Release 仅含 Obsidian 三件套）：
    // 自动推导官网 downloads/ 安装包直链，GitHub Release 页面作备用，并支持从 body 提取 SHA256。
    const withoutAsset = resolveInstallerFromRelease(
      {
        tag_name: "0.4.1",
        html_url: "https://github.com/demo/repo/releases/tag/0.4.1",
        assets: [
          {
            name: "main.js",
            browser_download_url: "https://github.com/demo/repo/releases/download/0.4.1/main.js",
          },
        ],
      },
      "0.4.1",
    );
    expect(withoutAsset.installerFileName).toBe("MameKeyNote_0.4.1_x64-setup.exe");
    expect(withoutAsset.sha256).toBe("");
    expect(withoutAsset.downloadUrl).toBe(
      "https://mamekeynote.nywerya.xyz/downloads/MameKeyNote_0.4.1_x64-setup.exe",
    );
    expect(withoutAsset.fallbackUrl).toBe("https://github.com/demo/repo/releases/tag/0.4.1");

    // 无安装包资产但 Release body 包含 SHA256 时直接提取
    const withBodyHash = resolveInstallerFromRelease(
      {
        tag_name: "0.4.2",
        html_url: "https://github.com/demo/repo/releases/tag/0.4.2",
        body: `Windows 安装包 SHA256 = \`${"c".repeat(64)}\``,
      },
      "0.4.2",
    );
    expect(withBodyHash.sha256).toBe("c".repeat(64));
  });

  it("checkForAppUpdate resolves official installer URL and fetches .sha256 manifest when GitHub Release has Obsidian-only assets", async () => {
    const expectedHash = "d".repeat(64);
    const mockFetch = vi.fn(async (input: string) => {
      if (input.includes("api.github.com")) {
        return new Response(
          JSON.stringify({
            tag_name: "9.9.9",
            html_url: "https://github.com/Mamekokwai/MameKeyNote/releases/tag/9.9.9",
            body: "Release notes",
            assets: [
              {
                name: "main.js",
                browser_download_url: "https://github.com/Mamekokwai/MameKeyNote/releases/download/9.9.9/main.js",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (input.endsWith("/MameKeyNote_9.9.9_x64-setup.exe.sha256")) {
        return new Response(`${expectedHash}  MameKeyNote_9.9.9_x64-setup.exe\n`, {
          status: 200,
        });
      }
      return new Response("not found", { status: 404 });
    });

    const res = await checkForAppUpdate(
      { releaseRepo: "Mamekokwai/MameKeyNote", channel: "stable" },
      mockFetch,
    );
    expect(res.status).toBe("available");
    expect(res.latestVersion).toBe("9.9.9");
    expect(res.downloadUrl).toBe(
      "https://mamekeynote.nywerya.xyz/downloads/MameKeyNote_9.9.9_x64-setup.exe",
    );
    expect(res.sha256).toBe(expectedHash);
  });

  it("checkForAppUpdate prefers official latest.json manifest and avoids GitHub API 403 rate limits", async () => {
    const expectedHash = "e".repeat(64);
    const mockFetch = vi.fn(async (input: string) => {
      if (input === "https://mamekeynote.nywerya.xyz/downloads/latest.json") {
        return new Response(
          JSON.stringify({
            schemaVersion: 1,
            version: "9.8.7",
            publishedAt: "2026-12-29T04:18:27.000Z",
            installerFileName: "MameKeyNote_9.8.7_x64-setup.exe",
            downloadUrl:
              "https://mamekeynote.nywerya.xyz/downloads/MameKeyNote_9.8.7_x64-setup.exe",
            sha256: expectedHash,
            fallbackUrl:
              "https://github.com/Mamekokwai/MameKeyNote/releases/tag/9.8.7",
            releaseNotes: "## 更新内容\n- 新增官网直连更新检查",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (input.includes("api.github.com")) {
        return new Response("API rate limit exceeded", { status: 403 });
      }
      return new Response("not found", { status: 404 });
    });

    const res = await checkForAppUpdate(
      { releaseRepo: "Mamekokwai/MameKeyNote", channel: "stable" },
      mockFetch,
    );
    expect(res.status).toBe("available");
    expect(res.latestVersion).toBe("9.8.7");
    expect(res.downloadUrl).toBe(
      "https://mamekeynote.nywerya.xyz/downloads/MameKeyNote_9.8.7_x64-setup.exe",
    );
    expect(res.sha256).toBe(expectedHash);
    expect(res.releaseNotes).toContain("新增官网直连更新检查");
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith(
      "https://mamekeynote.nywerya.xyz/downloads/latest.json",
      expect.any(Object),
    );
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

  it("copies latest inline codeblock from the More menu", async () => {
    const user = userEvent.setup();
    const writeTextSpy = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextSpy },
      configurable: true,
    });

    const { storage } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
    });

    render(<AppShell storage={storage} autoSaveDelayMs={60_000} />);
    await screen.findByRole("region", { name: "本层快捷键总览" });

    // 编辑后不保存，复制内嵌应直接使用内存中的最新数据
    const keyF = document.querySelector('button[data-key-code="KeyF"]');
    await user.click(keyF!);
    await user.type(screen.getByLabelText("操作名"), "Pro");

    await user.click(
      screen.getByRole("button", { name: /更多选项|More options/ }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: "复制内嵌（全部层）" }),
    );
    await waitFor(() => {
      const lastCopied = String(writeTextSpy.mock.calls.at(-1)?.[0] ?? "");
      expect(lastCopied).toContain("```mamehotkey\n{");
      expect(lastCopied).toContain("整屏显示Pro");
    });
  });

  it("supports duplicating software from the software dropdown", async () => {
    const user = userEvent.setup();
    const { storage, saveSpy } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByRole("region", { name: "本层快捷键总览" });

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

  it("配列下拉在菜单底部提供导入 KLE，紧凑开关位于舞台工具条", async () => {
    const user = userEvent.setup();
    const { storage } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByRole("region", { name: "本层快捷键总览" });

    const layoutTrigger = screen.getByRole("combobox", {
      name: "切换键盘配列",
    });
    expect(layoutTrigger).toHaveTextContent("ANSI 87 键 (TKL)");
    await user.click(layoutTrigger);
    expect(screen.getByRole("button", { name: "导入自定义配列" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "导入自定义配列" }));

    expect(
      await screen.findByRole("dialog", { name: "导入 KLE 配列" }),
    ).toBeInTheDocument();
    expect(layoutTrigger).toHaveAttribute("aria-expanded", "false");

    const fullLayoutSwitch = screen.getByRole("switch", { name: "完整键盘" });
    expect(fullLayoutSwitch).toHaveAttribute("aria-checked", "false");
    await user.click(fullLayoutSwitch);
    expect(fullLayoutSwitch).toHaveAttribute("aria-checked", "true");
    const persistedRaw = window.localStorage?.getItem(
      "mamekeynote.device-settings.v1:desktop",
    );
    if (persistedRaw) {
      expect(JSON.parse(persistedRaw).compactMode).toBe(false);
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

  it("writes defaultLocale on new app creation and prompts once for untagged legacy files", async () => {
    const user = userEvent.setup();
    const legacyKeymap: Keymap = {
      version: 1,
      app: "LegacyApp",
      layout: "ansi-87",
      bindings: [
        {
          mods: [],
          code: "KeyF",
          action: "整屏显示",
          note: "显示全部对象",
          category: "视图",
        },
      ],
    };
    const { storage, saveSpy } = createMemoryStorage({
      LegacyApp: legacyKeymap,
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByRole("region", { name: "本层快捷键总览" });

    // 新建软件应写入当前界面语言 defaultLocale: "zh"
    await user.click(screen.getByRole("button", { name: "新建软件" }));
    await user.type(screen.getByLabelText("新软件名称"), "NewZhApp");
    await user.click(screen.getByRole("button", { name: "确认创建" }));
    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith(
        "NewZhApp",
        expect.objectContaining({ app: "NewZhApp", defaultLocale: "zh" }),
      );
    });

    // 切回无 defaultLocale 的旧文件首次编辑 -> 询问原有内容语言
    await user.click(screen.getByRole("combobox", { name: "选择软件" }));
    await user.click(screen.getByRole("option", { name: "LegacyApp" }));
    await screen.findByRole("region", { name: "本层快捷键总览" });

    const keyF = document.querySelector('button[data-key-code="KeyF"]');
    await user.click(keyF!);

    // 默认折叠「其他语言」，不显示英文双单词输入
    expect(
      screen.queryByTestId("binding-other-language-fields"),
    ).not.toBeInTheDocument();

    // 输入超长中文简化描述 -> 给出警告且弹出旧文件语种确认，确认后保留完整输入不截断
    const shortInput = screen.getByLabelText("简化描述");
    fireEvent.change(shortInput, { target: { value: "启动继续调试" } });
    const legacyDialog = await screen.findByRole("dialog", {
      name: "确认旧文件基础语种",
    });
    expect(legacyDialog).toHaveTextContent("请问原有快捷键名称和说明是中文还是英文");
    await user.click(within(legacyDialog).getByRole("button", { name: "中文" }));

    await waitFor(() => {
      const saved = saveSpy.mock.calls
        .filter(([name]) => name === "LegacyApp")
        .at(-1)?.[1];
      expect(saved?.defaultLocale).toBe("zh");
      const b = saved?.bindings.find((item) => item.code === "KeyF");
      expect(b?.action).toBe("整屏显示");
      expect(b?.i18n?.zh?.short).toBe("启动继续调试");
    });

    // 验证选择「跳过」时不写入 defaultLocale 且保留基础字段
    const untaggedSkip: Keymap = {
      version: 1,
      app: "SkipApp",
      layout: "ansi-87",
      bindings: [
        {
          mods: [],
          code: "KeyG",
          action: "移动物体",
          note: "平移",
          category: "变换",
        },
      ],
    };
    cleanup();
    Object.defineProperty(navigator, "language", {
      value: "en-US",
      configurable: true,
    });
    const skipRes = createMemoryStorage({ SkipApp: untaggedSkip });
    render(<AppShell storage={skipRes.storage} autoSaveDelayMs={20} />);
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "Select software" })).toHaveTextContent(
        "SkipApp",
      );
    });
    await user.click(document.querySelector('button[data-key-code="KeyG"]')!);
    const enShort = screen.getByLabelText("Short label");
    fireEvent.change(enShort, { target: { value: "Move Object Now" } });
    const skipDlg = await screen.findByRole("dialog", {
      name: "Confirm legacy file language",
    });
    await user.click(
      within(skipDlg).getByRole("button", { name: "Skip (keep original)" }),
    );
    await waitFor(() => {
      const saved = skipRes.saveSpy.mock.calls.at(-1)?.[1];
      expect(saved?.defaultLocale).toBeUndefined();
      const b = saved?.bindings.find((item) => item.code === "KeyG");
      expect(b?.action).toBe("移动物体");
      expect(b?.note).toBe("平移");
    });
  });

  it("warns softly on overlong short labels without truncating user input", async () => {
    const user = userEvent.setup();
    const { storage, saveSpy } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
    });
    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByRole("region", { name: "本层快捷键总览" });

    await user.click(document.querySelector('button[data-key-code="KeyF"]')!);
    const shortInput = screen.getByLabelText("简化描述");
    await user.type(shortInput, "启动继续调试");
    expect(shortInput).toHaveValue("启动继续调试");
    expect(screen.getByTestId("binding-short-warning")).toHaveTextContent(
      "已输入 6 字",
    );
    await waitFor(() => {
      const saved = saveSpy.mock.calls.at(-1)?.[1];
      expect(
        saved?.bindings.find((item) => item.code === "KeyF")?.i18n?.zh?.short,
      ).toBe("启动继续调试");
    });

    // 展开「其他语言」可见英文输入
    await user.click(screen.getByRole("button", { name: /其他语言/ }));
    expect(screen.getByTestId("binding-other-language-fields")).toBeInTheDocument();
  });

  it("supports editing and deleting custom KLE layouts from the layout dropdown", async () => {
    const user = userEvent.setup();
    const customLayout = {
      id: "mini-40",
      name: "自定义 KLE 配列",
      width: 3,
      height: 1,
      source: "kle" as const,
      keys: [
        { code: "Escape", label: "Esc", x: 0, y: 0, w: 1, h: 1 },
        { code: "KeyQ", label: "Q", x: 1, y: 0, w: 1, h: 1 },
        { code: "TT1", label: "TT1", x: 2, y: 0, w: 1, h: 1 },
      ],
    };
    const keymapWithCustom: Keymap = {
      ...SOLIDWORKS_KEYMAP,
      layout: "mini-40",
    };
    const { storage, saveSpy } = createMemoryStorage({
      SolidWorks: keymapWithCustom,
    });
    const saveLayoutSpy = vi.fn(async () => undefined);
    const deleteLayoutSpy = vi.fn(async () => undefined);

    render(
      <AppShell
        storage={storage}
        autoSaveDelayMs={20}
        loadCustomLayouts={async () => ({
          layouts: { "mini-40": customLayout },
          errors: {},
        })}
        saveCustomLayout={saveLayoutSpy}
        deleteCustomLayout={deleteLayoutSpy}
      />,
    );
    await screen.findByRole("region", { name: "本层快捷键总览" });

    const layoutTrigger = screen.getByRole("combobox", { name: "切换键盘配列" });
    await waitFor(() => {
      expect(layoutTrigger).toHaveTextContent("自定义 KLE 配列");
    });

    // 1) 编辑自定义配列：改名后保留原 ID
    await user.click(layoutTrigger);
    await user.click(screen.getByRole("button", { name: "编辑配列：自定义 KLE 配列" }));
    const editDialog = await screen.findByRole("dialog", { name: "编辑自定义配列" });
    const nameInput = within(editDialog).getByLabelText("配列名称");
    await user.clear(nameInput);
    await user.type(nameInput, "我的 40% 配列");
    await user.click(within(editDialog).getByRole("button", { name: "保存修改" }));

    await waitFor(() => {
      expect(saveLayoutSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "mini-40",
          name: "我的 40% 配列",
        }),
      );
      expect(layoutTrigger).toHaveTextContent("我的 40% 配列");
    });

    // 2) 删除正在使用的自定义配列：调用 deleteCustomLayout 并自动切回 ANSI 87
    await user.click(layoutTrigger);
    await user.click(screen.getByRole("button", { name: "删除配列：我的 40% 配列" }));
    const deleteDialog = await screen.findByRole("dialog", { name: "删除自定义配列" });
    await user.click(within(deleteDialog).getByRole("button", { name: "确认删除" }));

    await waitFor(() => {
      expect(deleteLayoutSpy).toHaveBeenCalledWith("mini-40");
      expect(layoutTrigger).toHaveTextContent("ANSI 87 键 (TKL)");
      expect(saveSpy.mock.calls.at(-1)?.[1]?.layout).toBe("ansi-87");
    });
  });

  it("shows existing categories as compact pills below the category input and selects on click", async () => {
    const user = userEvent.setup();
    const { storage, saveSpy } = createMemoryStorage({
      SolidWorks: {
        ...SOLIDWORKS_KEYMAP,
        bindings: [
          ...SOLIDWORKS_KEYMAP.bindings,
          { mods: [], code: "KeyG", action: "草图绘制", note: "", category: "草图" },
        ],
      },
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByRole("region", { name: "本层快捷键总览" });

    await user.click(document.querySelector('button[data-key-code="KeyF"]')!);
    const catInput = screen.getByLabelText("分类");
    await user.click(catInput);

    const popover = await screen.findByTestId("category-suggestions-popover");
    expect(within(popover).getByRole("option", { name: "视图" })).toBeInTheDocument();
    expect(within(popover).getByRole("option", { name: "草图" })).toBeInTheDocument();

    await user.click(within(popover).getByRole("option", { name: "草图" }));
    expect(catInput).toHaveValue("草图");
    expect(screen.queryByTestId("category-suggestions-popover")).not.toBeInTheDocument();

    await waitFor(() => {
      const saved = saveSpy.mock.calls.at(-1)?.[1];
      expect(
        saved?.bindings.find((item) => item.code === "KeyF")?.category,
      ).toBe("草图");
    });
  });

  it("mounts CategoryFilterBar in AppShell, filters across layers without search border emphasis, and persists collapsed state", async () => {
    const user = userEvent.setup();
    const { storage } = createMemoryStorage({
      SolidWorks: {
        ...SOLIDWORKS_KEYMAP,
        bindings: [
          ...SOLIDWORKS_KEYMAP.bindings,
          { mods: [], code: "KeyG", action: "草图绘制", note: "", category: "草图" },
          { mods: ["Ctrl"], code: "KeyH", action: "草图镜像", note: "", category: "草图" },
        ],
      },
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByRole("region", { name: "本层快捷键总览" });

    const bar = screen.getByTestId("category-filter-bar");
    expect(bar).toBeInTheDocument();

    const viewChip = within(bar).getByTestId("category-chip-视图");
    const sketchChip = within(bar).getByTestId("category-chip-草图");
    expect(viewChip).toHaveAttribute("aria-pressed", "false");
    expect(sketchChip).toHaveAttribute("aria-pressed", "false");
    expect(sketchChip.textContent).toContain("2");

    // 选中「草图」分类：未命中的 KeyF（视图）键帽应降淡，修饰键层数量更新且不加搜索强调边框，下方列表展示全层筛选结果
    await user.click(sketchChip);
    expect(sketchChip).toHaveAttribute("aria-pressed", "true");
    expect(
      document.querySelector('button[data-key-code="KeyF"]'),
    ).toHaveStyle({ opacity: "0.35" });
    expect(screen.getByTestId("category-layer-group-default")).toBeInTheDocument();
    expect(screen.getByTestId("category-layer-group-Ctrl")).toBeInTheDocument();
    expect(
      screen.getByTestId("category-layer-group-default").querySelector(".qp-overview-search-hit"),
    ).toBeNull();

    // 修饰键栏不应有搜索强调边框，且命中层计数跟随变为 1
    const modifierRow = screen.getByTestId("workbench-modifier-row");
    expect(modifierRow.querySelector(".qp-search-hit")).toBeNull();

    // 点击「全部」清除筛选后恢复正常本层列表
    await user.click(within(bar).getByTestId("category-chip-all"));
    expect(screen.queryByTestId("category-layer-group-default")).not.toBeInTheDocument();
    expect(
      screen.getByTestId("layer-category-group-视图"),
    ).toHaveStyle({ opacity: "1" });

    // 旧的纯展示分类图例已移除，展开态的分类筛选栏位于修饰键栏下方
    expect(screen.queryByLabelText("分类图例")).not.toBeInTheDocument();
    expect(within(modifierRow).queryByTestId("category-filter-bar")).not.toBeInTheDocument();

    // 折叠分类栏：收起后应自动停靠到修饰键栏右侧（配列下拉框左侧）
    const toggleBtn = within(bar).getByTestId("category-bar-toggle");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    await user.click(toggleBtn);
    const collapsedBar = within(modifierRow).getByTestId("category-filter-bar");
    expect(within(collapsedBar).getByTestId("category-bar-toggle")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(within(collapsedBar).queryByTestId("category-chip-all")).not.toBeInTheDocument();

    // 模拟修饰键行宽度不足：收起态分类栏优先落到下方，配列下拉框仍留在修饰键行内与之平行
    const modItems = modifierRow.querySelector("[data-modifier-items]") as HTMLElement;
    const layoutBtn = within(modifierRow).getByRole("combobox", { name: "切换键盘配列" });
    const layoutWrap = layoutBtn.closest("div.shrink-0") as HTMLElement;
    const collapsedToggle = within(collapsedBar).getByTestId("category-bar-toggle");
    Object.defineProperty(modifierRow, "clientWidth", { configurable: true, value: 600 });
    Object.defineProperty(layoutWrap, "offsetWidth", { configurable: true, value: 180 });
    Object.defineProperty(collapsedToggle, "offsetWidth", { configurable: true, value: 140 });
    for (const child of Array.from(modItems.children)) {
      Object.defineProperty(child, "offsetWidth", { configurable: true, value: 90 });
    }
    fireEvent(window, new Event("resize"));
    await waitFor(() => {
      expect(within(modifierRow).queryByTestId("category-filter-bar")).not.toBeInTheDocument();
    });
    expect(within(modifierRow).getByRole("combobox", { name: "切换键盘配列" })).toBeInTheDocument();
    const droppedToggle = screen.getByTestId("category-bar-toggle");
    expect(droppedToggle).toHaveAttribute("aria-expanded", "false");

    // 再次展开：回到修饰键栏下方独立一行
    await user.click(droppedToggle);
    expect(within(modifierRow).queryByTestId("category-filter-bar")).not.toBeInTheDocument();
    expect(screen.getByTestId("category-chip-all")).toBeInTheDocument();
  });

  it("clears selected key when clicking the same key again or clicking outside key/editor areas", async () => {
    const user = userEvent.setup();
    const { storage } = createMemoryStorage({ SolidWorks: SOLIDWORKS_KEYMAP });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByRole("region", { name: "本层快捷键总览" });

    const keyF = document.querySelector(
      'button[data-key-code="KeyF"]',
    ) as HTMLButtonElement;
    expect(keyF).toHaveAttribute("aria-pressed", "false");

    // 1) 点击选中 KeyF
    await user.click(keyF);
    expect(keyF).toHaveAttribute("aria-pressed", "true");

    // 2) 再次点击 KeyF 取消选中
    await user.click(keyF);
    expect(keyF).toHaveAttribute("aria-pressed", "false");

    // 3) 重新选中 KeyF，点击右侧编辑区输入框应保持选中
    await user.click(keyF);
    expect(keyF).toHaveAttribute("aria-pressed", "true");
    const actionInput = screen.getByLabelText("操作名");
    await user.click(actionInput);
    expect(keyF).toHaveAttribute("aria-pressed", "true");

    // 4) 点击非按键、非编辑区域（键盘舞台空白处）应取消选中
    const stage = document.querySelector(".qp-keyboard-stage") as HTMLElement;
    expect(stage).not.toBeNull();
    fireEvent.mouseDown(stage, { button: 0 });
    expect(keyF).toHaveAttribute("aria-pressed", "false");
  });

  it("allocates distinct collision-free category slots across keyboard, overview, and filter bar", async () => {
    const { storage } = createMemoryStorage({
      SolidCraft: {
        version: 1,
        app: "SolidCraft",
        layout: "ansi-87",
        bindings: [
          { mods: [], code: "KeyQ", action: "圆心直径", note: "", category: "草图" },
          { mods: [], code: "KeyS", action: "测量", note: "", category: "通用" },
        ],
      },
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByRole("region", { name: "本层快捷键总览" });

    const keyQ = document.querySelector('button[data-key-code="KeyQ"]') as HTMLElement;
    const keyS = document.querySelector('button[data-key-code="KeyS"]') as HTMLElement;
    expect(keyQ.style.backgroundColor).toMatch(/^var\(--qp-cat-\d+-bg\)$/);
    expect(keyS.style.backgroundColor).toMatch(/^var\(--qp-cat-\d+-bg\)$/);
    expect(keyQ.style.backgroundColor).not.toBe(keyS.style.backgroundColor);

    const sketchGroupDot = screen
      .getByTestId("layer-category-group-草图")
      .querySelector("span[aria-hidden='true']") as HTMLElement;
    const generalGroupDot = screen
      .getByTestId("layer-category-group-通用")
      .querySelector("span[aria-hidden='true']") as HTMLElement;
    expect(sketchGroupDot.style.backgroundColor).toBe(keyQ.style.color);
    expect(generalGroupDot.style.backgroundColor).toBe(keyS.style.color);
    expect(sketchGroupDot.style.backgroundColor).not.toBe(
      generalGroupDot.style.backgroundColor,
    );
  });

  it("keeps sidebar expanded after pending auto-expand when widening past both 1080px and 1180px thresholds", async () => {
    const user = userEvent.setup();
    const origWidth = window.innerWidth;
    try {
      // 先在宽窗下把侧栏收起（模拟用户曾设置 navExpanded=false）
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 1280,
      });

      const { storage } = createMemoryStorage({ SolidWorks: SOLIDWORKS_KEYMAP });
      render(<AppShell storage={storage} autoSaveDelayMs={20} />);
      await screen.findByRole("region", { name: "本层快捷键总览" });

      const nav = screen.getByRole("navigation", { name: "主导航" });
      if (nav.getAttribute("data-expanded") === "true") {
        await user.click(screen.getByRole("button", { name: "收起侧边导航栏" }));
      }
      expect(nav).toHaveAttribute("data-expanded", "false");

      // 缩窄窗口到 <= 1080
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 1000,
      });
      fireEvent(window, new Event("resize"));

      // 在 <=1080 时点击展开按钮 -> 提示空间不足并挂起自动展开
      await user.click(
        await screen.findByRole("button", { name: "空间不足，请尝试拉大窗口" }),
      );
      expect(nav).toHaveAttribute("data-expanded", "false");

      // 第一段拉大至 1120px（1081..1179 区间）-> 应自动展开
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 1120,
      });
      fireEvent(window, new Event("resize"));
      await waitFor(() => {
        expect(nav).toHaveAttribute("data-expanded", "true");
      });

      // 继续拉大超过 1180px 阈值（1280px）-> 必须保持展开，绝不再缩回
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 1280,
      });
      fireEvent(window, new Event("resize"));
      await waitFor(() => {
        expect(nav).toHaveAttribute("data-expanded", "true");
      });
    } finally {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: origWidth,
      });
    }
  });

  it("auto-collapses empty inspector sidebar on narrow viewports (<=1080px), expands on keycap click, and stays open on wide viewports", async () => {
    const user = userEvent.setup();
    const origWidth = window.innerWidth;
    try {
      // 1) 窄窗 900px 下无选中键时，右侧空编辑栏默认自动折叠
      Object.defineProperty(window, "innerWidth", { value: 900, configurable: true, writable: true });
      const { storage } = createMemoryStorage({ SolidWorks: SOLIDWORKS_KEYMAP });
      const { unmount } = render(<AppShell storage={storage} autoSaveDelayMs={20} />);
      await waitFor(() => {
        expect(screen.getByRole("combobox", { name: "选择软件" })).toHaveTextContent("SolidWorks");
      });
      expect(screen.queryByTestId("save-status")).toBeNull();
      expect(screen.getByTestId("toggle-inspector-btn")).toBeInTheDocument();

      // 2) 点击键帽后，右侧编辑栏自动展开并显示该键编辑表单
      const keyF = document.querySelector('button[data-key-code="KeyF"]') as HTMLButtonElement;
      expect(keyF).not.toBeNull();
      await user.click(keyF);
      expect(await screen.findByLabelText("操作名")).toHaveValue("整屏显示");

      // 3) 窄窗下再次点击同一键帽取消选中，空编辑栏自动收起
      await user.click(keyF);
      await waitFor(() => {
        expect(screen.queryByTestId("save-status")).toBeNull();
      });

      unmount();

      // 4) 宽窗 1280px 下默认展开右侧编辑栏
      Object.defineProperty(window, "innerWidth", { value: 1280, configurable: true, writable: true });
      const { storage: wideStorage } = createMemoryStorage({ SolidWorks: SOLIDWORKS_KEYMAP });
      render(<AppShell storage={wideStorage} autoSaveDelayMs={20} />);
      await waitFor(() => {
        expect(screen.getByRole("combobox", { name: "选择软件" })).toHaveTextContent("SolidWorks");
      });
      expect(screen.getByTestId("save-status")).toBeInTheDocument();
    } finally {
      Object.defineProperty(window, "innerWidth", { value: origWidth, configurable: true, writable: true });
    }
  });

  it("guides first-time empty workbench state with primary Import from Store CTA and secondary Create New App CTA", async () => {
    const user = userEvent.setup();
    const { storage } = createMemoryStorage({});
    render(<AppShell storage={storage} autoSaveDelayMs={20} />);

    const emptyState = await screen.findByTestId("workbench-empty-state");
    const storeBtn = within(emptyState).getByRole("button", { name: "从商店导入现成键位" });
    const createBtn = within(emptyState).getByRole("button", { name: "自己新建软件" });
    expect(storeBtn.className).toContain("qp-btn-primary");
    expect(createBtn.className).toContain("qp-btn-secondary");

    // 点击「自己新建软件」应展开新建软件表单
    await user.click(createBtn);
    expect(screen.getByPlaceholderText(/软件名|App name/i)).toBeInTheDocument();

    // 点击「从商店导入现成键位」应切换到商店页
    await user.click(storeBtn);
    expect(await screen.findByTestId("store-view")).toBeInTheDocument();
  });

  it("exports and imports JSON archive from TopBar More secondary menu without adding top-level controls", async () => {
    const user = userEvent.setup();
    const exportSpy = vi.fn(async (fileName: string, _km: Keymap) => `/tmp/${fileName}.json`);
    const { storage, saveSpy } = createMemoryStorage({
      SolidWorks: SOLIDWORKS_KEYMAP,
    });

    render(
      <AppShell
        storage={storage}
        exportKeymapToFile={exportSpy}
        autoSaveDelayMs={20}
      />,
    );
    await screen.findByRole("region", { name: "本层快捷键总览" });

    // 不新增一级按钮：打开顶栏右键「更多」二级菜单应包含导出与导入 JSON 档案
    await user.click(
      screen.getByRole("button", { name: /更多选项|More options/ }),
    );
    const exportItem = screen.getByRole("menuitem", { name: "导出 JSON 文件…" });
    expect(screen.getByRole("menuitem", { name: "导入 JSON 文件…" })).toBeInTheDocument();

    // 1) 点击导出 JSON 档案 -> 调用 exportKeymapToFile
    await user.click(exportItem);
    await waitFor(() => {
      expect(exportSpy).toHaveBeenCalledWith("SolidWorks", expect.objectContaining({ app: "SolidWorks" }));
    });

    // 2) 通过隐藏文件输入导入合法 JSON 档案 -> 自动落盘并切换到新导入软件
    const fileInput = screen.getByTestId("import-keymap-json-input") as HTMLInputElement;
    const importedJson = JSON.stringify({
      version: 1,
      app: "BlenderImport",
      layout: "ansi-87",
      bindings: [{ mods: [], code: "KeyG", action: "移动物体", note: "", category: "变换" }],
    });
    const file = new File([importedJson], "BlenderImport.json", { type: "application/json" });
    Object.defineProperty(file, "text", { value: async () => importedJson });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith("BlenderImport", expect.objectContaining({ app: "BlenderImport" }));
    });
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "选择软件" })).toHaveTextContent("BlenderImport");
    });
  });

  it("lists all cross-layer search hits directly in the bottom overview panel and jumps to the target layer on click", async () => {
    const user = userEvent.setup();
    const { storage } = createMemoryStorage({ VSCode: VSCODE_KEYMAP });
    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "选择软件" })).toHaveTextContent("VSCode");
    });

    // 当前停留在默认层，搜索位于 Ctrl+Shift 层的「命令面板」
    const searchInput = screen.getByLabelText("搜索快捷键");
    await user.type(searchInput, "命令面板");

    // 无需手动切层，底部列表直接列出跨层命中项「命令面板」并标注所在层 Ctrl + Shift
    const overview = screen.getByRole("region", { name: /本层快捷键总览|搜索结果/ });
    const hitBtn = within(overview).getByRole("button", { name: /命令面板/ });
    expect(hitBtn).toBeInTheDocument();
    expect(within(overview).getByText("Ctrl + Shift")).toBeInTheDocument();

    // 点击跨层命中项 -> 自动切到 Ctrl + Shift 层并选中 KeyP
    await user.click(hitBtn);
    expect(screen.getByTestId("active-layer-label")).toHaveTextContent("Ctrl + Shift");
    expect(screen.getByLabelText("操作名")).toHaveValue("命令面板");
  });
});
