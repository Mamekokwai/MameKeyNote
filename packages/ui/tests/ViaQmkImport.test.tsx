// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  importViaLayoutPair,
  parseViaDefinitionJson,
  type KeyboardLayout,
} from "@mamekeynote/core";
import { KleImportModal } from "../src/index.js";

const NY43_DEF = {
  name: "Ny-43",
  vendorId: "0xAAAA",
  productId: "0xAADA",
  menus: ["qmk_rgb_matrix"],
  keycodes: ["qmk_lighting"],
  matrix: { rows: 4, cols: 12 },
  layouts: {
    keymap: [
      ["0,0", "0,1", "0,2", "0,3", "0,4", "0,5", "0,6", "0,7", "0,8", "0,9", "0,10", "0,11"],
      [{ w: 1.25 }, "1,0", "1,1", "1,2", "1,3", "1,4", "1,5", "1,6", "1,7", "1,8", "1,9", { w: 1.75 }, "1,10"],
      [{ w: 1.75 }, "2,0", "2,1", "2,2", "2,3", "2,4", "2,5", "2,6", "2,7", { w: 1.25 }, "2,8", "2,9", "2,10"],
      ["3,0", "3,1", "3,2", { w: 2.75 }, "3,3", { w: 2.25 }, "3,5", "3,6", "3,7", "3,8", "3,9"],
    ],
  },
};

const NY43_BACKUP = {
  name: "Ny-43",
  vendorProductId: 2863311578,
  macros: ["{KC_F24}", "{KC_F13}"],
  layers: [
    [
      "KC_ESC", "KC_Q", "KC_W", "KC_E", "KC_R", "KC_T", "KC_Y", "KC_U", "KC_I", "KC_O", "KC_P", "KC_BSPC",
      "KC_TAB", "KC_A", "KC_S", "KC_D", "KC_F", "KC_G", "KC_H", "KC_J", "KC_K", "KC_L", "KC_ENT", "KC_NO",
      "KC_LSFT", "KC_Z", "KC_X", "KC_C", "KC_V", "KC_B", "KC_N", "KC_M", "KC_COMM", "KC_UP", "KC_DOT", "KC_NO",
      "KC_LCTL", "KC_LGUI", "KC_LALT", "KC_SPC", "KC_NO", "TT(1)", "TT(2)", "KC_LEFT", "KC_DOWN", "KC_RGHT", "KC_NO", "KC_NO",
    ],
    [
      "KC_GRV", "KC_7", "KC_8", "KC_9", "KC_MINS", "KC_F1", "KC_F2", "KC_F3", "KC_F4", "KC_LBRC", "KC_RBRC", "KC_BSPC",
      "KC_CAPS", "KC_4", "KC_5", "KC_6", "KC_EQL", "KC_F5", "KC_F6", "KC_F7", "KC_SCLN", "KC_QUOT", "KC_ENT", "KC_NO",
      "KC_RSFT", "KC_1", "KC_2", "KC_3", "KC_PDOT", "KC_F8", "KC_F9", "KC_F10", "KC_SLSH", "KC_PGUP", "KC_BSLS", "KC_NO",
      "KC_RCTL", "KC_ENT", "KC_0", "KC_SPC", "KC_NO", "TT(1)", "KC_F11", "KC_F12", "KC_PGDN", "KC_DEL", "KC_NO", "KC_NO",
    ],
    [
      "TO(0)", "RM_SPDU", "RM_SPDD", "KC_BRIU", "KC_BRID", "KC_F13", "KC_F14", "KC_F15", "KC_F16", "KC_F17", "KC_F18", "KC_F19",
      "KC_NLCK", "RM_TOGG", "RM_PREV", "RM_NEXT", "RM_HUEU", "RM_HUED", "RM_SATU", "RM_SATD", "RM_VALU", "RM_VALD", "RESET", "KC_NO",
      "KC_TRNS", "KC_PSCR", "KC_CUT", "KC_COPY", "KC_PASTE", "MAGIC_TOGGLE_NKRO", "MACRO(0)", "MACRO(1)", "KC_MPLY", "KC_VOLU", "KC_MUTE", "KC_NO",
      "KC_F20", "KC_F21", "KC_F22", "KC_F23", "KC_NO", "KC_F24", "TT(2)", "KC_MPRV", "KC_VOLD", "KC_MNXT", "KC_NO", "KC_NO",
    ],
  ],
  encoders: [],
};

