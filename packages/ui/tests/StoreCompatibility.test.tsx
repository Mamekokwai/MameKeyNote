// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  mergeStoreKeymap,
  parseKeymapJson,
  parseStoreKeymapJson,
  type Keymap,
} from "@mamekeynote/core";
import { StackedKeymapView } from "../src/index.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PREMIERE_RAW = fs.readFileSync(
  path.resolve(HERE, "../../core/tests/fixtures/premiere-pro-2022.store.json"),
  "utf8",
);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Stage 0 E2E: Premiere Pro 2022 store JSON -> parse -> StackedKeymapView -> Practice -> Smart Merge", () => {
  it("flows seamlessly from raw store JSON through preview, interactive practice, and local import", async () => {
    const user = userEvent.setup();
    vi.spyOn(Math, "random").mockReturnValue(0.99);

    // 1. 现有 parseKeymapJson 与商店 parseStoreKeymapJson 均可零修改消费
    const parsedDirect = parseKeymapJson(PREMIERE_RAW);
    const storeDoc = parseStoreKeymapJson(PREMIERE_RAW);
    expect(parsedDirect.bindings).toHaveLength(storeDoc.keymap.bindings.length);

    // 2. 喂入 StackedKeymapView 正常渲染多修饰层与快捷键
    render(<StackedKeymapView keymap={storeDoc.keymap} mode="inline" />);
    expect(screen.getByText("Premiere Pro 2022")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "默认层键盘" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Ctrl键盘" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Ctrl + Shift键盘" })).toBeInTheDocument();

    // 3. 在线搜索 "剃刀" 精准过滤到默认层 KeyC
    const searchInput = screen.getByLabelText("搜索嵌入键盘快捷键");
    await user.type(searchInput, "剃刀");
    const defaultSection = screen.getByRole("region", { name: "默认层键盘" });
    expect(
      defaultSection.querySelector('button[data-key-code="KeyC"]'),
    ).toHaveAttribute("data-search-match", expect.stringMatching(/^(true|current)$/));
    await user.clear(searchInput);

    // 4. 直接启动肌肉记忆练习引擎并敲击物理键作答
    await user.click(screen.getByRole("button", { name: "练习" }));
    const bar = screen.getByTestId("practice-session-bar");
    expect(bar).toBeInTheDocument();
    const promptAction = screen.getByTestId("practice-prompt-action").textContent;
    expect(promptAction).toBe("选择工具");
    fireEvent.keyDown(window, { code: "KeyV" });
    expect(screen.getByTestId("practice-streak")).toHaveTextContent("连击 1");

    // 5. 模拟导入本地已有配置（智能合并保留自定义，补充缺失键）
    const existingLocal: Keymap = {
      version: 1,
      app: "Premiere Pro 2022",
      layout: "ansi-87",
      bindings: [
        {
          mods: [],
          code: "KeyV",
          action: "我的指针",
          note: "",
          category: "工具",
        },
      ],
    };
    const merged = mergeStoreKeymap(existingLocal, storeDoc.keymap);
    expect(merged.addedCount).toBe(storeDoc.keymap.bindings.length - 1);
    expect(merged.merged.bindings.find((b) => b.code === "KeyV" && b.mods.length === 0)?.action).toBe("我的指针");
    expect(within(bar).getByRole("button", { name: "退出练习模式" })).toBeInTheDocument();
  }, 15_000);
});
