// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { getLayoutOrDefault, type KeyboardLayout, type Keymap, type Storage } from "@mamekeynote/core";
import { AppShell } from "../src/components/AppShell.js";
import { ReferenceModeView } from "../src/components/ReferenceModeView.js";
import type { ReferenceEventHandlers, ReferenceModeController } from "../src/components/ReferenceModeView.js";
import { DEFAULT_DEVICE_SETTINGS } from "../src/utils/deviceSettings.js";
import { loadOnboardingCompleted, markOnboardingCompleted } from "../src/components/OnboardingModal.js";

function createTestStorage(initial: Record<string, Keymap>): Storage {
  const map = new Map<string, Keymap>(Object.entries(initial));
  return {
    list: async () => Array.from(map.keys()),
    load: async (name: string) => {
      const km = map.get(name);
      if (!km) throw new Error(`Missing ${name}`);
      return km;
    },
    save: async (name: string, km: Keymap) => {
      map.set(name, km);
    },
    remove: async (name: string) => {
      map.delete(name);
    },
    rename: async (oldName: string, newName: string) => {
      const km = map.get(oldName);
      if (km) {
        map.delete(oldName);
        map.set(newName, km);
      }
    },
    getDataDir: async () => "/mock/data",
  };
}

function createMockReferenceController() {
  let handlers: Parameters<ReferenceModeController["subscribeEvents"]>[0] = {};
  const enterReferenceMode = vi.fn(async () => null);
  const exitReferenceMode = vi.fn(async () => ({ x: 100, y: 120, width: 520, height: 420 }));
  const setOpacity = vi.fn(async () => {});
  const resizeWindow = vi.fn(async () => {});
  const updateTrackingWhitelist = vi.fn(async () => {});
  const setClickThrough = vi.fn(async () => {});
  const setAutoSwitch = vi.fn(async () => {});
  const requestFocus = vi.fn(async () => {});
  const releaseFocus = vi.fn(async () => {});
  const registerHotkey = vi.fn(async (combo: string) => ({
    ok: true,
    combo,
    conflict: false,
    message: "",
  }));

  const controller: ReferenceModeController = {
    enterReferenceMode,
    exitReferenceMode,
    setOpacity,
    resizeWindow,
    updateTrackingWhitelist,
    setClickThrough,
    setAutoSwitch,
    requestFocus,
    releaseFocus,
    registerHotkey,
    subscribeEvents: (nextHandlers) => {
      handlers = nextHandlers;
      return () => {
        handlers = {};
      };
    },
  };

  return {
    controller,
    spies: {
      enterReferenceMode,
      exitReferenceMode,
      setOpacity,
      resizeWindow,
      updateTrackingWhitelist,
      setClickThrough,
      setAutoSwitch,
      requestFocus,
      releaseFocus,
      registerHotkey,
    },
    emitForegroundProcess: (exe: string) => handlers.onForegroundProcess?.(exe),
    emitExitRequested: () => handlers.onExitRequested?.(),
    emitLiveMods: (mods: string[]) => handlers.onLiveMods?.(mods),
    emitLiveLayer: (layer: number) => handlers.onLiveLayer?.(layer),
    emitPopoverAppearance: (
      patch: Parameters<NonNullable<ReferenceEventHandlers["onPopoverAppearance"]>>[0],
    ) => handlers.onPopoverAppearance?.(patch),
    emitPopoverSave: (
      layer: Parameters<NonNullable<ReferenceEventHandlers["onPopoverSave"]>>[0],
      code: string,
      payload: Parameters<NonNullable<ReferenceEventHandlers["onPopoverSave"]>>[2],
    ) => handlers.onPopoverSave?.(layer, code, payload),
  };
}

const SAMPLE_KEYMAPS: Record<string, Keymap> = {
  Blender: {
    version: 1,
    app: "Blender",
    layout: "ansi-60",
    bindings: [
      { code: "KeyG", mods: [], action: "移动", category: "变换", note: "" },
    ],
  },
  "VS Code": {
    version: 1,
    app: "VS Code",
    layout: "ansi-60",
    bindings: [
      { code: "KeyP", mods: ["Ctrl"], action: "快速打开", category: "导航", note: "" },
    ],
  },
};

