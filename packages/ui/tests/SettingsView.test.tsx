// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsView } from "../src/index.js";
import { DEFAULT_DEVICE_SETTINGS } from "../src/utils/deviceSettings.js";

afterEach(() => {
  cleanup();
});

function renderSettings() {
  const onChangeDeviceSettings = vi.fn();
  render(
    <SettingsView
      themePrefs={{ variant: "light", scheme: "default" }}
      onChangeVariant={vi.fn()}
      onChangeScheme={vi.fn()}
      dataDir="C:\\Demo\\MameKeyNote"
      canChooseDataDir
      canResetDataDir
      onChooseDataDir={vi.fn()}
      onResetDataDir={vi.fn()}
      deviceSettings={DEFAULT_DEVICE_SETTINGS}
      onChangeDeviceSettings={onChangeDeviceSettings}
      onResetDeviceSettings={vi.fn()}
      listSystemFonts={async () => []}
    />,
  );
  return { onChangeDeviceSettings };
}

describe("SettingsView redesign", () => {
  it("hides the Quiet Pro badge and keeps only the page title", () => {
    renderSettings();
    expect(screen.getByRole("heading", { name: "设置与外观" })).toBeInTheDocument();
    expect(screen.queryByText("Quiet Pro")).not.toBeInTheDocument();
  });

  it("shows all five section nav items and switches to Data", async () => {
    const user = userEvent.setup();
    renderSettings();
    for (const name of ["外观", "个性化", "数据", "字体与导出", "快捷键"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    await user.click(screen.getByRole("button", { name: "数据" }));
    expect(screen.getByTestId("data-dir-path")).toHaveTextContent("MameKeyNote");
  });

  it("renders Personalization section with live preview, presets, toggles, and JSON import", async () => {
    const user = userEvent.setup();
    const { onChangeDeviceSettings } = renderSettings();
    await user.click(screen.getByRole("button", { name: "个性化" }));
    expect(screen.getByTestId("personalization-preview")).toBeInTheDocument();
    expect(screen.getByText("+ D")).toBeInTheDocument();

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

  it("splits Fonts & Export into Fonts / Keyboard Display / Export with showSubLabels switch", async () => {
    const user = userEvent.setup();
    const { onChangeDeviceSettings } = renderSettings();
    await user.click(screen.getByRole("button", { name: "字体与导出" }));
    expect(screen.getByRole("heading", { name: "字体" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "键盘显示" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "导出" })).toBeInTheDocument();
    const sw = screen.getByRole("switch", { name: "显示副符号" });
    expect(sw).toHaveAttribute("aria-checked", "false");
    await user.click(sw);
    expect(onChangeDeviceSettings).toHaveBeenCalledWith({ showSubLabels: true });
  });

  it("expands shortcuts section by default (no Expand button)", async () => {
    const user = userEvent.setup();
    renderSettings();
    await user.click(screen.getByRole("button", { name: "快捷键" }));
    expect(screen.queryByRole("button", { name: "展开" })).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "录制快捷键：新建软件档案" }),
    ).toBeInTheDocument();
  });

  it("filters settings by keyword and jumps to the matching row", async () => {
    const user = userEvent.setup();
    renderSettings();
    const input = screen.getByRole("textbox", { name: "筛选设置项" });
    await user.type(input, "sublabel");
    const option = await screen.findByRole("option", { name: /显示副符号/ });
    await user.click(option);
    expect(screen.getByRole("heading", { name: "键盘显示" })).toBeInTheDocument();
    expect(
      document.querySelector('[data-setting-id="fonts.showSubLabels"]'),
    ).toBeInTheDocument();
  });

  it("exposes Argus global UI typography/navigation controls, embeds KeycapGridDesigner, and omits redundant Short labels switch", async () => {
    const user = userEvent.setup();
    const { onChangeDeviceSettings } = renderSettings();

    // Appearance section: top/side navigation & global UI typography
    await user.click(screen.getByRole("radio", { name: "顶部" }));
    expect(onChangeDeviceSettings).toHaveBeenCalledWith({ navPosition: "top" });
    expect(screen.getByLabelText("界面缩放")).toBeInTheDocument();
    expect(screen.getByLabelText("全局基础字号")).toBeInTheDocument();

    // Fonts & Export section: KeycapGridDesigner present, redundant 简化描述 switch removed
    await user.click(screen.getByRole("button", { name: "字体与导出" }));
    expect(
      screen.getByRole("heading", { name: "键帽网格与基准尺寸" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("scale-preset-medium")).toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: "简化描述" }),
    ).not.toBeInTheDocument();
  });
});