function makeJsonFile(name: string, data: unknown): File {
  return new File([JSON.stringify(data)], name, { type: "application/json" });
}

beforeEach(() => {
  Object.defineProperty(navigator, "language", {
    value: "zh-CN",
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("KleImportModal VIA / QMK multi-layer import & re-import (stage 1b-2)", () => {
  it("enforces paired definition + backup for new VIA layout, previews layers without leaking FW_, and blocks VID/PID mismatch", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<KleImportModal onSaveLayout={onSave} onClose={vi.fn()} />);

    // 切换到 VIA / QMK 多层模式
    const modeSwitcher = screen.getByTestId("layout-import-mode-switcher");
    await user.click(within(modeSwitcher).getByRole("tab", { name: "VIA / QMK 多层" }));

    const saveBtn = screen.getByTestId("layout-import-save-btn");
    expect(saveBtn).toBeDisabled();
    expect(screen.getByTestId("viaqmk-pair-hint")).toBeInTheDocument();

    // 仅上传定义文件 -> 仍提示缺备份并禁用保存
    const defInput = screen.getByTestId("viaqmk-def-file-input") as HTMLInputElement;
    fireEvent.change(defInput, { target: { files: [makeJsonFile("ny43.json", NY43_DEF)] } });

    await waitFor(() => {
      expect(screen.getByTestId("viaqmk-pair-hint")).toHaveTextContent("键位备份文件");
    });
    expect(saveBtn).toBeDisabled();

    // 上传 VID/PID 失配的备份 -> 报错拦截且禁用保存
    const backupInput = screen.getByTestId("viaqmk-backup-file-input") as HTMLInputElement;
    fireEvent.change(backupInput, {
      target: {
        files: [makeJsonFile("wrong.layout.json", { ...NY43_BACKUP, vendorProductId: 0x12345678 })],
      },
    });
    await waitFor(() => {
      expect(screen.getByTestId("viaqmk-error")).toHaveTextContent("VID/PID 不匹配");
    });
    expect(saveBtn).toBeDisabled();

    // 上传匹配的 NY43 真实备份 -> 展示 43 键 · 3 层 · 跳过 5 空槽，启用保存
    fireEvent.change(backupInput, {
      target: { files: [makeJsonFile("ny_43.layout.json", NY43_BACKUP)] },
    });
    await waitFor(() => {
      expect(screen.getByTestId("viaqmk-summary")).toHaveTextContent("43");
      expect(screen.getByTestId("viaqmk-summary")).toHaveTextContent("3");
      expect(screen.getByTestId("viaqmk-summary")).toHaveTextContent("5");
    });
    expect(saveBtn).not.toBeDisabled();

    // 切换预览层到 L2：确认展示可读短标签 RGB Tog / M0 且不露 FW_
    const previewTabs = screen.getByRole("tablist", { name: "预览层切换" });
    await user.click(within(previewTabs).getByRole("tab", { name: "L2" }));
    const previewGrid = screen.getByTestId("viaqmk-preview-grid");
    expect(previewGrid.textContent).toContain("RGB Tog");
    expect(previewGrid.textContent).toContain("M0");
    expect(previewGrid.textContent).not.toContain("FW_");

    // 点击保存
    await user.click(saveBtn);
    expect(onSave).toHaveBeenCalledTimes(1);
    const savedLayout = onSave.mock.calls[0]![0] as KeyboardLayout;
    expect(savedLayout.keys).toHaveLength(43);
    expect(savedLayout.layers).toHaveLength(3);
    expect(savedLayout.viaMeta?.vendorProductId).toBe(2863311578);
  });

  it("re-imports VIA backup in edit mode while preserving manualMappings, stable ids, and viaMeta, and blocks VID/PID mismatch", async () => {
    const user = userEvent.setup();
    const initial = importViaLayoutPair(NY43_DEF, NY43_BACKUP).layout;
    const editingWithManual: KeyboardLayout = {
      ...initial,
      manualMappings: [
        {
          code: "Help",
          triggers: [{ keyId: "3,5", kind: "tt" }],
          targetKeyId: "0,1",
          layerIndex: 1,
        },
      ],
    };

    const onSave = vi.fn();
    render(
      <KleImportModal
        editingLayout={editingWithManual}
        onSaveLayout={onSave}
        onClose={vi.fn()}
      />,
    );

    // 默认折叠
    expect(screen.queryByTestId("reimport-backup-panel")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("toggle-reimport-backup-btn"));
    expect(screen.getByTestId("reimport-backup-panel")).toBeInTheDocument();

    const fileInput = screen.getByTestId("reimport-backup-file-input") as HTMLInputElement;

    // VID/PID 失配直接拦截
    fireEvent.change(fileInput, {
      target: {
        files: [makeJsonFile("wrong.layout.json", { ...NY43_BACKUP, vendorProductId: 0xdeadbeef })],
      },
    });
    await waitFor(() => {
      expect(screen.getByTestId("reimport-error")).toHaveTextContent("VID/PID 不匹配");
    });

    // 上传修改后的匹配备份（将 0,1 从 KC_Q 改为 KC_A）
    const modifiedBackup = structuredClone(NY43_BACKUP);
    modifiedBackup.layers[0]![1] = "KC_A";
    fireEvent.change(fileInput, {
      target: { files: [makeJsonFile("ny_43_v2.layout.json", modifiedBackup)] },
    });

    await waitFor(() => {
      expect(screen.getByTestId("reimport-summary")).toHaveTextContent("3 层");
    });
    await user.click(screen.getByTestId("reimport-apply-btn"));
    expect(screen.getByTestId("reimport-applied-notice")).toBeInTheDocument();

    await user.click(screen.getByTestId("layout-import-save-btn"));
    expect(onSave).toHaveBeenCalledTimes(1);
    const updated = onSave.mock.calls[0]![0] as KeyboardLayout;
    expect(updated.id).toBe(editingWithManual.id);
    expect(updated.keys.find((k) => k.id === "0,1")?.code).toBe("KeyA");
    expect(updated.manualMappings).toEqual(editingWithManual.manualMappings);
    expect(updated.viaMeta).toEqual(editingWithManual.viaMeta);
  });

  it("requires explicit alignment confirmation for matrix-less KLE re-import and rejects key count mismatch", async () => {
    const user = userEvent.setup();
    const defLayout = parseViaDefinitionJson(NY43_DEF).layout;
    const pureKle43: KeyboardLayout = {
      ...defLayout,
      viaMeta: undefined,
      keys: defLayout.keys.map(({ matrix: _m, ...rest }) => rest),
    };

    const onSave = vi.fn();
    render(
      <KleImportModal
        editingLayout={pureKle43}
        onSaveLayout={onSave}
        onClose={vi.fn()}
      />,
    );

    await user.click(screen.getByTestId("toggle-reimport-backup-btn"));
    const fileInput = screen.getByTestId("reimport-backup-file-input") as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [makeJsonFile("ny_43.layout.json", NY43_BACKUP)] },
    });

    // 返回 needs-confirmation，展示对齐预览提示与确认按钮
    await waitFor(() => {
      expect(screen.getByTestId("reimport-alignment-preview")).toBeInTheDocument();
    });
    await user.click(screen.getByTestId("reimport-confirm-align-btn"));
    expect(screen.getByTestId("reimport-applied-notice")).toBeInTheDocument();

    await user.click(screen.getByTestId("layout-import-save-btn"));
    expect(onSave).toHaveBeenCalledTimes(1);
    const updated = onSave.mock.calls[0]![0] as KeyboardLayout;
    expect(updated.layers).toHaveLength(3);
  });

  it("preserves unknown top-level and per-key fields through KleImportModal edit-and-save round-trip", async () => {
    const user = userEvent.setup();
    const baseLayout = parseViaDefinitionJson(NY43_DEF).layout;
    const editingWithExtra = {
      ...baseLayout,
      meta: { vendor: "NY", rev: "v2", customFlag: true },
      futureLayers: [{ index: 9, note: "keep-me" }],
      keys: baseLayout.keys.map((k, idx) =>
        idx === 0
          ? ({ ...k, matrix: [0, 0] as const, keyExtra: "keep-key-extra" } as KeyboardLayout["keys"][number])
          : k,
      ),
    } as KeyboardLayout;

    const onSave = vi.fn();
    render(
      <KleImportModal
        editingLayout={editingWithExtra}
        onSaveLayout={onSave}
        onClose={vi.fn()}
      />,
    );

    const nameInput = screen.getByLabelText("配列名称");
    await user.clear(nameInput);
    await user.type(nameInput, "NY43 Renamed");
    await user.click(screen.getByTestId("layout-import-save-btn"));

    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0]![0] as unknown as Record<string, unknown>;
    expect(saved.name).toBe("NY43 Renamed");
    expect(saved.meta).toEqual({ vendor: "NY", rev: "v2", customFlag: true });
    expect(saved.futureLayers).toEqual([{ index: 9, note: "keep-me" }]);
    const savedKeys = saved.keys as Array<Record<string, unknown>>;
    expect(savedKeys[0]?.keyExtra).toBe("keep-key-extra");
  });

  it("allows replacing KLE source JSON in edit mode while preserving layout id and name", async () => {
    const user = userEvent.setup();
    const editingLayout: KeyboardLayout = {
      id: "custom-numpad",
      name: "我的小键盘",
      width: 4,
      height: 2,
      keys: [
        { code: "NumLock", label: "Num", x: 0, y: 0, w: 1, h: 1 },
        { code: "Decal_2", label: "", x: 1, y: 0, w: 3, h: 2, d: true },
      ],
    };

    const onSave = vi.fn();
    render(
      <KleImportModal
        editingLayout={editingLayout}
        onSaveLayout={onSave}
        onClose={vi.fn()}
      />,
    );

    await user.click(screen.getByTestId("toggle-edit-kle-source-btn"));
    const textarea = screen.getByTestId("edit-kle-source-textarea");
    fireEvent.change(textarea, {
      target: {
        value: '[["Num","/","*","-"],["7\\nHome","8\\n↑","9\\nPgUp"]]',
      },
    });

    await user.click(screen.getByTestId("layout-import-save-btn"));
    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0]![0] as KeyboardLayout;
    expect(saved.id).toBe("custom-numpad");
    expect(saved.name).toBe("我的小键盘");
    expect(saved.keys).toHaveLength(7);
    expect(saved.keys.map((k) => k.code)).toContain("NumpadMultiply");
    expect(saved.keys.map((k) => k.code)).toContain("Digit7");
  });

  it("auto-routes VIA definition JSON pasted or uploaded on the KLE tab into VIA/QMK tab (including UTF-16LE encoded file)", async () => {
    const onSave = vi.fn();
    render(<KleImportModal onSaveLayout={onSave} onClose={vi.fn()} />);

    // 1) 在默认 KLE 标签页上传 UTF-16LE BOM 编码的 VIA 定义文件
    const defText = JSON.stringify(NY43_DEF);
    const utf16Bytes = new Uint8Array(2 + defText.length * 2);
    utf16Bytes[0] = 0xff;
    utf16Bytes[1] = 0xfe;
    for (let i = 0; i < defText.length; i += 1) {
      const code = defText.charCodeAt(i);
      utf16Bytes[2 + i * 2] = code & 0xff;
      utf16Bytes[2 + i * 2 + 1] = (code >>> 8) & 0xff;
    }
    const file = new File([utf16Bytes], "ny43-utf16.json", {
      type: "application/json",
    });
    Object.defineProperty(file, "arrayBuffer", {
      value: async () => utf16Bytes.buffer,
    });

    const kleFileInput = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    expect(kleFileInput).not.toBeNull();
    fireEvent.change(kleFileInput, { target: { files: [file] } });

    // 自动切换至 VIA / QMK 多层标签页并识别定义文件，提示补齐键位备份
    expect(await screen.findByTestId("viaqmk-import-panel")).toBeInTheDocument();
    expect(screen.getByTestId("viaqmk-pair-hint")).toHaveTextContent(
      "已识别键盘定义",
    );
  });
});
