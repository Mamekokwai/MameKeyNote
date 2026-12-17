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

  it("shows all four section nav items and switches to Data", async () => {
    const user = userEvent.setup();
    renderSettings();
    for (const name of ["外观", "数据", "字体与导出", "快捷键"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    await user.click(screen.getByRole("button", { name: "数据" }));
    expect(screen.getByTestId("data-dir-path")).toHaveTextContent("MameKeyNote");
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
});
