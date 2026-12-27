// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Keymap, Storage } from "@mamekeynote/core";
import { AppShell, type PortableStatus } from "../src/components/AppShell.js";

afterEach(() => {
  cleanup();
});

function createMemoryStorage(initial: Record<string, Keymap>): Storage {
  const store = new Map<string, Keymap>(
    Object.entries(initial).map(([k, v]) => [k, structuredClone(v)]),
  );
  return {
    async list() {
      return Array.from(store.keys()).sort();
    },
    async load(name: string) {
      const found = store.get(name);
      if (!found) throw new Error(`Not found: ${name}`);
      return structuredClone(found);
    },
    async save(name: string, data: Keymap) {
      store.set(name, structuredClone(data));
    },
    async getDataDir() {
      return "D:\\Tools\\MameKeyNote\\Data\\keymaps";
    },
  };
}

describe("Portable Mode UI", () => {
  it("shows copy-only migration dialog, portable badge in Settings Data, and ZIP update guide in About", async () => {
    const storage = createMemoryStorage({
      VSCode: {
        version: 1,
        app: "VSCode",
        layout: "ansi-87",
        defaultLocale: "zh",
        bindings: [],
      },
    });
    const portableStatus: PortableStatus = {
      isPortable: true,
      dataRoot: "D:\\Tools\\MameKeyNote\\Data",
      readOnlyFallback: false,
      canMigrateFromSystem: true,
      legacyKeymapCount: 3,
      legacySourceDir: "C:\\Users\\Demo\\AppData\\Roaming\\MameKeyNote\\keymaps",
    };
    const onMigrate = vi.fn(async () => ({ copiedKeymaps: 3, copiedLayouts: 1 }));
    const onDismiss = vi.fn(async () => {});
    const onCheckUpdate = vi.fn(async () => ({
      status: "available" as const,
      currentVersion: "0.3.5",
      latestVersion: "9.9.0",
      releaseUrl: "https://github.com/Mamekokwai/MameKeyNote/releases/tag/9.9.0",
      downloadUrl: "https://mamekeynote.nywerya.xyz/downloads/MameKeyNote_9.9.0_x64-setup.exe",
      installerFileName: "MameKeyNote_9.9.0_x64-setup.exe",
      releaseNotes: "Test release",
      message: "Update available",
      checkedAt: new Date().toISOString(),
    }));
    const mockInstaller = {
      install: vi.fn(async () => {}),
    };

    render(
      <AppShell
        storage={storage}
        portableStatus={portableStatus}
        onMigratePortableData={onMigrate}
        onDismissPortableMigration={onDismiss}
        onCheckUpdate={onCheckUpdate}
        installer={mockInstaller}
      />,
    );

    // 1. Copy-only migration dialog appears and calls onMigrate
    const dialog = await screen.findByTestId("portable-migration-dialog");
    expect(within(dialog).getByText(/3/)).toBeTruthy();
    fireEvent.click(
      within(dialog).getByRole("button", { name: /复制旧数据过来|Copy Existing Data/ }),
    );
    await waitFor(() => {
      expect(onMigrate).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(screen.queryByTestId("portable-migration-dialog")).toBeNull();
    });

    // 2. Settings -> Data shows Portable Mode badge
    fireEvent.click(screen.getByRole("button", { name: /设置|Settings/ }));
    const dataNav = await screen.findByRole("button", { name: /^数据$|^Data$/ });
    fireEvent.click(dataNav);
    expect(await screen.findByTestId("portable-mode-badge")).toBeTruthy();

    // 3. About -> Check Update shows Portable ZIP guide instead of NSIS auto-install
    fireEvent.click(screen.getByRole("button", { name: /关于|About/ }));
    const checkBtn = await screen.findByRole("button", {
      name: /检查更新|Check for Updates/i,
    });
    fireEvent.click(checkBtn);
    expect(await screen.findByTestId("portable-update-guide")).toBeTruthy();
    expect(mockInstaller.install).not.toHaveBeenCalled();
  });
});
