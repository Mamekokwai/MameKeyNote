// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi, type Mock } from "vitest";
import {
  KEYCAPS_WIDE_MIN_WIDTH_PX,
  resolveKeycapsStickyLayout,
  SettingsView,
  type SettingsViewProps,
} from "../src/index.js";
import {
  DEFAULT_DEVICE_SETTINGS,
  type DeviceSettings,
} from "../src/utils/deviceSettings.js";
import { resetAllShortcuts } from "../src/utils/shortcutStore.js";

afterEach(() => {
  resetAllShortcuts();
  cleanup();
});

function renderSettings(overrides?: {
  deviceSettings?: DeviceSettings;
  onChangeDeviceSettings?: Mock<NonNullable<SettingsViewProps["onChangeDeviceSettings"]>>;
  onResetDeviceSettings?: Mock<NonNullable<SettingsViewProps["onResetDeviceSettings"]>>;
  onChangeVariant?: Mock<SettingsViewProps["onChangeVariant"]>;
  onChangeScheme?: Mock<SettingsViewProps["onChangeScheme"]>;
}) {
  const onChangeDeviceSettings =
    overrides?.onChangeDeviceSettings ??
    vi.fn<NonNullable<SettingsViewProps["onChangeDeviceSettings"]>>();
  const onResetDeviceSettings =
    overrides?.onResetDeviceSettings ??
    vi.fn<NonNullable<SettingsViewProps["onResetDeviceSettings"]>>();
  const onChangeVariant =
    overrides?.onChangeVariant ?? vi.fn<SettingsViewProps["onChangeVariant"]>();
  const onChangeScheme =
    overrides?.onChangeScheme ?? vi.fn<SettingsViewProps["onChangeScheme"]>();
  render(
    <SettingsView
      themePrefs={{ variant: "light", scheme: "default" }}
      onChangeVariant={onChangeVariant}
      onChangeScheme={onChangeScheme}
      dataDir="C:\\Demo\\MameKeyNote"
      canChooseDataDir
      canResetDataDir
      onChooseDataDir={vi.fn()}
      onResetDataDir={vi.fn()}
      deviceSettings={overrides?.deviceSettings ?? DEFAULT_DEVICE_SETTINGS}
      onChangeDeviceSettings={onChangeDeviceSettings}
      onResetDeviceSettings={onResetDeviceSettings}
      listSystemFonts={async () => []}
    />,
  );
  return {
    onChangeDeviceSettings,
    onResetDeviceSettings,
    onChangeVariant,
    onChangeScheme,
  };
}

