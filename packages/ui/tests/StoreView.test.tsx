// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  computeContentHashFromUtf8,
  createMemoryStoreCache,
  createStoreClient,
  type KeyboardLayout,
  type Keymap,
  type Storage,
  type StoreIndex,
  type StoreSource,
} from "@mamekeynote/core";
import { AppShell, StoreView } from "../src/index.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PREMIERE_RAW = fs.readFileSync(
  path.resolve(HERE, "../../core/tests/fixtures/premiere-pro-2022.store.json"),
  "utf8",
);

const TEST_SOURCES: readonly StoreSource[] = [
  {
    id: "mirror-primary",
    label: "国内镜像",
    labelEn: "Domestic Mirror",
    baseUrl: "https://localhost/store-mirror",
  },
  {
    id: "cdn-backup",
    label: "备用 CDN",
    labelEn: "Backup CDN",
    baseUrl: "https://localhost/store-cdn",
  },
];

function makePremiereIndexJson(generatedAt = "2026-12-21T00:00:00Z"): string {
  const index: StoreIndex = {
    schemaVersion: "1.0",
    generatedAt,
    keymaps: [
      {
        id: "premiere-pro-2022",
        app: "Premiere Pro 2022",
        appId: "premiere-pro",
        appVersion: "2022",
        name: "Premiere Pro 2022 默认键位",
        nameEn: "Premiere Pro 2022 Default",
        category: "video",
        aliases: ["PR", "Pr2022", "Premiere"],
        tags: ["视频剪辑", "时间轴"],
        platforms: ["win", "mac"],
        basePlatform: "win",
        presetType: "official_default",
        sourceType: "official_docs",
        maintainerType: "maintainer",
        sourceNote: "依据 Premiere Pro 2022 默认键位核对",
        author: "Mamekokwai",
        layout: "ansi-87",
        entryCount: 77,
        layerCount: 8,
        categories: ["工具", "播放", "编辑", "文件"],
        revision: 1,
        updatedAt: "2026-12-21T00:00:00Z",
        contentHash: computeContentHashFromUtf8(PREMIERE_RAW),
        path: "keymaps/video/premiere-pro-2022.json",
        license: "CC-BY-4.0",
      },
    ],
  };
  return `${JSON.stringify(index, null, 2)}\n`;
}

function makeResponse(body: string, status = 200): Response {
  const bytes = new TextEncoder().encode(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    arrayBuffer: async () =>
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    text: async () => body,
  } as unknown as Response;
}

