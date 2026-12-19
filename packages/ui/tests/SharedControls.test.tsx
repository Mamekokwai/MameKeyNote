// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  QuietErrorBoundary,
  QuietKbd,
  QuietSection,
  QuietSelect,
  QuietSettingRow,
  QuietSwitch,
  QuietTooltip,
} from "../src/index.js";
import { LocaleContext } from "../src/i18n/index.js";

afterEach(() => {
  cleanup();
});

describe("QuietSelect keyboard interaction", () => {
  const options = [
    { value: "a", label: "Alpha" },
    { value: "b", label: "Beta" },
    { value: "c", label: "Gamma" },
  ];

  it("opens with ArrowDown, moves highlight with arrows, confirms with Enter", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuietSelect value="a" options={options} onChange={onChange} ariaLabel="Pick" />);

    const trigger = screen.getByRole("combobox", { name: "Pick" });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    const listbox = screen.getByRole("listbox", { name: "Pick" });
    // 当前选中 a，高亮 a；下移一步到 b。
    fireEvent.keyDown(listbox, { key: "ArrowDown" });
    fireEvent.keyDown(listbox, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("b");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("Escape closes the menu and restores focus to the trigger", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuietSelect value="a" options={options} onChange={onChange} ariaLabel="Pick" />);
    const trigger = screen.getByRole("combobox", { name: "Pick" });
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const listbox = screen.getByRole("listbox", { name: "Pick" });
    fireEvent.keyDown(listbox, { key: "Escape" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox", { name: "Pick" })).not.toBeInTheDocument();
    // closeMenu 通过 setTimeout(0) 归还焦点。
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("filters options when searchable and renders footer slot", async () => {
    const user = userEvent.setup();
    render(
      <QuietSelect
        value=""
        options={options}
        onChange={vi.fn()}
        ariaLabel="Pick"
        searchable
        footerSlot={<button type="button">导入 KLE</button>}
      />,
    );
    await user.click(screen.getByRole("combobox", { name: "Pick" }));
    const search = screen.getByRole("textbox", { name: /搜索|Search/ });
    await user.type(search, "gam");
    expect(screen.getByRole("option", { name: "Gamma" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Alpha" })).not.toBeInTheDocument();
    const footerAction = screen.getByRole("button", { name: "导入 KLE" });
    expect(footerAction).toBeInTheDocument();
    await user.click(footerAction);
    expect(screen.getByRole("combobox", { name: "Pick" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("shows bilingual placeholder and no-match text in English", async () => {
    const user = userEvent.setup();
    render(
      <LocaleContext.Provider value="en">
        <QuietSelect value="" options={[]} onChange={vi.fn()} ariaLabel="Pick" />
      </LocaleContext.Provider>,
    );
    expect(screen.getByRole("combobox", { name: "Pick" })).toHaveTextContent("Select");
    await user.click(screen.getByRole("combobox", { name: "Pick" }));
    expect(screen.getByText("No matching options")).toBeInTheDocument();
  });
});

describe("QuietSwitch", () => {
  it("exposes switch role and aria-checked, toggles on click and Space/Enter", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuietSwitch checked={false} onChange={onChange} label="Feature" />);
    const sw = screen.getByRole("switch", { name: "Feature" });
    expect(sw).toHaveAttribute("aria-checked", "false");
    await user.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
    fireEvent.keyDown(sw, { key: " " });
    expect(onChange).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(sw, { key: "Enter" });
    expect(onChange).toHaveBeenCalledTimes(3);
  });
});

describe("QuietSection / QuietSettingRow / QuietKbd", () => {
  it("renders a single-layer section with title, action and rows", () => {
    render(
      <QuietSection
        title="Fonts"
        action={<button type="button">Reset</button>}
      >
        <QuietSettingRow title="Size" control={<QuietKbd>Ctrl+K</QuietKbd>} />
      </QuietSection>,
    );
    expect(screen.getByRole("heading", { name: "Fonts" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset" })).toBeInTheDocument();
    expect(screen.getByText("Size")).toBeInTheDocument();
    expect(screen.getByText("Ctrl+K").tagName).toBe("KBD");
  });
});

describe("QuietTooltip", () => {
  it("renders tooltip with single dynamic shortcut badge and dismisses on Escape", async () => {
    render(
      <QuietTooltip
        label="打开全局搜索"
        actionId="app.globalSearch"
        placement="right"
        delayMs={0}
      >
        <button type="button">搜索</button>
      </QuietTooltip>,
    );

    const trigger = screen.getByRole("button", { name: "搜索" });
    fireEvent.mouseEnter(trigger);
    const tip = await screen.findByRole("tooltip");
    expect(tip).toHaveTextContent("打开全局搜索");
    expect(tip).toHaveTextContent("Ctrl+K");
    expect(tip.textContent?.match(/Ctrl\+K/g)?.length).toBe(1);

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });
  });
});

describe("QuietErrorBoundary", () => {
  it("catches render error, displays recovery actions, and resets cleanly", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    let shouldThrow = true;
    function Bomb() {
      if (shouldThrow) {
        throw new Error("boom-test-error");
      }
      return <div>recovered-ok</div>;
    }

    render(
      <QuietErrorBoundary>
        <Bomb />
      </QuietErrorBoundary>,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("boom-test-error");

    shouldThrow = false;
    fireEvent.click(screen.getByRole("button", { name: /重试恢复|Try again/ }));
    expect(await screen.findByText("recovered-ok")).toBeInTheDocument();
    consoleSpy.mockRestore();
  });
});
