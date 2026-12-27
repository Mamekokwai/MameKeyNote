// @vitest-environment jsdom
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  validateShortLabelInput,
  type Keymap,
  type Storage,
} from "@mamekeynote/core";
import { AppShell } from "../src/components/AppShell.js";
import {
  APP_SHORTCUT_ACTIONS,
  buildBuiltinSelfKeymap,
  resetAllShortcuts,
  setShortcut,
} from "../src/utils/shortcutStore.js";

function createTestStorage(initial: Record<string, Keymap>): {
  storage: Storage;
  saveSpy: ReturnType<typeof vi.fn>;
  removeSpy: ReturnType<typeof vi.fn>;
} {
  const map = new Map<string, Keymap>(Object.entries(initial));
  const saveSpy = vi.fn(async (name: string, km: Keymap) => {
    map.set(name, km);
  });
  const removeSpy = vi.fn(async (name: string) => {
    map.delete(name);
  });
  return {
    saveSpy,
    removeSpy,
    storage: {
      list: async () => Array.from(map.keys()),
      load: async (name: string) => {
        const km = map.get(name);
        if (!km) throw new Error(`Missing ${name}`);
        return km;
      },
      save: saveSpy,
      remove: removeSpy,
      rename: async (oldName: string, newName: string) => {
        const km = map.get(oldName);
        if (km) {
          map.delete(oldName);
          map.set(newName, km);
        }
      },
      getDataDir: async () => "/mock/data",
    },
  };
}

describe("Built-in MameKeyNote self app", () => {
  afterEach(() => {
    cleanup();
    resetAllShortcuts();
  });

  it("pins non-deletable MameKeyNote at top of dropdown, mirrors shortcutStore live, and navigates to Settings → Shortcuts", async () => {
    const { storage, saveSpy } = createTestStorage({
      DemoApp: {
        version: 1,
        app: "DemoApp",
        layout: "ansi-87",
        defaultLocale: "zh",
        bindings: [
          { mods: [], code: "KeyA", action: "测试", note: "", category: "工具" },
        ],
      },
    });

    render(<AppShell storage={storage} autoSaveDelayMs={20} />);
    await screen.findByRole("combobox", { name: /选择软件|Select software/ });

    // Open software dropdown
    fireEvent.click(
      screen.getByRole("combobox", { name: /选择软件|Select software/ }),
    );
    const selfOption = await screen.findByRole("option", {
      name: /MameKeyNote/,
    });
    expect(selfOption).toBeTruthy();
    expect(screen.getByTestId("builtin-self-app-badge")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /删除软件：MameKeyNote|Delete app: MameKeyNote/ }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: /重命名软件：MameKeyNote|Rename app: MameKeyNote/ }),
    ).toBeNull();

    // Switch to built-in MameKeyNote
    fireEvent.click(selfOption);

    // Switch to Ctrl layer and verify live shortcutStore binding (Ctrl+F)
    // 键帽优先显示「简化描述」，完整操作名保留在侧栏与下方列表
    fireEvent.click(await screen.findByRole("button", { name: /^Ctrl\s+\d+/ }));
    const keyF = document.querySelector('button[data-key-code="KeyF"]');
    expect(keyF).toBeTruthy();
    expect(keyF?.textContent).toMatch(/聚焦搜索|Focus\s*Search/);

    // Clicking a key auto-expands the inspector sidebar on narrow viewports
    fireEvent.click(keyF!);
    const banner = await screen.findByTestId("builtin-self-app-banner");
    expect(banner).toBeTruthy();

    // Trying to edit the read-only sidebar focuses "New App" (+) and displays a clear prompt
    fireEvent.click(screen.getByTestId("builtin-readonly-edit-guard"));
    const hint = await screen.findByTestId("builtin-edit-new-app-hint");
    expect(hint.textContent).toMatch(/新建软件|New App/);
    const newAppBtn = screen.getByRole("button", { name: /^新建软件$|^New App$/ });
    expect(document.activeElement).toBe(newAppBtn);

    // Live update shortcutStore -> immediately reflected on keyboard without disk save
    setShortcut("app.toggleTheme", "Ctrl+T");
    await waitFor(() => {
      const keyT = document.querySelector('button[data-key-code="KeyT"]');
      expect(keyT?.textContent).toMatch(/切换主题|Toggle\s*Theme/);
    });
    expect(saveSpy).not.toHaveBeenCalled();

    // Click pass-through button in sidebar -> jumps straight to Settings -> Shortcuts
    fireEvent.click(
      screen.getByRole("button", {
        name: /在「设置 → 快捷键」中修改|Edit in Settings → Shortcuts/,
      }),
    );
    const shortcutsNav = await screen.findByRole("button", {
      name: /^快捷键$|^Shortcuts$/,
    });
    expect(shortcutsNav.getAttribute("aria-current")).toBe("page");
  });

  it("gives every built-in action a valid zh/en short label and projects it into the keymap", () => {
    for (const meta of APP_SHORTCUT_ACTIONS) {
      expect(meta.short.trim(), `${meta.id} 缺少中文简化描述`).not.toBe("");
      expect(meta.shortEn.trim(), `${meta.id} 缺少英文简化描述`).not.toBe("");
      expect(
        validateShortLabelInput(meta.short, "zh").warning,
        `${meta.id} 中文简化描述「${meta.short}」不合规`,
      ).toBeUndefined();
      expect(
        validateShortLabelInput(meta.shortEn, "en").warning,
        `${meta.id} 英文简化描述「${meta.shortEn}」不合规`,
      ).toBeUndefined();
    }

    const keymap = buildBuiltinSelfKeymap({
      "app.search": "Ctrl+F",
      "app.globalSearch": "Ctrl+K",
      "app.newSoftware": "Ctrl+N",
      "app.saveNow": "Ctrl+S",
      "app.deleteBinding": null,
      "app.clearLayer": "Alt+0",
      "app.toggleCtrl": "Alt+1",
      "app.toggleShift": "Alt+2",
      "app.toggleAlt": "Alt+3",
      "app.toggleMeta": "Alt+4",
      "app.openWorkbench": "Ctrl+1",
      "app.openSettings": "Ctrl+,",
      "app.toggleTheme": null,
      "app.undo": "Ctrl+Z",
      "app.redo": "Ctrl+Y",
    });

    expect(keymap.bindings.length).toBeGreaterThan(0);
    for (const binding of keymap.bindings) {
      expect(binding.i18n?.zh?.short, `${binding.action} 缺少 i18n.zh.short`).toBeTruthy();
      expect(binding.i18n?.en?.short, `${binding.action} 缺少 i18n.en.short`).toBeTruthy();
      expect(binding.i18n?.en?.action).toBeTruthy();
    }
  });
});