function createMemoryStorage(initial: Record<string, Keymap>): Storage & {
  saved: Map<string, Keymap>;
} {
  const saved = new Map<string, Keymap>(Object.entries(initial));
  return {
    saved,
    async list() {
      return Array.from(saved.keys()).sort((a, b) =>
        a.localeCompare(b, "zh-Hans-CN"),
      );
    },
    async load(name: string) {
      const found = saved.get(name);
      if (!found) throw new Error(`Missing app: ${name}`);
      return found;
    },
    async save(name: string, data: Keymap) {
      saved.set(name, data);
    },
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("StoreView & StoreImportModal", () => {
  it("loads verified catalog, previews with StackedKeymapView, and supports Win/Mac whitelist switching", async () => {
    const user = userEvent.setup();
    const indexRaw = makePremiereIndexJson();
    const client = createStoreClient({
      sources: TEST_SOURCES,
      cache: createMemoryStoreCache(),
      fetcher: async (url) => {
        if (url.endsWith("/index.json")) return makeResponse(indexRaw);
        if (url.endsWith("premiere-pro-2022.json"))
          return makeResponse(PREMIERE_RAW);
        return makeResponse("not found", 404);
      },
    });

    render(
      <StoreView
        storeClient={client}
        existingApps={[]}
        loadExistingApp={async () => {
          throw new Error("unused");
        }}
        onImportKeymap={async () => null}
      />,
    );

    // 等待索引与预览加载完成
    expect(
      await screen.findByRole("heading", { name: "Premiere Pro 2022 默认键位" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("store-source-badge")).toHaveTextContent("国内镜像");
    expect(screen.queryByTestId("store-stale-banner")).not.toBeInTheDocument();

    // 默认仅绘制单层（默认层），可通过修饰层页签或「展开全部层」查看 Ctrl 层
    const expandAllSwitch = screen.getByRole("switch", { name: "展开全部层" });
    expect(expandAllSwitch).toHaveAttribute("aria-checked", "false");
    await user.click(expandAllSwitch);
    expect(expandAllSwitch).toHaveAttribute("aria-checked", "true");

    // 展开全部层后 Windows 视图下存在 Ctrl 层
    expect(
      screen.getByRole("region", { name: "Ctrl键盘" }),
    ).toBeInTheDocument();

    // 切换到 macOS 视图 -> 白名单内条目映射至 Meta，非白名单 Ctrl+Shift 保留
    await user.click(screen.getByRole("radio", { name: "macOS" }));
    expect(
      screen.getByRole("region", { name: "Meta键盘" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Ctrl + Shift键盘" }),
    ).toBeInTheDocument();
  });

  it("displays an explicit stale-cache banner when all remote sources fail and falls back to cached data", async () => {
    const user = userEvent.setup();
    const indexRaw = makePremiereIndexJson();
    let online = true;
    let nowMs = 1_700_000_000_000;

    const client = createStoreClient({
      sources: TEST_SOURCES,
      cache: createMemoryStoreCache(),
      indexTtlMs: 60_000,
      now: () => nowMs,
      fetcher: async (url) => {
        if (!online) throw new Error("offline");
        if (url.endsWith("/index.json")) return makeResponse(indexRaw);
        if (url.endsWith("premiere-pro-2022.json"))
          return makeResponse(PREMIERE_RAW);
        return makeResponse("not found", 404);
      },
    });

    // 先预热有效缓存
    const firstIdx = await client.fetchIndex();
    await client.fetchKeymap(firstIdx.index.keymaps[0]!);

    // 过期后全部断网
    nowMs += 120_000;
    online = false;

    render(
      <StoreView
        storeClient={client}
        existingApps={[]}
        loadExistingApp={async () => {
          throw new Error("unused");
        }}
        onImportKeymap={async () => null}
      />,
    );

    const banner = await screen.findByTestId("store-stale-banner");
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveTextContent("本地旧缓存");
    expect(screen.getByTestId("store-source-badge")).toHaveTextContent("离线旧缓存");
    expect(
      await screen.findByRole("heading", { name: "Premiere Pro 2022 默认键位" }),
    ).toBeInTheDocument();

    // 联网恢复后点击重试联网，横幅消失
    online = true;
    await user.click(within(banner).getByRole("button", { name: "重试联网" }));
    await waitFor(() => {
      expect(screen.queryByTestId("store-stale-banner")).not.toBeInTheDocument();
    });
  });

  it("shows conflict list before import, preserves local bindings by default, and supports explicit overwrite", async () => {
    const user = userEvent.setup();
    const indexRaw = makePremiereIndexJson();
    const client = createStoreClient({
      sources: TEST_SOURCES,
      cache: createMemoryStoreCache(),
      fetcher: async (url) => {
        if (url.endsWith("/index.json")) return makeResponse(indexRaw);
        if (url.endsWith("premiere-pro-2022.json"))
          return makeResponse(PREMIERE_RAW);
        return makeResponse("not found", 404);
      },
    });

    const localPremiere: Keymap = {
      version: 1,
      app: "Premiere Pro 2022",
      layout: "ansi-87",
      bindings: [
        {
          mods: [],
          code: "KeyV",
          action: "我的自定义选择",
          note: "自定义",
          category: "工具",
        },
      ],
    };

    const importedPayloads: Keymap[] = [];
    render(
      <StoreView
        storeClient={client}
        existingApps={["Premiere Pro 2022"]}
        loadExistingApp={async () => localPremiere}
        onImportKeymap={async (payload) => {
          importedPayloads.push(payload.keymap);
          return null;
        }}
      />,
    );

    await screen.findByRole("heading", { name: "Premiere Pro 2022 默认键位" });
    await user.click(screen.getByRole("button", { name: "导入到本地" }));

    // 自动选中智能合并并展示冲突清单
    const dialog = await screen.findByRole("dialog");
    const conflictList = await within(dialog).findByTestId(
      "store-import-conflict-list",
    );
    expect(conflictList).toHaveTextContent("我的自定义选择");
    expect(conflictList).toHaveTextContent("选择工具");
    expect(conflictList).toHaveTextContent("保留本地");

    // 确认默认开关关闭且不覆盖本地绑定
    const overwriteSwitch = within(dialog).getByRole("switch", {
      name: "覆盖冲突的本地绑定",
    });
    expect(overwriteSwitch).toHaveAttribute("aria-checked", "false");

    await user.click(
      within(dialog).getByRole("button", { name: "确认合并（保留本地冲突项）" }),
    );

    await waitFor(() => expect(importedPayloads).toHaveLength(1));
    const savedDefault = importedPayloads[0]!;
    expect(
      savedDefault.bindings.find((b) => b.mods.length === 0 && b.code === "KeyV")
        ?.action,
    ).toBe("我的自定义选择");
    expect(savedDefault.bindings.length).toBe(77);
    expect("meta" in savedDefault).toBe(false);

    // 再次打开并显式开启覆盖冲突
    await user.click(screen.getByRole("button", { name: "导入到本地" }));
    const dialog2 = await screen.findByRole("dialog");
    const overwriteSwitch2 = await within(dialog2).findByRole("switch", {
      name: "覆盖冲突的本地绑定",
    });
    await user.click(overwriteSwitch2);
    expect(overwriteSwitch2).toHaveAttribute("aria-checked", "true");
    await user.click(
      within(dialog2).getByRole("button", { name: "确认合并并覆盖冲突" }),
    );

    await waitFor(() => expect(importedPayloads).toHaveLength(2));
    expect(
      importedPayloads[1]!.bindings.find(
        (b) => b.mods.length === 0 && b.code === "KeyV",
      )?.action,
    ).toBe("选择工具");
  });

  it("integrates Store tab in AppShell and imports cleanly into Workbench", async () => {
    const user = userEvent.setup();
    const indexRaw = makePremiereIndexJson();
    const client = createStoreClient({
      sources: TEST_SOURCES,
      cache: createMemoryStoreCache(),
      fetcher: async (url) => {
        if (url.endsWith("/index.json")) return makeResponse(indexRaw);
        if (url.endsWith("premiere-pro-2022.json"))
          return makeResponse(PREMIERE_RAW);
        return makeResponse("not found", 404);
      },
    });
    const storage = createMemoryStorage({});

    render(<AppShell storage={storage} storeClient={client} />);

    // 点击左侧导航「商店 / Store」
    await user.click(screen.getByRole("button", { name: /^(商店|Store)$/ }));
    await screen.findByRole("heading", { name: /Premiere Pro 2022/ });

    // 导入新档案
    await user.click(
      screen.getByRole("button", { name: /^(导入到本地|Import Locally)$/ }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", {
        name: /^(确认导入新档案|Confirm Import)$/,
      }),
    );

    // 导入后自动切回工作台并落盘纯净 JSON
    await waitFor(() => {
      expect(storage.saved.has("Premiere Pro 2022")).toBe(true);
    });
    const saved = storage.saved.get("Premiere Pro 2022")!;
    expect(saved.bindings).toHaveLength(77);
    expect("meta" in saved).toBe(false);
    expect(
      await screen.findByText(/Premiere Pro 2022.*(77|快捷键|shortcuts)/),
    ).toBeInTheDocument();
  });

  it("allows previewing and importing store keymaps with imported custom layouts", async () => {
    const user = userEvent.setup();
    const indexRaw = makePremiereIndexJson();
    const client = createStoreClient({
      sources: TEST_SOURCES,
      cache: createMemoryStoreCache(),
      fetcher: async (url) => {
        if (url.endsWith("/index.json")) return makeResponse(indexRaw);
        if (url.endsWith("premiere-pro-2022.json"))
          return makeResponse(PREMIERE_RAW);
        return makeResponse("not found", 404);
      },
    });
    const customWave75: KeyboardLayout = {
      id: "wave-75-rgb",
      name: "WAVE 75 RGB",
      width: 4,
      height: 1,
      source: "kle",
      keys: [
        { id: "0,0", code: "KeyV", label: "V", x: 0, y: 0, w: 1, h: 1 },
        { id: "0,1", code: "KeyC", label: "C", x: 1, y: 0, w: 1, h: 1 },
        { id: "0,2", code: "Space", label: "Space", x: 2, y: 0, w: 2, h: 1 },
      ],
    };
    const storage = createMemoryStorage({});

    render(
      <AppShell
        storage={storage}
        storeClient={client}
        loadCustomLayouts={async () => ({
          layouts: { "wave-75-rgb": customWave75 },
          errors: {},
        })}
      />,
    );

    await user.click(screen.getByRole("button", { name: /^(商店|Store)$/ }));
    await screen.findByRole("heading", { name: /Premiere Pro 2022/ });

    // 商店顶部应出现配列选择器，可切换到已导入的 WAVE 75 RGB
    const layoutSelect = await screen.findByRole("combobox", {
      name: /切换商店预览配列|Switch store preview layout/,
    });
    await user.click(layoutSelect);
    await user.click(screen.getByRole("option", { name: "WAVE 75 RGB" }));

    // 导入新软件时应沿用选中的自定义配列 ID
    await user.click(
      screen.getByRole("button", { name: /^(导入到本地|Import Locally)$/ }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", {
        name: /^(确认导入新档案|Confirm Import)$/,
      }),
    );

    await waitFor(() => {
      expect(storage.saved.has("Premiere Pro 2022")).toBe(true);
    });
    expect(storage.saved.get("Premiere Pro 2022")?.layout).toBe("wave-75-rgb");
  });

  it("expands and collapses preview details and adapts between wide two-column and narrow list-to-detail layout by container width", async () => {
    const user = userEvent.setup();
    const indexRaw = makePremiereIndexJson();
    const client = createStoreClient({
      sources: TEST_SOURCES,
      cache: createMemoryStoreCache(),
      fetcher: async (url) => {
        if (url.endsWith("/index.json")) return makeResponse(indexRaw);
        if (url.endsWith("premiere-pro-2022.json"))
          return makeResponse(PREMIERE_RAW);
        return makeResponse("not found", 404);
      },
    });

    const origRO = window.ResizeObserver;
    const roCallbacks: Array<
      (entries: Array<{ contentRect: { width: number } }>) => void
    > = [];
    class MockResizeObserver {
      constructor(
        cb: (entries: Array<{ contentRect: { width: number } }>) => void,
      ) {
        roCallbacks.push(cb);
      }
      observe() {}
      disconnect() {}
      unobserve() {}
    }
    window.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

    try {
      render(
        <StoreView
          storeClient={client}
          existingApps={[]}
          loadExistingApp={async () => {
            throw new Error("not used");
          }}
          onImportKeymap={async () => null}
        />,
      );

      // 1) 宽容器（默认 >= 880px）：两栏布局，页头极简（「贡献键位 PR」统一收进「更多」），「详情」可展开/收起
      await screen.findByRole("heading", { name: /Premiere Pro 2022/ });
      await user.click(screen.getByRole("button", { name: "更多" }));
      expect(screen.getByRole("menuitem", { name: /贡献键位 PR/ })).toBeInTheDocument();
      await user.keyboard("{Escape}");
      const detailBtn = screen.getByRole("button", { name: "详情" });
      expect(detailBtn).toHaveAttribute("aria-expanded", "false");
      await user.click(detailBtn);
      expect(screen.getByRole("button", { name: "收起" })).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByText("更新时间")).toBeInTheDocument();

      // 2) 缩窄容器至 720px（< 880px）：切换为单栏「列表页 → 详情页」，分类变为下拉，「贡献键位 PR」收入「更多」菜单
      const { act } = await import("@testing-library/react");
      act(() => {
        for (const cb of roCallbacks) {
          cb([{ contentRect: { width: 720 } }]);
        }
      });
      await waitFor(() => {
        expect(screen.getByRole("button", { name: "更多" })).toBeInTheDocument();
      });
      expect(screen.queryByRole("heading", { name: /Premiere Pro 2022/ })).toBeNull();
      expect(screen.getByRole("combobox", { name: "软件分类筛选" })).toBeInTheDocument();

      // 点击列表卡片进入详情页，出现「返回列表」按钮
      await user.click(screen.getByRole("button", { name: /Premiere Pro 2022/ }));
      expect(await screen.findByRole("button", { name: "返回列表" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: /Premiere Pro 2022/ })).toBeInTheDocument();

      // 点击「返回列表」回到列表页
      await user.click(screen.getByRole("button", { name: "返回列表" }));
      await waitFor(() => {
        expect(screen.queryByRole("button", { name: "返回列表" })).toBeNull();
      });
    } finally {
      window.ResizeObserver = origRO;
    }
  });

  it("supports view switching (split/cards/list), single-select category dropdown with clear chip, empty state reset, and imported badge", async () => {
    const user = userEvent.setup();
    const indexRaw = makePremiereIndexJson();
    const client = createStoreClient({
      sources: TEST_SOURCES,
      cache: createMemoryStoreCache(),
      fetcher: async (url) => {
        if (url.endsWith("/index.json")) return makeResponse(indexRaw);
        if (url.endsWith("premiere-pro-2022.json"))
          return makeResponse(PREMIERE_RAW);
        return makeResponse("not found", 404);
      },
    });

    render(
      <StoreView
        storeClient={client}
        existingApps={["Premiere Pro 2022"]}
        loadExistingApp={async () => {
          throw new Error("unused");
        }}
        onImportKeymap={async () => null}
      />,
    );

    await screen.findByRole("heading", { name: /Premiere Pro 2022/ });
    expect(screen.getByTestId("store-count-badge")).toHaveTextContent("1 / 1 款");
    expect(screen.getByText("已导入")).toBeInTheDocument();

    // 分栏视图单选分类下拉：选中视频剪辑后变为带 × 清除按钮的胶囊
    await user.click(screen.getByRole("combobox", { name: "软件分类筛选" }));
    await user.click(screen.getByRole("option", { name: /视频剪辑/ }));
    const clearCatBtn = screen.getByRole("button", { name: "清除分类筛选" });
    expect(clearCatBtn).toBeInTheDocument();
    await user.click(clearCatBtn);
    expect(screen.queryByRole("button", { name: "清除分类筛选" })).toBeNull();

    // 切换到卡片视图，验证「常用软件」分组与代表性快捷键
    await user.click(screen.getByRole("button", { name: "卡片视图" }));
    expect(screen.getByRole("heading", { name: "常用软件" })).toBeInTheDocument();
    expect(
      screen.getAllByTestId("store-card-premiere-pro-2022").length,
    ).toBeGreaterThanOrEqual(1);

    // 切换到列表视图
    await user.click(screen.getByRole("button", { name: "列表视图" }));
    expect(screen.getByTestId("store-list-row-premiere-pro-2022")).toBeInTheDocument();

    // 搜索无结果时展示空状态与「清除筛选」按钮
    const searchInput = screen.getByRole("textbox", {
      name: "搜索软件、别名、分类或标签",
    });
    await user.type(searchInput, "not-exist-app-xyz");
    expect(screen.getByTestId("store-count-badge")).toHaveTextContent("0 / 1 款");
    expect(screen.getByTestId("store-empty-state")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "清除筛选" }));
    expect(screen.getByTestId("store-count-badge")).toHaveTextContent("1 / 1 款");
  });
});