function createMemoryStorage(): globalThis.Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe("Reference Mode Phase 1 MVP & First-Run Onboarding", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("enters Reference Mode, auto-switches by foreground process, respects lock, releases focus on Esc, and restores editor on exit", async () => {
    vi.stubGlobal("localStorage", createMemoryStorage());
    markOnboardingCompleted();
    const storage = createTestStorage(SAMPLE_KEYMAPS);
    const mockRef = createMockReferenceController();

    const { rerender } = render(
      <AppShell
        storage={storage}
        referenceController={mockRef.controller}
        enterReferenceSignal={0}
      />,
    );

    const appPicker = await screen.findByRole("combobox", {
      name: /选择软件|Select software/,
    });
    await waitFor(() => {
      expect(appPicker.textContent).toContain("Blender");
    });

    // Trigger Reference Mode via TitleBar signal
    rerender(
      <AppShell
        storage={storage}
        referenceController={mockRef.controller}
        enterReferenceSignal={1}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("reference-mode-view")).toBeTruthy();
    });
    expect(mockRef.spies.enterReferenceMode).toHaveBeenCalledTimes(1);

    // First-time privacy notice banner has been removed
    expect(screen.queryByTestId("reference-privacy-notice")).toBeNull();

    // Foreground process switches keymap to VS Code
    mockRef.emitForegroundProcess("Code.exe");
    await waitFor(() => {
      expect(screen.getByText("VS Code")).toBeTruthy();
    });

    // Unmatched process retains current keymap and shows unmatched badge
    mockRef.emitForegroundProcess("unknown-app.exe");
    await waitFor(() => {
      expect(screen.getByText(/(未匹配|Unmatched) unknown-app\.exe/)).toBeTruthy();
    });
    expect(screen.getByText("VS Code")).toBeTruthy();

    // Lock current app prevents switching back to Blender
    fireEvent.click(screen.getByRole("button", { name: /锁定当前软件|Lock app/ }));
    expect(
      screen.getByRole("button", { name: /取消锁定软件|Unlock app/ }).getAttribute("aria-pressed"),
    ).toBe("true");
    mockRef.emitForegroundProcess("blender.exe");
    expect(screen.getByText("VS Code")).toBeTruthy();

    // Expand search via magnifying glass, then pressing Esc in empty search collapses & calls releaseFocus
    fireEvent.click(screen.getByTestId("ref-search-trigger"));
    const searchInput = screen.getByRole("textbox", {
      name: /搜索快捷键|Search shortcuts/,
    });
    expect(searchInput.getAttribute("placeholder")).toMatch(/^(搜索快捷键|Search shortcuts)$/);
    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(mockRef.spies.releaseFocus).toHaveBeenCalledTimes(1);

    // Modifier indicator dot locks/unlocks Ctrl layer, and window scale cycles 100% -> 85% -> 70%
    const ctrlDot = screen.getByTestId("ref-mod-ctrl");
    expect(ctrlDot.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(ctrlDot);
    expect(ctrlDot.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(ctrlDot);
    expect(ctrlDot.getAttribute("aria-pressed")).toBe("false");

    // 全局透明度与缩放已整合进「外观与皮肤」子窗，工具栏保持纯图标
    expect(screen.queryByTestId("ref-scale-btn")).toBeNull();
    act(() => {
      mockRef.emitPopoverAppearance({ scope: "global", windowScale: 85 });
    });
    expect(
      screen.getByTestId("reference-mode-view").getAttribute("data-window-scale"),
    ).toBe("85");
    act(() => {
      mockRef.emitPopoverAppearance({ scope: "global", windowScale: 70 });
    });
    expect(
      screen.getByTestId("reference-mode-view").getAttribute("data-window-scale"),
    ).toBe("70");

    // Exit Reference Mode restores editor and original app (Blender)
    fireEvent.click(
      screen.getByRole("button", { name: /返回编辑状态|Return to editor/ }),
    );
    await waitFor(() => {
      expect(screen.queryByTestId("reference-mode-view")).toBeNull();
    });
    expect(mockRef.spies.exitReferenceMode).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      const picker = screen.getByRole("combobox", {
        name: /选择软件|Select software/,
      });
      expect(picker.textContent).toContain("Blender");
    });
  });

  it("shows 4-step OnboardingModal on first run, persists completion, and reopens from About page", async () => {
    vi.stubGlobal("localStorage", createMemoryStorage());
    const storage = createTestStorage(SAMPLE_KEYMAPS);
    const mockRef = createMockReferenceController();

    expect(loadOnboardingCompleted()).toBe(false);

    render(
      <AppShell
        storage={storage}
        referenceController={mockRef.controller}
        showOnboardingOnFirstRun
      />,
    );

    // Step 1
    await waitFor(() => {
      expect(screen.getByTestId("onboarding-modal")).toBeTruthy();
    });
    expect(screen.getByText(/1 \/ 4/)).toBeTruthy();

    // Step 2 -> Step 3 -> Step 4
    fireEvent.click(screen.getByRole("button", { name: /下一步|Next/ }));
    expect(screen.getByText(/2 \/ 4/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /下一步|Next/ }));
    expect(screen.getByText(/3 \/ 4/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /下一步|Next/ }));
    expect(screen.getByText(/4 \/ 4/)).toBeTruthy();

    // Complete onboarding
    fireEvent.click(screen.getByRole("button", { name: /开始使用|Get Started/ }));
    await waitFor(() => {
      expect(screen.queryByTestId("onboarding-modal")).toBeNull();
    });
    expect(loadOnboardingCompleted()).toBe(true);

    // Navigate to About tab and reopen OnboardingModal
    fireEvent.click(screen.getByRole("button", { name: /关于|About/ }));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /首次启动引导|First-Run Guide/i }),
      ).toBeTruthy();
    });
    fireEvent.click(
      screen.getByRole("button", { name: /首次启动引导|First-Run Guide/i }),
    );
    await waitFor(() => {
      expect(screen.getByTestId("onboarding-modal")).toBeTruthy();
    });
  });

  it("auto-switches layout layer in reference view when the keyboard firmware reports a held layer", () => {
    const layout: KeyboardLayout = {
      id: "ny43-test",
      name: "NY43",
      width: 8,
      height: 2,
      source: "kle",
      keys: [
        { id: "0,0", matrix: [0, 0], code: "Escape", label: "Esc", x: 0, y: 0, w: 1, h: 1 },
        { id: "0,1", matrix: [0, 1], code: "KeyQ", label: "Q", x: 1, y: 0, w: 1, h: 1 },
        { id: "0,2", matrix: [0, 2], code: "KeyT", label: "T", x: 2, y: 0, w: 1, h: 1 },
        { id: "1,0", matrix: [1, 0], code: "TT1", label: "TT1", x: 0, y: 1, w: 2, h: 1 },
      ],
      layers: [
        {
          index: 0,
          name: "Base",
          keys: {
            "1,0": { code: "TT1", label: "TT1", layerSwitch: { kind: "tt", targetLayer: 1 } },
          },
        },
        {
          index: 1,
          name: "L1",
          keys: {
            "0,2": { code: "F1", label: "F1" },
          },
        },
      ],
    };
    const keymap: Keymap = {
      version: 1,
      app: "NY43 测试",
      layout: layout.id,
      bindings: [
        { code: "KeyQ", mods: [], action: "上档快捷", note: "", category: "测试" },
        { code: "F1", mods: [], action: "帮助文档", note: "", category: "测试" },
      ],
    };
    const noop = () => {};
    const renderView = (liveLayoutLayer: number | null) => (
      <ReferenceModeView
        keymap={keymap}
        layout={layout}
        activeMods={[]}
        liveLayoutLayer={liveLayoutLayer}
        onChangeMods={noop}
        themeVariant="light"
        deviceSettings={DEFAULT_DEVICE_SETTINGS}
        locked={false}
        onToggleLock={noop}
        opacity={94}
        onCycleOpacity={noop}
        clickThrough={false}
        onToggleClickThrough={noop}
        autoSwitch={false}
        onDisableAutoSwitch={noop}
        unmatchedExe={null}
        focusSearchSignal={0}
        onReleaseFocus={noop}
        onExitReferenceMode={noop}
        showPrivacyNotice={false}
        onDismissPrivacyNotice={noop}
      />
    );

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    try {
      const { rerender } = render(renderView(null));
      expect(screen.queryByTestId("ref-active-layout-layer")).toBeNull();

      // 按住 TT(1)：固件推 L1 → 键盘图切到 L1 并亮层号
      rerender(renderView(1));
      expect(screen.getByTestId("ref-active-layout-layer").textContent).toBe("L1");
      expect(document.querySelector('button[data-key-code="F1"]')).not.toBeNull();

      // 松开：固件推 0 → 回到默认层
      rerender(renderView(0));
      expect(screen.queryByTestId("ref-active-layout-layer")).toBeNull();
      expect(document.querySelector('button[data-key-code="F1"]')).toBeNull();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("shows ambiguous candidate status distinctly from unmatched process", () => {
    const noop = () => {};
    const km: Keymap = {
      version: 1,
      app: "微信",
      layout: "ansi-87",
      bindings: [],
    };
    const layout = getLayoutOrDefault("ansi-87");
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    try {
      render(
        <ReferenceModeView
          keymap={km}
          layout={layout}
          activeMods={[]}
          onChangeMods={noop}
          themeVariant="light"
          deviceSettings={DEFAULT_DEVICE_SETTINGS}
          locked={false}
          onToggleLock={noop}
          opacity={94}
          onCycleOpacity={noop}
          clickThrough={false}
          onToggleClickThrough={noop}
          autoSwitch={true}
          onDisableAutoSwitch={noop}
          unmatchedExe="weixin.exe"
          unmatchedStatus="ambiguous"
          lastForegroundExe="weixin.exe"
          lastMatchReason="存在多个同分候选（微信 / 企业微信），拒绝自动切换"
          focusSearchSignal={0}
          onReleaseFocus={noop}
          onExitReferenceMode={noop}
          showPrivacyNotice={false}
          onDismissPrivacyNotice={noop}
        />,
      );
      const badge = screen.getByTestId("reference-unmatched-badge");
      expect(badge.textContent).toBe("多候选 weixin.exe");
      expect(badge.getAttribute("title")).toContain("拒绝自动切换");
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("enforces read-only boundary: single-binding edit uses saveKeymapEdit channel and records pre-edit snapshot", async () => {
    vi.stubGlobal("localStorage", createMemoryStorage());
    markOnboardingCompleted();

    const saveSpy = vi.fn(async () => {});
    const saveSnapshotSpy = vi.fn(async () => ({
      id: "snap-1",
      fileName: "Blender.json",
      createdAt: "2026-12-28T00:00:00Z",
      reason: "periodic" as const,
      bindingCount: 1,
      bytes: 128,
    }));
    const storage: Storage = {
      ...createTestStorage(SAMPLE_KEYMAPS),
      save: saveSpy,
      saveSnapshot: saveSnapshotSpy,
    };
    const mockRef = createMockReferenceController();
    const saveKeymapEditSpy = vi.fn(async () => {});
    mockRef.controller.saveKeymapEdit = saveKeymapEditSpy;

    const { rerender } = render(
      <AppShell
        storage={storage}
        referenceController={mockRef.controller}
        enterReferenceSignal={0}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: /选择软件|Select software/ })).toBeTruthy();
    });
    rerender(
      <AppShell
        storage={storage}
        referenceController={mockRef.controller}
        enterReferenceSignal={1}
      />,
    );
    await waitFor(() => {
      expect(screen.getByTestId("reference-mode-view")).toBeTruthy();
    });

    act(() => {
      mockRef.emitPopoverSave(["Ctrl"], "KeyP", {
        locale: "zh",
        action: "命令快速打开",
        short: "快开",
        category: "导航",
        note: "",
      });
    });

    await waitFor(() => {
      expect(saveKeymapEditSpy).toHaveBeenCalledTimes(1);
    });
    expect(saveSnapshotSpy).toHaveBeenCalledTimes(1);
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it("collapses into a 28px pill, disables native glass, and auto-expands when holding a modifier key", async () => {
    vi.useFakeTimers();
    try {
      const layout = getLayoutOrDefault("ansi-87");
      const km = SAMPLE_KEYMAPS["Blender.json"]!;
      const noop = () => {};
      const resizeSpy = vi.fn();
      const effectSpy = vi.fn();

      const { rerender } = render(
        <ReferenceModeView
          keymap={km}
          layout={layout}
          activeMods={[]}
          liveMods={[]}
          onChangeMods={noop}
          themeVariant="dark"
          deviceSettings={{
            ...DEFAULT_DEVICE_SETTINGS,
            referenceWindowEffect: "acrylic",
          }}
          locked={false}
          onToggleLock={noop}
          opacity={94}
          onCycleOpacity={noop}
          idleCollapse={true}
          clickThrough={false}
          onToggleClickThrough={noop}
          onRequestResizeWindow={resizeSpy}
          onRequestSetWindowEffect={effectSpy}
          autoSwitch={true}
          onDisableAutoSwitch={noop}
          unmatchedExe={null}
          focusSearchSignal={0}
          onReleaseFocus={noop}
          onExitReferenceMode={noop}
        />,
      );

      // Initially expanded
      expect(screen.getByTestId("reference-mode-view")).toBeTruthy();

      // After idle timeout, collapses to 28px pill and disables frosted glass
      act(() => {
        vi.advanceTimersByTime(1100);
      });
      const pill = screen.getByTestId("reference-idle-pill");
      expect(pill.getAttribute("data-pill-height")).toBe("28");
      expect(Number(pill.getAttribute("data-pill-width"))).toBeLessThanOrEqual(180);
      expect(screen.getByTestId("reference-pill-status-dot").getAttribute("data-tracking")).toBe("active");

      const lastResize = resizeSpy.mock.calls[resizeSpy.mock.calls.length - 1];
      expect(lastResize?.[0]).toBeLessThanOrEqual(192);
      expect(lastResize?.[1]).toBe(40);

      const lastEffect = effectSpy.mock.calls[effectSpy.mock.calls.length - 1];
      expect(lastEffect?.[0]).toBe("none");

      // Holding a modifier immediately auto-expands back to the full keyboard
      rerender(
        <ReferenceModeView
          keymap={km}
          layout={layout}
          activeMods={["Ctrl"]}
          liveMods={["Ctrl"]}
          onChangeMods={noop}
          themeVariant="dark"
          deviceSettings={{
            ...DEFAULT_DEVICE_SETTINGS,
            referenceWindowEffect: "acrylic",
          }}
          locked={false}
          onToggleLock={noop}
          opacity={94}
          onCycleOpacity={noop}
          idleCollapse={true}
          clickThrough={false}
          onToggleClickThrough={noop}
          onRequestResizeWindow={resizeSpy}
          onRequestSetWindowEffect={effectSpy}
          autoSwitch={true}
          onDisableAutoSwitch={noop}
          unmatchedExe={null}
          focusSearchSignal={0}
          onReleaseFocus={noop}
          onExitReferenceMode={noop}
        />,
      );
      expect(screen.getByTestId("reference-mode-view")).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("docks into strip or half-pill at screen edge with tracking indicator and expands on click", async () => {
    vi.useFakeTimers();
    try {
      const layout = getLayoutOrDefault("ansi-87");
      const km = SAMPLE_KEYMAPS["VS Code.json"]!;
      const noop = () => {};
      const resizeSpy = vi.fn();
      const queryEdgeSpy = vi.fn(async () => "right" as const);

      const { unmount } = render(
        <ReferenceModeView
          keymap={km}
          layout={layout}
          activeMods={[]}
          liveMods={[]}
          onChangeMods={noop}
          themeVariant="light"
          deviceSettings={{
            ...DEFAULT_DEVICE_SETTINGS,
            referenceEdgeDock: true,
            referenceEdgeDockStyle: "strip",
          }}
          locked={false}
          onToggleLock={noop}
          opacity={94}
          onCycleOpacity={noop}
          idleCollapse={false}
          edgeDock={true}
          edgeDockStyle="strip"
          clickThrough={false}
          onToggleClickThrough={noop}
          onRequestResizeWindow={resizeSpy}
          onQueryEdgeDockSide={queryEdgeSpy}
          autoSwitch={true}
          onDisableAutoSwitch={noop}
          unmatchedExe={null}
          focusSearchSignal={0}
          onReleaseFocus={noop}
          onExitReferenceMode={noop}
        />,
      );

      await act(async () => {
        vi.advanceTimersByTime(1100);
        await Promise.resolve();
      });

      const strip = screen.getByTestId("reference-edge-strip");
      expect(strip.getAttribute("data-edge-style")).toBe("strip");
      expect(strip.getAttribute("data-tracking")).toBe("active");
      const lastResize = resizeSpy.mock.calls[resizeSpy.mock.calls.length - 1];
      expect(lastResize?.[0]).toBe(20); // 14px hover strip + 6px transparent shadow margin
      expect(lastResize?.[1]).toBe(60); // 48px strip + 12px vertical shadow margin
      expect(lastResize?.[2]).toBe("right");

      fireEvent.click(strip);
      expect(screen.getByTestId("reference-mode-view")).toBeTruthy();
      unmount();

      // Half-pill edge style
      const resizeSpy2 = vi.fn();
      render(
        <ReferenceModeView
          keymap={km}
          layout={layout}
          activeMods={[]}
          liveMods={[]}
          onChangeMods={noop}
          themeVariant="dark"
          deviceSettings={{
            ...DEFAULT_DEVICE_SETTINGS,
            referenceEdgeDock: true,
            referenceEdgeDockStyle: "half-pill",
          }}
          locked={false}
          onToggleLock={noop}
          opacity={94}
          onCycleOpacity={noop}
          idleCollapse={false}
          edgeDock={true}
          edgeDockStyle="half-pill"
          clickThrough={false}
          onToggleClickThrough={noop}
          onRequestResizeWindow={resizeSpy2}
          onQueryEdgeDockSide={async () => "left"}
          autoSwitch={false}
          onDisableAutoSwitch={noop}
          unmatchedExe={null}
          focusSearchSignal={0}
          onReleaseFocus={noop}
          onExitReferenceMode={noop}
        />,
      );

      await act(async () => {
        vi.advanceTimersByTime(1100);
        await Promise.resolve();
      });

      const halfPill = screen.getByTestId("reference-edge-strip");
      expect(halfPill.getAttribute("data-edge-style")).toBe("half-pill");
      expect(halfPill.getAttribute("data-tracking")).toBe("inactive");
      const lastResize2 = resizeSpy2.mock.calls[resizeSpy2.mock.calls.length - 1];
      expect(lastResize2?.[0]).toBe(34); // 28px hover half-pill + 6px shadow margin
      expect(lastResize2?.[1]).toBe(44); // 32px half-pill + 12px vertical shadow margin
      expect(lastResize2?.[2]).toBe("left");
    } finally {
      vi.useRealTimers();
    }
  });

  it("re-measures keyboard canvas size and updates window resize when switching Shift layer in compact mode", () => {
    const layout = getLayoutOrDefault("ansi-87");
    const km: Keymap = {
      version: 1,
      app: "Adobe Illustrator",
      layout: "ansi-87",
      bindings: [
        { mods: [], code: "Escape", action: "退出", note: "", category: "通用" },
        { mods: [], code: "KeyA", action: "直接选", note: "", category: "工具" },
        { mods: [], code: "KeyT", action: "文字", note: "", category: "工具" },
        { mods: [], code: "KeyP", action: "钢笔", note: "", category: "工具" },
        { mods: [], code: "KeyF", action: "屏幕", note: "", category: "视图" },
        { mods: [], code: "KeyH", action: "抓手", note: "", category: "视图" },
        { mods: [], code: "KeyL", action: "椭圆", note: "", category: "工具" },
        { mods: ["Shift"], code: "KeyM", action: "形状生成", note: "", category: "工具" },
      ],
    };
    const noop = () => {};
    const resizeSpy = vi.fn();

    let mockedHeight = 324;
    const isKbTarget = (el: HTMLElement) =>
      el.classList?.contains("qp-keyboard-canvas") ||
      el.classList?.contains("qp-sparse-strip");
    const widthSpy = vi
      .spyOn(HTMLElement.prototype, "offsetWidth", "get")
      .mockImplementation(function (this: HTMLElement) {
        return isKbTarget(this) ? 810 : 0;
      });
    const heightSpy = vi
      .spyOn(HTMLElement.prototype, "offsetHeight", "get")
      .mockImplementation(function (this: HTMLElement) {
        return isKbTarget(this) ? mockedHeight : 0;
      });

    try {
      const { rerender } = render(
        <ReferenceModeView
          keymap={km}
          layout={layout}
          activeMods={[]}
          liveMods={[]}
          onChangeMods={noop}
          themeVariant="light"
          deviceSettings={{
            ...DEFAULT_DEVICE_SETTINGS,
            compactMode: true,
          }}
          locked={false}
          onToggleLock={noop}
          opacity={94}
          onCycleOpacity={noop}
          clickThrough={false}
          onToggleClickThrough={noop}
          onRequestResizeWindow={resizeSpy}
          autoSwitch={true}
          onDisableAutoSwitch={noop}
          unmatchedExe={null}
          focusSearchSignal={0}
          onReleaseFocus={noop}
          onExitReferenceMode={noop}
        />,
      );

      // 切到 Shift 层（更矮），再切回默认层（更高）：必须同步重测高度，不能锁死在 Shift 层高度导致底行被裁切
      mockedHeight = 270;
      rerender(
        <ReferenceModeView
          keymap={km}
          layout={layout}
          activeMods={["Shift"]}
          liveMods={["Shift"]}
          onChangeMods={noop}
          themeVariant="light"
          deviceSettings={{
            ...DEFAULT_DEVICE_SETTINGS,
            compactMode: true,
          }}
          locked={false}
          onToggleLock={noop}
          opacity={94}
          onCycleOpacity={noop}
          clickThrough={false}
          onToggleClickThrough={noop}
          onRequestResizeWindow={resizeSpy}
          autoSwitch={true}
          onDisableAutoSwitch={noop}
          unmatchedExe={null}
          focusSearchSignal={0}
          onReleaseFocus={noop}
          onExitReferenceMode={noop}
        />,
      );
      const shiftResize = resizeSpy.mock.calls[resizeSpy.mock.calls.length - 1];
      expect(shiftResize?.[1]).toBe(270 + 44);

      mockedHeight = 324;
      rerender(
        <ReferenceModeView
          keymap={km}
          layout={layout}
          activeMods={[]}
          liveMods={[]}
          onChangeMods={noop}
          themeVariant="light"
          deviceSettings={{
            ...DEFAULT_DEVICE_SETTINGS,
            compactMode: true,
          }}
          locked={false}
          onToggleLock={noop}
          opacity={94}
          onCycleOpacity={noop}
          clickThrough={false}
          onToggleClickThrough={noop}
          onRequestResizeWindow={resizeSpy}
          autoSwitch={true}
          onDisableAutoSwitch={noop}
          unmatchedExe={null}
          focusSearchSignal={0}
          onReleaseFocus={noop}
          onExitReferenceMode={noop}
        />,
      );
      const baseResize = resizeSpy.mock.calls[resizeSpy.mock.calls.length - 1];
      expect(baseResize?.[1]).toBe(324 + 44);
    } finally {
      widthSpy.mockRestore();
      heightSpy.mockRestore();
    }
  });

  it("does not repeatedly steal focus when parent re-renders after focusSearchSignal increments", () => {
    const layout = getLayoutOrDefault("ansi-87");
    const km = SAMPLE_KEYMAPS["vscode.json"]!;
    const noop = () => {};
    const requestFocusCalls: number[] = [];

    const makeProps = (signal: number, callTag: number) => ({
      keymap: km,
      layout,
      activeMods: [] as [],
      liveMods: [] as [],
      onChangeMods: noop,
      themeVariant: "light" as const,
      deviceSettings: DEFAULT_DEVICE_SETTINGS,
      locked: false,
      onToggleLock: noop,
      opacity: 94,
      onCycleOpacity: noop,
      clickThrough: false,
      onToggleClickThrough: noop,
      autoSwitch: true,
      onDisableAutoSwitch: noop,
      unmatchedExe: null,
      focusSearchSignal: signal,
      // 故意每次渲染传新函数引用，模拟父组件高频重渲染
      onRequestFocus: () => {
        requestFocusCalls.push(callTag);
      },
      onReleaseFocus: noop,
      onExitReferenceMode: noop,
    });

    // 1. 挂载时即便初始 focusSearchSignal > 0 也不应主动抢焦
    const { rerender } = render(<ReferenceModeView {...makeProps(1, 1)} />);
    expect(requestFocusCalls).toHaveLength(0);

    // 2. 只有当 focusSearchSignal 实际递增时才触发一次聚焦
    rerender(<ReferenceModeView {...makeProps(2, 2)} />);
    expect(requestFocusCalls).toEqual([2]);

    // 3. 父组件后续重渲染（传入新 onRequestFocus 引用、信号值未变）绝不能再次抢占焦点
    rerender(<ReferenceModeView {...makeProps(2, 3)} />);
    rerender(<ReferenceModeView {...makeProps(2, 4)} />);
    expect(requestFocusCalls).toEqual([2]);
  });

  it("compensates right-edge viewport deficit automatically when fractional DPI yields narrower innerWidth", () => {
    vi.useFakeTimers();
    const layout = getLayoutOrDefault("ansi-87");
    const km: Keymap = {
      version: 1,
      app: "REAPER",
      layout: "ansi-87",
      bindings: [
        { mods: [], code: "Escape", action: "取消选区", note: "", category: "通用" },
        { mods: [], code: "KeyS", action: "分割片段", note: "", category: "编辑" },
      ],
    };
    const noop = () => {};
    const resizeSpy = vi.fn();
    const prevInnerWidth = window.innerWidth;
    const prevInnerHeight = window.innerHeight;
    // 模拟 Windows 11 非整数 DPI 下实际视口比预期宽度少 28px
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 798,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 400,
    });
    const isKbTarget = (el: HTMLElement) =>
      el.classList?.contains("qp-keyboard-canvas") ||
      el.classList?.contains("qp-sparse-strip");
    const widthSpy = vi
      .spyOn(HTMLElement.prototype, "offsetWidth", "get")
      .mockImplementation(function (this: HTMLElement) {
        return isKbTarget(this) ? 810 : 0;
      });
    const heightSpy = vi
      .spyOn(HTMLElement.prototype, "offsetHeight", "get")
      .mockImplementation(function (this: HTMLElement) {
        return isKbTarget(this) ? 338 : 0;
      });

    try {
      render(
        <ReferenceModeView
          keymap={km}
          layout={layout}
          activeMods={[]}
          liveMods={[]}
          onChangeMods={noop}
          themeVariant="dark"
          deviceSettings={{
            ...DEFAULT_DEVICE_SETTINGS,
            sparseLayerCompact: false,
          }}
          locked={false}
          onToggleLock={noop}
          opacity={94}
          onCycleOpacity={noop}
          clickThrough={false}
          onToggleClickThrough={noop}
          onRequestResizeWindow={resizeSpy}
          autoSwitch={true}
          onDisableAutoSwitch={noop}
          unmatchedExe={null}
          focusSearchSignal={0}
          onReleaseFocus={noop}
          onExitReferenceMode={noop}
        />,
      );

      // 首次请求预期宽度 810 + 16 = 826
      expect(resizeSpy).toHaveBeenCalledWith(826, 382, null);

      // 80ms 自愈校验检测到 innerWidth=798 < 826（缺口 28px），自动补偿请求 854
      vi.advanceTimersByTime(100);
      expect(resizeSpy).toHaveBeenLastCalledWith(854, 382, null);
    } finally {
      widthSpy.mockRestore();
      heightSpy.mockRestore();
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        value: prevInnerWidth,
      });
      Object.defineProperty(window, "innerHeight", {
        configurable: true,
        value: prevInnerHeight,
      });
      vi.useRealTimers();
    }
  });
});