describe("SettingsView redesign", () => {
  it("hides the Quiet Pro badge and keeps only the page title", () => {
    renderSettings();
    expect(screen.getByRole("heading", { name: "设置与外观" })).toBeInTheDocument();
    expect(screen.queryByText("Quiet Pro")).not.toBeInTheDocument();
  });

  it("shows all five reorganized section nav items and switches to Data", async () => {
    const user = userEvent.setup();
    renderSettings();
    for (const name of ["界面", "键帽与布局", "导出", "数据", "快捷键"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    await user.click(screen.getByRole("button", { name: "数据" }));
    expect(screen.getByTestId("data-dir-path")).toHaveTextContent("MameKeyNote");
  });

  it("renders Keycaps & Layout with multi-width live preview, presets, toggles, KeycapGridDesigner, and JSON import", async () => {
    const user = userEvent.setup();
    const { onChangeDeviceSettings } = renderSettings();
    await user.click(screen.getByRole("button", { name: "键帽与布局" }));
    const previewEl = screen.getByTestId("personalization-preview");
    expect(previewEl).toBeInTheDocument();
    // 预览中的已绑定键帽应与主页 KeyboardView 一致地应用分类语义色变量与 data-has-category-color 标记
    const boundPreviewKey = previewEl.querySelector(".qp-keycap-bound") as HTMLElement | null;
    expect(boundPreviewKey?.getAttribute("style")).toContain("--qp-cat-");
    expect(boundPreviewKey?.getAttribute("data-has-category-color")).toBe("true");
    expect(boundPreviewKey?.getAttribute("style")).toContain("--qp-key-cat-bg");
    expect(boundPreviewKey?.getAttribute("style")).toContain("--qp-key-cat-fg");
    // 极简蓝图预设描述与已绑定键样式说明均已同步「分类色描边」
    expect(screen.getAllByText(/分类色描边/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("radio", { name: "色条" })).toBeInTheDocument();
    expect(screen.getByText("+ D")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /高级：键帽网格与字号微调/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByTestId("toggle-advanced-keycaps-btn"));
    expect(screen.getByTestId("scale-preset-medium")).toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: "简化描述" }),
    ).not.toBeInTheDocument();

    // Apply Mechanical preset
    await user.click(screen.getByRole("button", { name: /拟真机械/ }));
    expect(onChangeDeviceSettings).toHaveBeenCalledWith(
      expect.objectContaining({ keycapStyle: "sculpted" }),
    );

    // Toggle omitModifierPrefix off
    const omitSwitch = screen.getByRole("switch", { name: "省略组合键前置修饰键" });
    expect(omitSwitch).toHaveAttribute("aria-checked", "true");
    await user.click(omitSwitch);
    expect(onChangeDeviceSettings).toHaveBeenCalledWith({
      omitModifierPrefix: false,
    });

    // Toggle showSubLabels on
    const subSwitch = screen.getByRole("switch", { name: "显示副符号" });
    expect(subSwitch).toHaveAttribute("aria-checked", "false");
    await user.click(subSwitch);
    expect(onChangeDeviceSettings).toHaveBeenCalledWith({ showSubLabels: true });

    // Toggle fourCharMode off
    const fourCharSwitch = screen.getByRole("switch", { name: "键帽简化描述断行" });
    expect(fourCharSwitch).toHaveAttribute("aria-checked", "true");
    await user.click(fourCharSwitch);
    expect(onChangeDeviceSettings).toHaveBeenCalledWith({ fourCharMode: false });

    // Import portable JSON
    await user.click(screen.getByRole("button", { name: "导入配置 JSON" }));
    const box = screen.getByLabelText("粘贴个性化配置 JSON");
    await user.click(box);
    await user.paste('{"schema":"mamekeynote.personalization.v1","settings":{"keycapStyle":"outlined","keycapRadius":10}}');
    await user.click(screen.getByRole("button", { name: "导入并应用" }));
    expect(onChangeDeviceSettings).toHaveBeenCalledWith(
      expect.objectContaining({ keycapStyle: "outlined", keycapRadius: 10 }),
    );
  });

  it("places Export settings in dedicated Export section", async () => {
    const user = userEvent.setup();
    const { onChangeDeviceSettings } = renderSettings();
    await user.click(screen.getByRole("button", { name: "导出" }));
    expect(
      screen.getByRole("heading", { name: "图片导出默认项" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "3x" }));
    expect(onChangeDeviceSettings).toHaveBeenCalledWith({ exportScale: 3 });
  });

  it("filters settings by legacy and new keywords and jumps to the matching row", async () => {
    const user = userEvent.setup();
    renderSettings();
    const input = screen.getByRole("textbox", { name: "筛选设置项" });

    // Legacy keyword "sublabel" -> Keycaps & Layout
    await user.type(input, "sublabel");
    const option = await screen.findByRole("option", { name: /显示副符号/ });
    await user.click(option);
    expect(
      document.querySelector('[data-setting-id="fonts.showSubLabels"]'),
    ).toBeInTheDocument();

    // Legacy keyword "个性化" -> still finds Visual presets in Keycaps & Layout
    await user.type(input, "个性化");
    expect(
      await screen.findByRole("option", { name: /视觉预设/ }),
    ).toBeInTheDocument();
  }, 15000);

  it("scopes per-section Reset strictly to that section with confirmation and Undo", async () => {
    const user = userEvent.setup();
    const customSettings: DeviceSettings = {
      ...DEFAULT_DEVICE_SETTINGS,
      locale: "en",
      uiFontSize: 16,
      keycapStyle: "sculpted",
      keycapRadius: 10,
      exportScale: 3,
    };
    const { onChangeDeviceSettings, onResetDeviceSettings } = renderSettings({
      deviceSettings: customSettings,
    });

    await user.click(screen.getByRole("button", { name: "键帽与布局" }));
    await user.click(screen.getByTestId("reset-section-keycaps"));
    expect(screen.getByTestId("reset-confirm-keycaps")).toBeInTheDocument();
    expect(onChangeDeviceSettings).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "确认重置" }));
    expect(onResetDeviceSettings).not.toHaveBeenCalled();
    const resetPatch = onChangeDeviceSettings.mock.calls[0]?.[0] as Partial<DeviceSettings>;
    expect(resetPatch.keycapStyle).toBe(DEFAULT_DEVICE_SETTINGS.keycapStyle);
    expect(resetPatch.keycapRadius).toBe(DEFAULT_DEVICE_SETTINGS.keycapRadius);
    // Must NOT touch appearance or export fields
    expect("locale" in resetPatch).toBe(false);
    expect("uiFontSize" in resetPatch).toBe(false);
    expect("exportScale" in resetPatch).toBe(false);

    // Undo bar restores previous keycaps snapshot
    expect(screen.getByTestId("reset-undo-bar")).toBeInTheDocument();
    await user.click(screen.getByTestId("reset-undo-btn"));
    const undoPatch = onChangeDeviceSettings.mock.calls[1]?.[0] as Partial<DeviceSettings>;
    expect(undoPatch.keycapStyle).toBe("sculpted");
    expect(undoPatch.keycapRadius).toBe(10);
  });

  it("shows shortcut conflict warning and keeps bound/unbound rows aligned", async () => {
    const user = userEvent.setup();
    renderSettings();
    await user.click(screen.getByRole("button", { name: "快捷键" }));
    expect(screen.queryByRole("button", { name: "展开" })).not.toBeInTheDocument();

    // Record Ctrl+F (already used by "聚焦快捷键搜索") onto "新建软件档案"
    const recordBtn = screen.getByRole("button", {
      name: "录制快捷键：新建软件档案",
    });
    await user.click(recordBtn);
    fireEvent.keyDown(window, { key: "f", ctrlKey: true });

    expect(screen.getByTestId("shortcut-conflict-notice")).toHaveTextContent(
      "聚焦快捷键搜索",
    );
    expect(
      screen.getByRole("button", { name: "录制快捷键：聚焦快捷键搜索" }),
    ).toHaveTextContent("未绑定");
  });

  it("exposes Argus global UI typography/navigation controls in Interface section", async () => {
    const user = userEvent.setup();
    const { onChangeDeviceSettings } = renderSettings();
    await user.click(screen.getByRole("radio", { name: "顶部" }));
    expect(onChangeDeviceSettings).toHaveBeenCalledWith({ navPosition: "top" });
    expect(screen.getByLabelText("界面缩放")).toBeInTheDocument();
    expect(screen.getByLabelText("全局基础字号")).toBeInTheDocument();
  });

  it("switches wide/narrow layout strictly by content container width and degrades sticky when height exceeds 30%", () => {
    // 低于 900px 阈值走窄布局：一行摘要吸顶，属性面板随正文滚动（绝不吸顶）
    const narrow = resolveKeycapsStickyLayout({
      contentWidth: KEYCAPS_WIDE_MIN_WIDTH_PX - 1,
      viewportHeight: 600,
      narrowPreviewExpanded: false,
      measuredStickyHeightPx: 44,
    });
    expect(narrow.mode).toBe("narrow");
    expect(narrow.narrowStickyEnabled).toBe(true);
    expect(narrow.boxInspectorPlacement).toBe("inline-below-grid");
    expect(narrow.maxStickyHeightPx).toBe(180);

    // 高度极矮导致连 48px 摘要条都超过可视高度 30% 时，自动降级取消吸顶
    const degraded = resolveKeycapsStickyLayout({
      contentWidth: 820,
      viewportHeight: 140,
      narrowPreviewExpanded: false,
      measuredStickyHeightPx: 48,
    });
    expect(degraded.mode).toBe("narrow");
    expect(degraded.narrowStickyEnabled).toBe(false);

    // 实测吸顶条异常超过 30% 时同样降级取消吸顶
    const overBudget = resolveKeycapsStickyLayout({
      contentWidth: 820,
      viewportHeight: 500,
      narrowPreviewExpanded: false,
      measuredStickyHeightPx: 200,
    });
    expect(overBudget.narrowStickyEnabled).toBe(false);

    // 达到 900px 容器宽度阈值切换宽布局：右栏吸顶，属性面板位于右栏预览下方
    const wide = resolveKeycapsStickyLayout({
      contentWidth: KEYCAPS_WIDE_MIN_WIDTH_PX,
      viewportHeight: 700,
      narrowPreviewExpanded: true,
    });
    expect(wide.mode).toBe("wide");
    expect(wide.boxInspectorPlacement).toBe("wide-aside");
    expect(wide.showNarrowExpandedPopover).toBe(false);
  });

  it("hides automatic history snapshot settings when canAutoSnapshot is false (e.g. Web edition)", () => {
    render(
      <SettingsView
        themePrefs={{ variant: "light", scheme: "default" }}
        onChangeVariant={vi.fn()}
        onChangeScheme={vi.fn()}
        dataDir={null}
        canChooseDataDir={false}
        canResetDataDir={false}
        canAutoSnapshot={false}
        onChooseDataDir={vi.fn()}
        onResetDataDir={vi.fn()}
        deviceSettings={DEFAULT_DEVICE_SETTINGS}
        onChangeDeviceSettings={vi.fn()}
        activeSection="data"
      />,
    );
    expect(screen.queryByText(/自动历史快照|Automatic History Snapshots/)).toBeNull();
  });

  it("records a custom global reference hotkey via keyboard capture and warns when modifier is missing", async () => {
    const user = userEvent.setup();
    const onChangeReferenceHotkey = vi.fn();
    const { rerender } = render(
      <SettingsView
        themePrefs={{ variant: "light", scheme: "default" }}
        onChangeVariant={vi.fn()}
        onChangeScheme={vi.fn()}
        dataDir={null}
        canChooseDataDir={false}
        canResetDataDir={false}
        onChooseDataDir={vi.fn()}
        onResetDataDir={vi.fn()}
        deviceSettings={DEFAULT_DEVICE_SETTINGS}
        onChangeDeviceSettings={vi.fn()}
        referenceHotkey="Ctrl+Alt+Shift+Space"
        onChangeReferenceHotkey={onChangeReferenceHotkey}
        onChangeReferenceIdleCollapse={vi.fn()}
      />,
    );

    const customBtn = screen.getByTestId("reference-hotkey-custom-btn");
    await user.click(customBtn);
    expect(customBtn).toHaveAttribute("aria-pressed", "true");

    // 单键（无修饰键）提示错误且不提交
    fireEvent.keyDown(window, { code: "KeyK", key: "k" });
    expect(onChangeReferenceHotkey).not.toHaveBeenCalled();
    expect(screen.getByText(/至少按住一个修饰键/)).toBeInTheDocument();

    // 有效组合键立即提交并退出录制
    fireEvent.keyDown(window, {
      code: "Backquote",
      key: "`",
      ctrlKey: true,
      altKey: true,
    });
    expect(onChangeReferenceHotkey).toHaveBeenCalledWith("Ctrl+Alt+`");
    expect(customBtn).toHaveAttribute("aria-pressed", "false");

    // 更新为自定义热键后按钮展示当前自定义组合
    rerender(
      <SettingsView
        themePrefs={{ variant: "light", scheme: "default" }}
        onChangeVariant={vi.fn()}
        onChangeScheme={vi.fn()}
        dataDir={null}
        canChooseDataDir={false}
        canResetDataDir={false}
        onChooseDataDir={vi.fn()}
        onResetDataDir={vi.fn()}
        deviceSettings={DEFAULT_DEVICE_SETTINGS}
        onChangeDeviceSettings={vi.fn()}
        referenceHotkey="Ctrl+Alt+`"
        onChangeReferenceHotkey={onChangeReferenceHotkey}
        onChangeReferenceIdleCollapse={vi.fn()}
      />,
    );
    expect(screen.getByTestId("reference-hotkey-custom-btn")).toHaveTextContent(
      "自定义: Ctrl+Alt+`",
    );

    // 再次进入录制后按 Esc 取消
    await user.click(screen.getByTestId("reference-hotkey-custom-btn"));
    fireEvent.keyDown(window, { code: "Escape", key: "Escape" });
    expect(screen.getByTestId("reference-hotkey-custom-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
});
