import { sanitizeAppFileName } from "./filename.js";
import { buildLayoutKeyIdIndex, ensureLayoutKeyIds } from "./layoutLayers.js";
import {
  MODIFIER_ORDER,
  type KeyboardLayout,
  type KeyboardLayoutLayer,
  type KeyDef,
  type LayerKeyAction,
  type LayerSwitchKind,
  type Modifier,
  type StandardModifier,
  type ViaLayoutMeta,
} from "./types.js";

export type ViaQmkErrorCode =
  | "INVALID_JSON"
  | "INVALID_FORMAT"
  | "MISSING_PAIR_FILE"
  | "VID_PID_MISMATCH"
  | "KEY_COUNT_MISMATCH"
  | "LAYOUT_NOT_FOUND";

export class ViaQmkParseError extends Error {
  readonly code: ViaQmkErrorCode;

  constructor(code: ViaQmkErrorCode, message: string) {
    super(message);
    this.name = "ViaQmkParseError";
    this.code = code;
  }
}

export interface ViaLayoutOptionDef {
  readonly index: number;
  readonly name: string;
  readonly choices: readonly string[];
}

export interface ViaCustomKeycodeDef {
  readonly name?: string;
  readonly shortName?: string;
}

export interface ParsedViaDefinition {
  readonly layout: KeyboardLayout;
  readonly matrix: { readonly rows: number; readonly cols: number };
  readonly viaMeta: ViaLayoutMeta;
  readonly layoutOptions: readonly ViaLayoutOptionDef[];
  readonly customKeycodes?: readonly ViaCustomKeycodeDef[];
}

export interface AlignmentPreviewItem {
  readonly keyId: string;
  readonly physicalIndex: number;
  readonly previousLabel: string;
  readonly nextCode: string;
  readonly nextLabel: string;
  readonly rawToken: string;
}

export interface ApplyBackupResult {
  readonly status: "applied" | "needs-confirmation";
  readonly layout: KeyboardLayout;
  readonly layerCount: number;
  readonly skippedEmptySlots: number;
  readonly alignmentMode: "matrix" | "qmk-order" | "sequential-fallback";
  readonly alignmentPreview: readonly AlignmentPreviewItem[];
  readonly firmwareFallbackCount: number;
}

export interface ParsedQmkInfo {
  readonly layout: KeyboardLayout;
  readonly selectedLayoutName: string;
  readonly availableLayoutNames: readonly string[];
  readonly keyboardName: string;
}

interface StandardKeyEntry {
  readonly code: string;
  readonly label: string;
  readonly modifier?: Modifier;
}

const QMK_STANDARD_KEYMAP: Readonly<Record<string, StandardKeyEntry>> = {
  // 字母 A-Z
  A: { code: "KeyA", label: "A" },
  B: { code: "KeyB", label: "B" },
  C: { code: "KeyC", label: "C" },
  D: { code: "KeyD", label: "D" },
  E: { code: "KeyE", label: "E" },
  F: { code: "KeyF", label: "F" },
  G: { code: "KeyG", label: "G" },
  H: { code: "KeyH", label: "H" },
  I: { code: "KeyI", label: "I" },
  J: { code: "KeyJ", label: "J" },
  K: { code: "KeyK", label: "K" },
  L: { code: "KeyL", label: "L" },
  M: { code: "KeyM", label: "M" },
  N: { code: "KeyN", label: "N" },
  O: { code: "KeyO", label: "O" },
  P: { code: "KeyP", label: "P" },
  Q: { code: "KeyQ", label: "Q" },
  R: { code: "KeyR", label: "R" },
  S: { code: "KeyS", label: "S" },
  T: { code: "KeyT", label: "T" },
  U: { code: "KeyU", label: "U" },
  V: { code: "KeyV", label: "V" },
  W: { code: "KeyW", label: "W" },
  X: { code: "KeyX", label: "X" },
  Y: { code: "KeyY", label: "Y" },
  Z: { code: "KeyZ", label: "Z" },
  // 数字 0-9
  "0": { code: "Digit0", label: "0" },
  "1": { code: "Digit1", label: "1" },
  "2": { code: "Digit2", label: "2" },
  "3": { code: "Digit3", label: "3" },
  "4": { code: "Digit4", label: "4" },
  "5": { code: "Digit5", label: "5" },
  "6": { code: "Digit6", label: "6" },
  "7": { code: "Digit7", label: "7" },
  "8": { code: "Digit8", label: "8" },
  "9": { code: "Digit9", label: "9" },
  // F1-F24
  F1: { code: "F1", label: "F1" },
  F2: { code: "F2", label: "F2" },
  F3: { code: "F3", label: "F3" },
  F4: { code: "F4", label: "F4" },
  F5: { code: "F5", label: "F5" },
  F6: { code: "F6", label: "F6" },
  F7: { code: "F7", label: "F7" },
  F8: { code: "F8", label: "F8" },
  F9: { code: "F9", label: "F9" },
  F10: { code: "F10", label: "F10" },
  F11: { code: "F11", label: "F11" },
  F12: { code: "F12", label: "F12" },
  F13: { code: "F13", label: "F13" },
  F14: { code: "F14", label: "F14" },
  F15: { code: "F15", label: "F15" },
  F16: { code: "F16", label: "F16" },
  F17: { code: "F17", label: "F17" },
  F18: { code: "F18", label: "F18" },
  F19: { code: "F19", label: "F19" },
  F20: { code: "F20", label: "F20" },
  F21: { code: "F21", label: "F21" },
  F22: { code: "F22", label: "F22" },
  F23: { code: "F23", label: "F23" },
  F24: { code: "F24", label: "F24" },
  // 控制 / 编辑 / 符号
  ESC: { code: "Escape", label: "Esc" },
  ESCAPE: { code: "Escape", label: "Esc" },
  ENT: { code: "Enter", label: "Enter" },
  ENTER: { code: "Enter", label: "Enter" },
  BSPC: { code: "Backspace", label: "Backspace" },
  BSPACE: { code: "Backspace", label: "Backspace" },
  TAB: { code: "Tab", label: "Tab" },
  SPC: { code: "Space", label: "Space" },
  SPACE: { code: "Space", label: "Space" },
  MINS: { code: "Minus", label: "-" },
  MINUS: { code: "Minus", label: "-" },
  EQL: { code: "Equal", label: "=" },
  EQUAL: { code: "Equal", label: "=" },
  LBRC: { code: "BracketLeft", label: "[" },
  LBRACKET: { code: "BracketLeft", label: "[" },
  RBRC: { code: "BracketRight", label: "]" },
  RBRACKET: { code: "BracketRight", label: "]" },
  BSLS: { code: "Backslash", label: "\\" },
  BSLASH: { code: "Backslash", label: "\\" },
  NUHS: { code: "Backslash", label: "\\" },
  NUBS: { code: "IntlBackslash", label: "\\" },
  SCLN: { code: "Semicolon", label: ";" },
  SCOLON: { code: "Semicolon", label: ";" },
  QUOT: { code: "Quote", label: "'" },
  QUOTE: { code: "Quote", label: "'" },
  GRV: { code: "Backquote", label: "`" },
  GRAVE: { code: "Backquote", label: "`" },
  COMM: { code: "Comma", label: "," },
  COMMA: { code: "Comma", label: "," },
  DOT: { code: "Period", label: "." },
  SLSH: { code: "Slash", label: "/" },
  SLASH: { code: "Slash", label: "/" },
  CAPS: { code: "CapsLock", label: "Caps" },
  CAPSLOCK: { code: "CapsLock", label: "Caps" },
  CLCK: { code: "CapsLock", label: "Caps" },
  PSCR: { code: "PrintScreen", label: "PrtSc" },
  PSCREEN: { code: "PrintScreen", label: "PrtSc" },
  SLCK: { code: "ScrollLock", label: "ScrLk" },
  SCRL: { code: "ScrollLock", label: "ScrLk" },
  PAUS: { code: "Pause", label: "Pause" },
  PAUSE: { code: "Pause", label: "Pause" },
  INS: { code: "Insert", label: "Ins" },
  INSERT: { code: "Insert", label: "Ins" },
  HOME: { code: "Home", label: "Home" },
  PGUP: { code: "PageUp", label: "PgUp" },
  DEL: { code: "Delete", label: "Del" },
  DELETE: { code: "Delete", label: "Del" },
  END: { code: "End", label: "End" },
  PGDN: { code: "PageDown", label: "PgDn" },
  RGHT: { code: "ArrowRight", label: "→" },
  RIGHT: { code: "ArrowRight", label: "→" },
  LEFT: { code: "ArrowLeft", label: "←" },
  DOWN: { code: "ArrowDown", label: "↓" },
  UP: { code: "ArrowUp", label: "↑" },
  APP: { code: "ContextMenu", label: "Menu" },
  MENU: { code: "ContextMenu", label: "Menu" },
  // 小键盘
  NLCK: { code: "NumLock", label: "Num" },
  NUM: { code: "NumLock", label: "Num" },
  PSLS: { code: "NumpadDivide", label: "Num /" },
  PAST: { code: "NumpadMultiply", label: "Num *" },
  PMNS: { code: "NumpadSubtract", label: "Num -" },
  PPLS: { code: "NumpadAdd", label: "Num +" },
  PENT: { code: "NumpadEnter", label: "Num Ent" },
  P1: { code: "Numpad1", label: "Num 1" },
  P2: { code: "Numpad2", label: "Num 2" },
  P3: { code: "Numpad3", label: "Num 3" },
  P4: { code: "Numpad4", label: "Num 4" },
  P5: { code: "Numpad5", label: "Num 5" },
  P6: { code: "Numpad6", label: "Num 6" },
  P7: { code: "Numpad7", label: "Num 7" },
  P8: { code: "Numpad8", label: "Num 8" },
  P9: { code: "Numpad9", label: "Num 9" },
  P0: { code: "Numpad0", label: "Num 0" },
  PDOT: { code: "NumpadDecimal", label: "Num ." },
  PEQL: { code: "NumpadEqual", label: "Num =" },
  PCMM: { code: "NumpadComma", label: "Num ," },
  // 修饰键（左右区分 code，均归入同族 Modifier）
  LCTL: { code: "ControlLeft", label: "Ctrl", modifier: "Ctrl" },
  LCTRL: { code: "ControlLeft", label: "Ctrl", modifier: "Ctrl" },
  RCTL: { code: "ControlRight", label: "RCtrl", modifier: "Ctrl" },
  RCTRL: { code: "ControlRight", label: "RCtrl", modifier: "Ctrl" },
  LSFT: { code: "ShiftLeft", label: "Shift", modifier: "Shift" },
  LSHIFT: { code: "ShiftLeft", label: "Shift", modifier: "Shift" },
  RSFT: { code: "ShiftRight", label: "RShift", modifier: "Shift" },
  RSHIFT: { code: "ShiftRight", label: "RShift", modifier: "Shift" },
  LALT: { code: "AltLeft", label: "Alt", modifier: "Alt" },
  RALT: { code: "AltRight", label: "RAlt", modifier: "Alt" },
  ALGR: { code: "AltRight", label: "AltGr", modifier: "Alt" },
  LGUI: { code: "MetaLeft", label: "Win", modifier: "Meta" },
  LCMD: { code: "MetaLeft", label: "Cmd", modifier: "Meta" },
  LWIN: { code: "MetaLeft", label: "Win", modifier: "Meta" },
  RGUI: { code: "MetaRight", label: "RWin", modifier: "Meta" },
  RCMD: { code: "MetaRight", label: "RCmd", modifier: "Meta" },
  RWIN: { code: "MetaRight", label: "RWin", modifier: "Meta" },
  // 媒体 / 亮度 / 剪贴板 / 系统
  MUTE: { code: "AudioVolumeMute", label: "Mute" },
  VOLU: { code: "AudioVolumeUp", label: "Vol+" },
  VOLD: { code: "AudioVolumeDown", label: "Vol-" },
  MPLY: { code: "MediaPlayPause", label: "Play" },
  MSTP: { code: "MediaStop", label: "Stop" },
  MNXT: { code: "MediaTrackNext", label: "Next" },
  MPRV: { code: "MediaTrackPrevious", label: "Prev" },
  BRIU: { code: "BrightnessUp", label: "Bri+" },
  BRID: { code: "BrightnessDown", label: "Bri-" },
  CUT: { code: "Cut", label: "Cut" },
  COPY: { code: "Copy", label: "Copy" },
  PASTE: { code: "Paste", label: "Paste" },
  PSTE: { code: "Paste", label: "Paste" },
  UNDO: { code: "Undo", label: "Undo" },
  FIND: { code: "Find", label: "Find" },
  HELP: { code: "Help", label: "Help" },
  CALC: { code: "LaunchApp2", label: "Calc" },
  MAIL: { code: "LaunchMail", label: "Mail" },
  PWR: { code: "Power", label: "Power" },
  SLEP: { code: "Sleep", label: "Sleep" },
  WAKE: { code: "WakeUp", label: "Wake" },
};

const FIRMWARE_FRIENDLY_LABELS: Readonly<Record<string, string>> = {
  // RGB Matrix / Underglow
  RM_TOGG: "RGB Tog",
  RM_NEXT: "RGB Mod+",
  RM_PREV: "RGB Mod-",
  RM_HUEU: "RGB Hue+",
  RM_HUED: "RGB Hue-",
  RM_SATU: "RGB Sat+",
  RM_SATD: "RGB Sat-",
  RM_VALU: "RGB Bri+",
  RM_VALD: "RGB Bri-",
  RM_SPDU: "RGB Spd+",
  RM_SPDD: "RGB Spd-",
  RGB_TOG: "RGB Tog",
  RGB_MOD: "RGB Mod+",
  RGB_RMOD: "RGB Mod-",
  RGB_HUI: "RGB Hue+",
  RGB_HUD: "RGB Hue-",
  RGB_SAI: "RGB Sat+",
  RGB_SAD: "RGB Sat-",
  RGB_VAI: "RGB Bri+",
  RGB_VAD: "RGB Bri-",
  RGB_SPI: "RGB Spd+",
  RGB_SPD: "RGB Spd-",
  // 系统 / 固件魔术键
  RESET: "Boot",
  QK_BOOT: "Boot",
  QK_BOOTLOADER: "Boot",
  QK_REBOOT: "Reboot",
  QK_CLEAR_EEPROM: "EE Clear",
  EE_CLR: "EE Clear",
  DB_TOGG: "Debug",
  MAGIC_TOGGLE_NKRO: "NKRO",
  NK_TOGG: "NKRO",
  NK_ON: "NKRO On",
  NK_OFF: "NKRO Off",
};

export interface ParsedFirmwareAction {
  readonly action: LayerKeyAction;
  readonly modifier?: Modifier;
  readonly isFirmwareFallback: boolean;
}

/**
 * 安全剥离字符串外部的 `//` 行注释、`/* *\/` 块注释与对象/数组末尾尾逗号，
 * 兼容国产键盘厂商手改的 VIA/QMK JSON 文件。
 */
function stripJsonCommentsAndTrailingCommas(text: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    const next = text[i + 1];
    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < text.length && text[i] !== "\n") i += 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i + 1 < text.length && !(text[i] === "*" && text[i + 1] === "/")) {
        i += 1;
      }
      i += 2;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}

/**
 * 宽松 JSON 解析（自动去除 UTF-8 BOM、注释与尾逗号），供核心解析器与 UI 格式探测共用。
 */
export function parseRelaxedJson(raw: string): unknown {
  const trimmed = raw.replace(/^\uFEFF/, "").trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    return JSON.parse(stripJsonCommentsAndTrailingCommas(trimmed));
  }
}

function parseJsonInput(raw: string | unknown, label: string): unknown {
  if (typeof raw !== "string") return raw;
  const trimmed = raw.replace(/^\uFEFF/, "").trim();
  if (!trimmed) {
    throw new ViaQmkParseError("INVALID_JSON", `${label} 内容为空`);
  }
  try {
    return parseRelaxedJson(trimmed);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new ViaQmkParseError("INVALID_JSON", `${label} JSON 解析失败：${detail}`);
  }
}

function parseHexOrNumber(val: unknown): number | undefined {
  if (typeof val === "number" && Number.isInteger(val) && val >= 0) {
    return val;
  }
  if (typeof val === "string") {
    const s = val.trim();
    if (/^0x[0-9a-f]+$/i.test(s)) {
      return Number.parseInt(s, 16);
    }
    if (/^\d+$/.test(s)) {
      return Number.parseInt(s, 10);
    }
  }
  return undefined;
}

function formatHex16(n: number): string {
  return `0x${(n & 0xffff).toString(16).toUpperCase().padStart(4, "0")}`;
}

export function formatVendorProductIdHex(vpid: number): string {
  const vid = (vpid >>> 16) & 0xffff;
  const pid = vpid & 0xffff;
  return `${formatHex16(vid)}:${formatHex16(pid)}`;
}

function sanitizeFirmwareCode(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `FW_${cleaned || "UNKNOWN"}`;
}

function formatFallbackLabel(
  raw: string,
  customKeycodes?: readonly ViaCustomKeycodeDef[],
): string {
  const trimmed = raw.trim();
  const upper = trimmed.toUpperCase();
  const known = FIRMWARE_FRIENDLY_LABELS[upper];
  if (known) return known;

  // MACRO(0) / M0 / QK_MACRO_0
  const macroMatch = upper.match(/^(?:MACRO|QK_MACRO)\s*\(\s*(\d+)\s*\)$/) ??
    upper.match(/^QK_MACRO_(\d+)$/);
  if (macroMatch) {
    return `M${macroMatch[1]}`;
  }

  // CUSTOM(n) / USER(n) / QK_KB_n：若 VIA 定义提供了 customKeycodes，优先取其 name / shortName
  const customMatch =
    upper.match(/^(?:CUSTOM|USER)\s*\(\s*(\d+)\s*\)$/) ??
    upper.match(/^QK_(?:KB|USER)_(\d+)$/);
  if (customMatch) {
    const idx = Number.parseInt(customMatch[1]!, 10);
    const customDef = customKeycodes?.[idx];
    const friendly = customDef?.name?.trim() || customDef?.shortName?.trim();
    if (friendly) {
      return friendly;
    }
    return `K${customMatch[1]}`;
  }

  // 保留完整语义文本，不再按 10 字符随机切断
  const stripped = trimmed.replace(/^(?:QK_|KC_|MAGIC_)/i, "").replace(/_/g, " ").trim();
  return stripped || "Key";
}

/**
 * QMK / ZMK 修饰键包装宏 -> 标准修饰键集合。
 * 支持任意层级嵌套（如 LCTL(LSFT(KC_Z))、LC(LS(Z))）与组合宏（MEH / HYPR / C_S_A / LCA 等）。
 */
const MODIFIER_WRAPPER_MAP: Readonly<Record<string, readonly StandardModifier[]>> = {
  // QMK 单修饰（含左右与别名）
  LCTL: ["Ctrl"],
  RCTL: ["Ctrl"],
  C: ["Ctrl"],
  LSFT: ["Shift"],
  RSFT: ["Shift"],
  S: ["Shift"],
  LALT: ["Alt"],
  RALT: ["Alt"],
  LOPT: ["Alt"],
  ROPT: ["Alt"],
  ALGR: ["Alt"],
  A: ["Alt"],
  LGUI: ["Meta"],
  RGUI: ["Meta"],
  LCMD: ["Meta"],
  RCMD: ["Meta"],
  LWIN: ["Meta"],
  RWIN: ["Meta"],
  G: ["Meta"],
  // ZMK 修饰包装
  LC: ["Ctrl"],
  RC: ["Ctrl"],
  LS: ["Shift"],
  RS: ["Shift"],
  LA: ["Alt"],
  RA: ["Alt"],
  LG: ["Meta"],
  RG: ["Meta"],
  // QMK 组合修饰宏
  LCS: ["Ctrl", "Shift"],
  C_S: ["Ctrl", "Shift"],
  RCS: ["Ctrl", "Shift"],
  LCA: ["Ctrl", "Alt"],
  RCA: ["Ctrl", "Alt"],
  LSA: ["Shift", "Alt"],
  RSA: ["Shift", "Alt"],
  LCG: ["Ctrl", "Meta"],
  RCG: ["Ctrl", "Meta"],
  LSG: ["Shift", "Meta"],
  RSG: ["Shift", "Meta"],
  SGUI: ["Shift", "Meta"],
  SCMD: ["Shift", "Meta"],
  SWIN: ["Shift", "Meta"],
  LAG: ["Alt", "Meta"],
  RAG: ["Alt", "Meta"],
  LCAG: ["Ctrl", "Alt", "Meta"],
  RCAG: ["Ctrl", "Alt", "Meta"],
  LCSG: ["Ctrl", "Shift", "Meta"],
  RCSG: ["Ctrl", "Shift", "Meta"],
  LSAG: ["Shift", "Alt", "Meta"],
  RSAG: ["Shift", "Alt", "Meta"],
  MEH: ["Ctrl", "Shift", "Alt"],
  C_S_A: ["Ctrl", "Shift", "Alt"],
  HYPR: ["Ctrl", "Shift", "Alt", "Meta"],
};

/**
 * USB HID Usage Page 0x07（QMK 基础键码 0x04–0xE7）查表，
 * 依据 QMK 0.19+ / VIA v2 & v3 标准 16 位键码低字节定义。
 */
const HID_USAGE_TO_QMK_BODY: Readonly<Record<number, string>> = {
  0x04: "A", 0x05: "B", 0x06: "C", 0x07: "D", 0x08: "E", 0x09: "F",
  0x0a: "G", 0x0b: "H", 0x0c: "I", 0x0d: "J", 0x0e: "K", 0x0f: "L",
  0x10: "M", 0x11: "N", 0x12: "O", 0x13: "P", 0x14: "Q", 0x15: "R",
  0x16: "S", 0x17: "T", 0x18: "U", 0x19: "V", 0x1a: "W", 0x1b: "X",
  0x1c: "Y", 0x1d: "Z",
  0x1e: "1", 0x1f: "2", 0x20: "3", 0x21: "4", 0x22: "5",
  0x23: "6", 0x24: "7", 0x25: "8", 0x26: "9", 0x27: "0",
  0x28: "ENT", 0x29: "ESC", 0x2a: "BSPC", 0x2b: "TAB", 0x2c: "SPC",
  0x2d: "MINS", 0x2e: "EQL", 0x2f: "LBRC", 0x30: "RBRC", 0x31: "BSLS",
  0x33: "SCLN", 0x34: "QUOT", 0x35: "GRV", 0x36: "COMM", 0x37: "DOT", 0x38: "SLSH",
  0x39: "CAPS",
  0x3a: "F1", 0x3b: "F2", 0x3c: "F3", 0x3d: "F4", 0x3e: "F5", 0x3f: "F6",
  0x40: "F7", 0x41: "F8", 0x42: "F9", 0x43: "F10", 0x44: "F11", 0x45: "F12",
  0x46: "PSCR", 0x47: "SCRL", 0x48: "PAUS",
  0x49: "INS", 0x4a: "HOME", 0x4b: "PGUP", 0x4c: "DEL", 0x4d: "END", 0x4e: "PGDN",
  0x4f: "RGHT", 0x50: "LEFT", 0x51: "DOWN", 0x52: "UP",
  0x53: "NUM", 0x54: "PSLS", 0x55: "PAST", 0x56: "PMNS", 0x57: "PPLS", 0x58: "PENT",
  0x59: "P1", 0x5a: "P2", 0x5b: "P3", 0x5c: "P4", 0x5d: "P5",
  0x5e: "P6", 0x5f: "P7", 0x60: "P8", 0x61: "P9", 0x62: "P0", 0x63: "PDOT",
  0x65: "APP",
  0x68: "F13", 0x69: "F14", 0x6a: "F15", 0x6b: "F16", 0x6c: "F17", 0x6d: "F18",
  0x6e: "F19", 0x6f: "F20", 0x70: "F21", 0x71: "F22", 0x72: "F23", 0x73: "F24",
  0xe0: "LCTL", 0xe1: "LSFT", 0xe2: "LALT", 0xe3: "LGUI",
  0xe4: "RCTL", 0xe5: "RSFT", 0xe6: "RALT", 0xe7: "RGUI",
};

function sortStandardModifiers(
  mods: Iterable<StandardModifier>,
): StandardModifier[] {
  const set = new Set<StandardModifier>(mods);
  return MODIFIER_ORDER.filter((m) => set.has(m));
}

function formatComboActionLabel(
  mods: readonly StandardModifier[],
  baseLabel: string,
): string {
  if (mods.length === 0) return baseLabel;
  return `${mods.join("+")}+${baseLabel}`;
}

/**
 * 解析外层单参包装调用，如 `LCTL(LSFT(KC_Z))` -> `{ fn: "LCTL", inner: "LSFT(KC_Z)" }`。
 * 仅当最外层括号严格匹配首尾且内部不含顶层逗号时命中。
 */
function unwrapSingleArgCall(token: string): { fn: string; inner: string } | null {
  const openIdx = token.indexOf("(");
  if (openIdx <= 0 || !token.endsWith(")")) return null;
  const fn = token.slice(0, openIdx).trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(fn)) return null;

  let depth = 0;
  for (let i = openIdx; i < token.length; i += 1) {
    const ch = token[i]!;
    if (ch === "(") {
      depth += 1;
    } else if (ch === ")") {
      depth -= 1;
      if (depth === 0 && i < token.length - 1) {
        return null;
      }
      if (depth < 0) return null;
    } else if (ch === "," && depth === 1) {
      return null;
    }
  }
  if (depth !== 0) return null;
  return { fn: fn.toUpperCase(), inner: token.slice(openIdx + 1, -1).trim() };
}

/**
 * 按 QMK 0.19+ / VIA v2 & v3 标准 16 位键码位布局解码十六进制/十进制数字键码：
 * - 0x0000: KC_NO (blocked)
 * - 0x0001: KC_TRNS (transparent)
 * - 0x0004–0x00E7: USB HID 基础键码
 * - 0x0100–0x1FFF: QMK Modified Basic Keycodes（bit8=Ctrl, bit9=Shift, bit10=Alt, bit11=Meta, bit12=Right-hand；低 8 位为 HID 基础键码）
 * - 其余区段（如 0x2000+ 的量子/宏/自定义键码在 QMK 0.18 与 0.19+ 之间存在区段差异）返回 null，交由上层标为 unrecognized。
 */
function decodeQmkNumericKeycode(
  num: number,
  rawToken: string,
): ParsedFirmwareAction | null {
  if (!Number.isInteger(num) || num < 0 || num > 0xffff) return null;
  if (num === 0x0000) {
    return { action: { blocked: true, rawToken }, isFirmwareFallback: false };
  }
  if (num === 0x0001) {
    return { action: { transparent: true, rawToken }, isFirmwareFallback: false };
  }
  if (num <= 0x00ff) {
    const body = HID_USAGE_TO_QMK_BODY[num];
    const std = body ? QMK_STANDARD_KEYMAP[body] : undefined;
    if (!std) return null;
    return {
      action: { code: std.code, label: std.label, rawToken },
      modifier: std.modifier,
      isFirmwareFallback: false,
    };
  }
  if (num >= 0x0100 && num <= 0x1fff) {
    const modBits = (num >> 8) & 0x1f;
    const basicCode = num & 0x00ff;
    const body = HID_USAGE_TO_QMK_BODY[basicCode];
    const std = body ? QMK_STANDARD_KEYMAP[body] : undefined;
    if (!std) return null;
    const modsList: StandardModifier[] = [];
    if (modBits & 0x01) modsList.push("Ctrl");
    if (modBits & 0x02) modsList.push("Shift");
    if (modBits & 0x04) modsList.push("Alt");
    if (modBits & 0x08) modsList.push("Meta");
    const mods = sortStandardModifiers(modsList);
    if (mods.length === 0) return null;
    return {
      action: {
        code: std.code,
        mods,
        label: formatComboActionLabel(mods, std.label),
        rawToken,
      },
      isFirmwareFallback: false,
    };
  }
  return null;
}

/**
 * 将单条 QMK / VIA / ZMK 键码字符串解析为统一 LayerKeyAction：
 * - KC_TRNS / _______ / &trans -> transparent
 * - KC_NO / XXXXXXX / &none -> blocked
 * - MO/TG/TO/TT/OSL/DF(n) -> layerSwitch
 * - LT(n, KC_xxx) -> 同时保留敲击键与 layerSwitch
 * - QMK / ZMK 修饰键包装（MEH / HYPR / LCTL / C_S_A / LC(LS(...)) 等任意嵌套） -> { code, mods, label, rawToken }
 * - VIA 十六进制 / 十进制 16 位数字键码（0x0000–0x1FFF） -> 按 QMK 位布局解码
 * - 标准键（含 KC_F13-KC_F24、左右修饰键、媒体/小键盘） -> KeyboardEvent.code
 * - 无法识别的宏/自定义/未知 QK_* 键码 -> 显式标记 unrecognized: true 并保留 rawToken，不强行降级为普通键
 */
export function parseFirmwareKeycodeToAction(
  rawToken: string,
  customKeycodes?: readonly ViaCustomKeycodeDef[],
): ParsedFirmwareAction {
  const originalToken = rawToken.trim();
  // 兼容 ZMK `&kp ...` / `&trans` / `&none` 前缀
  const token = originalToken.replace(/^&kp\s+/i, "").trim();
  const upper = token.toUpperCase();

  if (
    !token ||
    upper === "KC_NO" ||
    upper === "XXXXXXX" ||
    upper === "NO" ||
    upper === "&NONE"
  ) {
    return {
      action: { blocked: true },
      isFirmwareFallback: false,
    };
  }

  if (
    upper === "KC_TRNS" ||
    upper === "_______" ||
    upper === "TRNS" ||
    upper === "&TRANS"
  ) {
    return {
      action: { transparent: true },
      isFirmwareFallback: false,
    };
  }

  // VIA 十六进制或十进制数字键码（如 "0x0313"、"787"）
  if (/^0x[0-9a-f]+$/i.test(token) || /^\d+$/.test(token)) {
    const parsedNum = /^0x/i.test(token)
      ? Number.parseInt(token, 16)
      : Number.parseInt(token, 10);
    const decoded = decodeQmkNumericKeycode(parsedNum, originalToken);
    if (decoded) {
      return decoded;
    }
    return {
      action: {
        code: sanitizeFirmwareCode(originalToken),
        label: originalToken,
        unrecognized: true,
        rawToken: originalToken,
      },
      isFirmwareFallback: true,
    };
  }

  // QMK / ZMK 修饰键包装（支持任意嵌套，如 LCTL(LSFT(KC_Z))、MEH(KC_P)、LC(LS(Z))）
  const wrapped = unwrapSingleArgCall(token);
  if (wrapped && MODIFIER_WRAPPER_MAP[wrapped.fn]) {
    const collectedMods: StandardModifier[] = [...MODIFIER_WRAPPER_MAP[wrapped.fn]!];
    let innerToken = wrapped.inner;
    let depthGuard = 0;
    while (depthGuard < 8) {
      const nextWrapped = unwrapSingleArgCall(innerToken);
      if (!nextWrapped || !MODIFIER_WRAPPER_MAP[nextWrapped.fn]) break;
      collectedMods.push(...MODIFIER_WRAPPER_MAP[nextWrapped.fn]!);
      innerToken = nextWrapped.inner;
      depthGuard += 1;
    }
    const innerParsed = parseFirmwareKeycodeToAction(innerToken, customKeycodes);
    if (
      !innerParsed.isFirmwareFallback &&
      !innerParsed.action.unrecognized &&
      !innerParsed.action.blocked &&
      !innerParsed.action.transparent &&
      innerParsed.action.code
    ) {
      if (innerParsed.action.mods) {
        collectedMods.push(...innerParsed.action.mods);
      }
      const mods = sortStandardModifiers(collectedMods);
      const baseLabel = innerParsed.action.label ?? innerParsed.action.code;
      return {
        action: {
          code: innerParsed.action.code,
          mods,
          label: formatComboActionLabel(mods, baseLabel),
          rawToken: originalToken,
        },
        isFirmwareFallback: false,
      };
    }
    return {
      action: {
        code: sanitizeFirmwareCode(originalToken),
        label: formatFallbackLabel(originalToken, customKeycodes),
        unrecognized: true,
        rawToken: originalToken,
      },
      isFirmwareFallback: true,
    };
  }

  // LT(layer, KC_xxx)
  const ltMatch = token.match(/^LT\s*\(\s*(\d{1,2})\s*,\s*(.+)\)$/i);
  if (ltMatch) {
    const targetLayer = Number.parseInt(ltMatch[1]!, 10);
    const tapParsed = parseFirmwareKeycodeToAction(ltMatch[2]!, customKeycodes);
    const tapCode = tapParsed.action.code ?? `LT${targetLayer}`;
    const tapLabel = tapParsed.action.label ?? `LT(${targetLayer})`;
    return {
      action: {
        code: tapCode,
        ...(tapParsed.action.mods && tapParsed.action.mods.length > 0
          ? { mods: tapParsed.action.mods }
          : {}),
        label: tapLabel,
        layerSwitch: { kind: "lt", targetLayer },
        rawToken: originalToken,
      },
      modifier: tapParsed.modifier,
      isFirmwareFallback: tapParsed.isFirmwareFallback,
    };
  }

  // MO(n) / TG(n) / TO(n) / TT(n) / OSL(n) / DF(n)
  const swMatch =
    token.match(/^(MO|TG|TO|TT|OSL|DF)\s*\(\s*(\d{1,2})\s*\)$/i) ??
    token.match(/^(MO|TG|TO|TT|OSL|DF)(\d{1,2})$/i);
  if (swMatch) {
    const kind = swMatch[1]!.toLowerCase() as LayerSwitchKind;
    const prefix = swMatch[1]!.toUpperCase();
    const targetLayer = Number.parseInt(swMatch[2]!, 10);
    return {
      action: {
        code: `${prefix}${targetLayer}`,
        label: `${prefix}(${targetLayer})`,
        layerSwitch: { kind, targetLayer },
        rawToken: originalToken,
      },
      isFirmwareFallback: false,
    };
  }

  // KC_xxx 标准键码
  if (upper.startsWith("KC_")) {
    const body = upper.slice(3);
    const std = QMK_STANDARD_KEYMAP[body];
    if (std) {
      return {
        action: { code: std.code, label: std.label },
        modifier: std.modifier,
        isFirmwareFallback: false,
      };
    }
  } else {
    const directStd = QMK_STANDARD_KEYMAP[upper];
    if (directStd) {
      return {
        action: { code: directStd.code, label: directStd.label },
        modifier: directStd.modifier,
        isFirmwareFallback: false,
      };
    }
  }

  // 非标准固件/灯效/宏/未知 QK_* 键：标记为未识别并保留 rawToken，绝不强行降级成某个普通键
  return {
    action: {
      code: sanitizeFirmwareCode(originalToken),
      label: formatFallbackLabel(originalToken, customKeycodes),
      unrecognized: true,
      rawToken: originalToken,
    },
    isFirmwareFallback: true,
  };
}

/**
 * 检测旧版本导入的配列中是否存在历史 `FW_*` 占位键（例如旧版未能解析的 MEH / LCTL / 十六进制组合键）。
 * 用于在界面提示用户重新导入 VIA 备份以升级为完整组合键识别。
 */
export function countLegacyFirmwarePlaceholderKeys(
  layout: KeyboardLayout | undefined,
): number {
  if (!layout?.layers || layout.layers.length === 0) return 0;
  let count = 0;
  for (const layer of layout.layers) {
    for (const action of Object.values(layer.keys)) {
      if (
        action &&
        !action.blocked &&
        !action.transparent &&
        !action.unrecognized &&
        typeof action.code === "string" &&
        action.code.startsWith("FW_")
      ) {
        count += 1;
      }
    }
  }
  return count;
}

function parseViaLayoutOptions(rawLabels: unknown): ViaLayoutOptionDef[] {
  if (!Array.isArray(rawLabels)) return [];
  const options: ViaLayoutOptionDef[] = [];
  for (let i = 0; i < rawLabels.length; i += 1) {
    const item = rawLabels[i];
    if (typeof item === "string" && item.trim()) {
      options.push({ index: i, name: item.trim(), choices: ["Default", "Alt"] });
    } else if (Array.isArray(item) && item.length >= 2 && typeof item[0] === "string") {
      options.push({
        index: i,
        name: item[0].trim(),
        choices: item.slice(1).map((c) => String(c)),
      });
    }
  }
  return options;
}

function computeBounds(keys: readonly KeyDef[]): { width: number; height: number } {
  let maxX = 0;
  let maxY = 0;
  for (const k of keys) {
    const right = Math.max(k.x + k.w, k.x2 !== undefined && k.w2 !== undefined ? k.x + k.x2 + k.w2 : 0);
    const bottom = Math.max(k.y + k.h, k.y2 !== undefined && k.h2 !== undefined ? k.y + k.y2 + k.h2 : 0);
    if (right > maxX) maxX = right;
    if (bottom > maxY) maxY = bottom;
  }
  return {
    width: Number(maxX.toFixed(4)),
    height: Number(maxY.toFixed(4)),
  };
}

/**
 * 解析 VIA 键盘定义文件（含 matrix 与 layouts.keymap）：
 * - 提取每个物理键的几何坐标与 "row,col" 矩阵坐标，生成带稳定 id ("row,col") 的 KeyboardLayout；
 * - 若包含 layouts.labels 可选物理配列（如分裂空格/ISO 回车），默认取各选项第 0 项并剔除未选中的重叠备选键。
 */
export function parseViaDefinitionJson(
  rawJson: string | unknown,
  options: { readonly layoutChoices?: Readonly<Record<number, number>> } = {},
): ParsedViaDefinition {
  const obj = parseJsonInput(rawJson, "VIA 键盘定义");
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    throw new ViaQmkParseError("INVALID_FORMAT", "VIA 定义文件必须是 JSON 对象");
  }
  const rec = obj as Record<string, unknown>;
  const rawMatrix = rec["matrix"];
  const rawLayouts = rec["layouts"];
  if (
    !rawMatrix ||
    typeof rawMatrix !== "object" ||
    Array.isArray(rawMatrix) ||
    !rawLayouts ||
    typeof rawLayouts !== "object" ||
    Array.isArray(rawLayouts)
  ) {
    throw new ViaQmkParseError(
      "INVALID_FORMAT",
      "VIA 定义文件缺少有效的 matrix 或 layouts 字段",
    );
  }

  const mRec = rawMatrix as Record<string, unknown>;
  const rows = typeof mRec["rows"] === "number" ? mRec["rows"] : NaN;
  const cols = typeof mRec["cols"] === "number" ? mRec["cols"] : NaN;
  if (!Number.isInteger(rows) || rows <= 0 || !Number.isInteger(cols) || cols <= 0) {
    throw new ViaQmkParseError("INVALID_FORMAT", "VIA 定义文件的 matrix.rows / cols 无效");
  }

  const layoutsRec = rawLayouts as Record<string, unknown>;
  const keymapRows = layoutsRec["keymap"];
  if (!Array.isArray(keymapRows) || keymapRows.length === 0) {
    throw new ViaQmkParseError("INVALID_FORMAT", "VIA 定义文件缺少 layouts.keymap 数组");
  }

  const layoutOptions = parseViaLayoutOptions(layoutsRec["labels"]);
  const choices = options.layoutChoices ?? {};

  const vidNum = parseHexOrNumber(rec["vendorId"]);
  const pidNum = parseHexOrNumber(rec["productId"]);
  const vendorProductId =
    vidNum !== undefined && pidNum !== undefined
      ? (((vidNum & 0xffff) << 16) | (pidNum & 0xffff)) >>> 0
      : undefined;

  const viaMeta: ViaLayoutMeta = {
    ...(typeof rec["vendorId"] === "string" && rec["vendorId"].trim()
      ? { vendorId: rec["vendorId"].trim() }
      : {}),
    ...(typeof rec["productId"] === "string" && rec["productId"].trim()
      ? { productId: rec["productId"].trim() }
      : {}),
    ...(vendorProductId !== undefined ? { vendorProductId } : {}),
    matrix: { rows, cols },
  };

  let rotationAngle = 0;
  let rotationX = 0;
  let rotationY = 0;
  let currentY = 0;
  const keys: KeyDef[] = [];
  const seenMatrixCounts = new Map<string, number>();

  for (let rIdx = 0; rIdx < keymapRows.length; rIdx += 1) {
    const row = keymapRows[rIdx];
    if (!Array.isArray(row)) continue;

    let currentX = rotationX;
    let w = 1;
    let h = 1;
    let x2: number | undefined;
    let y2: number | undefined;
    let w2: number | undefined;
    let h2: number | undefined;
    let decal = false;

    for (const item of row) {
      if (item && typeof item === "object" && !Array.isArray(item)) {
        const p = item as Record<string, unknown>;
        if (typeof p["r"] === "number" && Number.isFinite(p["r"])) rotationAngle = p["r"];
        if (typeof p["rx"] === "number" && Number.isFinite(p["rx"])) {
          rotationX = p["rx"];
          currentX = rotationX;
          currentY = rotationY;
        }
        if (typeof p["ry"] === "number" && Number.isFinite(p["ry"])) {
          rotationY = p["ry"];
          currentY = rotationY;
        }
        if (typeof p["x"] === "number" && Number.isFinite(p["x"])) currentX += p["x"];
        if (typeof p["y"] === "number" && Number.isFinite(p["y"])) currentY += p["y"];
        if (typeof p["w"] === "number" && Number.isFinite(p["w"]) && p["w"] > 0) w = p["w"];
        if (typeof p["h"] === "number" && Number.isFinite(p["h"]) && p["h"] > 0) h = p["h"];
        if (typeof p["x2"] === "number" && Number.isFinite(p["x2"])) x2 = p["x2"];
        if (typeof p["y2"] === "number" && Number.isFinite(p["y2"])) y2 = p["y2"];
        if (typeof p["w2"] === "number" && Number.isFinite(p["w2"]) && p["w2"] > 0) w2 = p["w2"];
        if (typeof p["h2"] === "number" && Number.isFinite(p["h2"]) && p["h2"] > 0) h2 = p["h2"];
        if (typeof p["d"] === "boolean") decal = p["d"];
        continue;
      }

      if (typeof item === "string") {
        const lines = item.split("\n");
        const topLeft = (lines[0] ?? "").trim();
        // VIA 可选布局标记通常位于第 4 槽（lines[3]）或末尾行形如 "optionIdx,choiceIdx"
        let optionPair: [number, number] | undefined;
        if (lines.length >= 4) {
          const optRaw = (lines[3] ?? "").trim();
          const mOpt = optRaw.match(/^(\d+)\s*,\s*(\d+)$/);
          if (mOpt) {
            optionPair = [
              Number.parseInt(mOpt[1]!, 10),
              Number.parseInt(mOpt[2]!, 10),
            ];
          }
        }

        const chosenVal = optionPair ? (choices[optionPair[0]] ?? 0) : undefined;
        const shouldInclude =
          !optionPair || optionPair[1] === chosenVal;

        if (shouldInclude) {
          const matMatch = topLeft.match(/^(\d+)\s*,\s*(\d+)$/);
          if (decal || !matMatch) {
            keys.push({
              id: `decal_${keys.length}`,
              code: `Decal_${keys.length + 1}`,
              label: topLeft,
              x: Number(currentX.toFixed(4)),
              y: Number(currentY.toFixed(4)),
              w: Number(w.toFixed(4)),
              h: Number(h.toFixed(4)),
              ...(x2 !== undefined ? { x2: Number(x2.toFixed(4)) } : {}),
              ...(y2 !== undefined ? { y2: Number(y2.toFixed(4)) } : {}),
              ...(w2 !== undefined ? { w2: Number(w2.toFixed(4)) } : {}),
              ...(h2 !== undefined ? { h2: Number(h2.toFixed(4)) } : {}),
              ...(rotationAngle !== 0
                ? {
                    r: Number(rotationAngle.toFixed(4)),
                    rx: Number(rotationX.toFixed(4)),
                    ry: Number(rotationY.toFixed(4)),
                  }
                : {}),
              d: true,
            });
          } else {
            const mRow = Number.parseInt(matMatch[1]!, 10);
            const mCol = Number.parseInt(matMatch[2]!, 10);
            if (mRow >= rows || mCol >= cols) {
              throw new ViaQmkParseError(
                "INVALID_FORMAT",
                `VIA 定义中存在越界矩阵坐标 (${mRow},${mCol})，超出 ${rows}×${cols}`,
              );
            }
            const baseId = `${mRow},${mCol}`;
            const count = (seenMatrixCounts.get(baseId) ?? 0) + 1;
            seenMatrixCounts.set(baseId, count);
            // 兼容真实键盘中共享同一矩阵坐标的物理并联键（如 AEK ISO 60 底部选项）：保留 matrix，自动派生唯一 id
            const id = count === 1 ? baseId : `${baseId}#${count}`;
            keys.push({
              id,
              matrix: [mRow, mCol],
              code: id,
              label: id,
              x: Number(currentX.toFixed(4)),
              y: Number(currentY.toFixed(4)),
              w: Number(w.toFixed(4)),
              h: Number(h.toFixed(4)),
              ...(x2 !== undefined ? { x2: Number(x2.toFixed(4)) } : {}),
              ...(y2 !== undefined ? { y2: Number(y2.toFixed(4)) } : {}),
              ...(w2 !== undefined ? { w2: Number(w2.toFixed(4)) } : {}),
              ...(h2 !== undefined ? { h2: Number(h2.toFixed(4)) } : {}),
              ...(rotationAngle !== 0
                ? {
                    r: Number(rotationAngle.toFixed(4)),
                    rx: Number(rotationX.toFixed(4)),
                    ry: Number(rotationY.toFixed(4)),
                  }
                : {}),
            });
          }
        }

        currentX += w;
        w = 1;
        h = 1;
        x2 = undefined;
        y2 = undefined;
        w2 = undefined;
        h2 = undefined;
        decal = false;
      }
    }
    currentY += 1;
  }

  const physicalCount = keys.filter((k) => k.d !== true).length;
  if (physicalCount === 0) {
    throw new ViaQmkParseError("INVALID_FORMAT", "VIA 定义文件中未解析到任何有效矩阵按键");
  }

  const name =
    typeof rec["name"] === "string" && rec["name"].trim()
      ? rec["name"].trim()
      : "VIA Layout";
  const safeId =
    sanitizeAppFileName(name).toLowerCase().replace(/\s+/g, "-") || "via-layout";
  const bounds = computeBounds(keys);

  const layout = ensureLayoutKeyIds({
    id: safeId,
    name,
    width: bounds.width,
    height: bounds.height,
    keys,
    source: "kle",
    viaMeta,
  });

  const customKeycodes: ViaCustomKeycodeDef[] | undefined = Array.isArray(
    rec["customKeycodes"],
  )
    ? (rec["customKeycodes"] as unknown[]).map((entry) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
          return {};
        }
        const eRec = entry as Record<string, unknown>;
        return {
          ...(typeof eRec["name"] === "string" && eRec["name"].trim()
            ? { name: eRec["name"].trim() }
            : {}),
          ...(typeof eRec["shortName"] === "string" && eRec["shortName"].trim()
            ? { shortName: eRec["shortName"].trim() }
            : {}),
        };
      })
    : undefined;

  return {
    layout,
    matrix: { rows, cols },
    viaMeta,
    layoutOptions,
    ...(customKeycodes && customKeycodes.length > 0 ? { customKeycodes } : {}),
  };
}

function isBlankSlotToken(token: string): boolean {
  const u = token.trim().toUpperCase();
  return !u || u === "KC_NO" || u === "XXXXXXX" || u === "NO";
}

function buildUpdatedLayoutWithTokens(
  baseLayout: KeyboardLayout,
  rawLayers: readonly (readonly string[])[],
  slotIndexByKeyId: ReadonlyMap<string, number>,
  alignmentMode: ApplyBackupResult["alignmentMode"],
  skippedEmptySlots: number,
  confirmed: boolean,
  customKeycodes?: readonly ViaCustomKeycodeDef[],
): ApplyBackupResult {
  const normalizedBase = ensureLayoutKeyIds(baseLayout);
  const index = buildLayoutKeyIdIndex(normalizedBase);
  const alignmentPreview: AlignmentPreviewItem[] = [];
  let firmwareFallbackCount = 0;

  const nextKeys: KeyDef[] = [];
  const layerMaps: Array<Record<string, LayerKeyAction>> = rawLayers.map(() => ({}));

  let physicalIdx = 0;
  for (let i = 0; i < normalizedBase.keys.length; i += 1) {
    const keyDef = normalizedBase.keys[i]!;
    const keyId = index.idByKey.get(keyDef)!;
    if (keyDef.d === true) {
      nextKeys.push(keyDef);
      continue;
    }

    const slotIdx = slotIndexByKeyId.get(keyId);
    if (slotIdx === undefined) {
      nextKeys.push(keyDef);
      physicalIdx += 1;
      continue;
    }

    // 解析每一层
    let layer0Parsed: ParsedFirmwareAction | undefined;
    for (let lIdx = 0; lIdx < rawLayers.length; lIdx += 1) {
      const rawToken = rawLayers[lIdx]?.[slotIdx] ?? "KC_NO";
      const parsed = parseFirmwareKeycodeToAction(rawToken, customKeycodes);
      if (parsed.isFirmwareFallback) {
        firmwareFallbackCount += 1;
      }
      layerMaps[lIdx]![keyId] = parsed.action;
      if (lIdx === 0) {
        layer0Parsed = parsed;
      }
    }

    const l0Action = layer0Parsed?.action;
    const nextCode = l0Action?.code ?? (l0Action?.blocked ? `Blocked_${keyId}` : keyDef.code);
    const nextLabel = l0Action?.label ?? (l0Action?.blocked ? "" : keyDef.label);

    alignmentPreview.push({
      keyId,
      physicalIndex: physicalIdx,
      previousLabel: keyDef.label,
      nextCode,
      nextLabel,
      rawToken: rawLayers[0]?.[slotIdx] ?? "KC_NO",
    });

    // 同步刷新第 0 层基础键帽的 code / label / modifier，同时完整保留原几何坐标、id、matrix
    const updatedKey: KeyDef = {
      ...keyDef,
      id: keyId,
      code: nextCode,
      label: nextLabel,
    };
    if (layer0Parsed?.modifier) {
      updatedKey.isModifier = true;
      updatedKey.modifier = layer0Parsed.modifier;
    } else {
      delete updatedKey.isModifier;
      delete updatedKey.modifier;
    }
    nextKeys.push(updatedKey);
    physicalIdx += 1;
  }

  const layers: KeyboardLayoutLayer[] = layerMaps.map((keysMap, idx) => ({
    index: idx,
    name: idx === 0 ? "Base" : `L${idx}`,
    keys: keysMap,
  }));

  const updatedLayout: KeyboardLayout = {
    ...normalizedBase,
    keys: nextKeys,
    layers,
    // 完整保留原 manualMappings 与 viaMeta
    ...(normalizedBase.manualMappings && normalizedBase.manualMappings.length > 0
      ? { manualMappings: normalizedBase.manualMappings }
      : {}),
    ...(normalizedBase.viaMeta ? { viaMeta: normalizedBase.viaMeta } : {}),
  };

  return {
    status: confirmed ? "applied" : "needs-confirmation",
    layout: confirmed ? updatedLayout : normalizedBase,
    layerCount: layers.length,
    skippedEmptySlots,
    alignmentMode,
    alignmentPreview,
    firmwareFallbackCount,
  };
}

/**
 * 将 VIA 键位备份文件（*.layout.json）叠加到目标配列：
 * - 若双方均含 VID/PID 且不匹配，默认拦截并抛 VID_PID_MISMATCH；
 * - 主路径（目标配列含 matrix 坐标）：按 row * cols + col 精准查表，自动跳过未焊接空槽；
 * - 兜底路径（无 matrix 的纯 KLE）：严禁静默按顺序对齐。先剔除全层 KC_NO 的空槽；
 *   若有效槽位数与物理键数不符则直接拒绝，一致时须 confirmedAlignment=true 才应用。
 */
export function applyViaBackupToLayout(
  baseLayout: KeyboardLayout,
  rawBackup: string | unknown,
  options: {
    readonly allowUnmatchedVidPid?: boolean;
    readonly confirmedAlignment?: boolean;
    readonly customKeycodes?: readonly ViaCustomKeycodeDef[];
  } = {},
): ApplyBackupResult {
  const obj = parseJsonInput(rawBackup, "VIA 键位备份");
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    throw new ViaQmkParseError("INVALID_FORMAT", "VIA 键位备份必须是 JSON 对象");
  }
  const rec = obj as Record<string, unknown>;
  const rawLayers = rec["layers"];
  if (!Array.isArray(rawLayers) || rawLayers.length === 0) {
    throw new ViaQmkParseError("INVALID_FORMAT", "VIA 键位备份缺少有效的 layers 数组");
  }

  const layers: string[][] = rawLayers.map((layer, idx) => {
    if (!Array.isArray(layer)) {
      throw new ViaQmkParseError("INVALID_FORMAT", `VIA 备份第 ${idx} 层不是数组`);
    }
    return layer.map((cell) =>
      typeof cell === "string"
        ? cell
        : typeof cell === "number" && Number.isFinite(cell)
          ? String(cell)
          : "KC_NO",
    );
  });

  const slotCount = layers[0]!.length;
  if (slotCount === 0) {
    throw new ViaQmkParseError("INVALID_FORMAT", "VIA 备份第 0 层没有任何键位");
  }

  // VID/PID 一致性校验
  const backupVpid = parseHexOrNumber(rec["vendorProductId"]);
  const defVpid = baseLayout.viaMeta?.vendorProductId;
  if (
    !options.allowUnmatchedVidPid &&
    backupVpid !== undefined &&
    defVpid !== undefined &&
    backupVpid !== defVpid
  ) {
    throw new ViaQmkParseError(
      "VID_PID_MISMATCH",
      `VID/PID 不匹配：当前配列为 ${formatVendorProductIdHex(defVpid)}，备份文件为 ${formatVendorProductIdHex(backupVpid)}`,
    );
  }

  const normalizedBase = ensureLayoutKeyIds(baseLayout);
  const index = buildLayoutKeyIdIndex(normalizedBase);
  const physicalKeys = normalizedBase.keys.filter((k) => k.d !== true);
  const allHaveMatrix =
    physicalKeys.length > 0 && physicalKeys.every((k) => Array.isArray(k.matrix));

  if (allHaveMatrix) {
    // 主路径：按 row * cols + col 精准查表
    const maxRow = Math.max(...physicalKeys.map((k) => k.matrix![0]));
    const maxCol = Math.max(...physicalKeys.map((k) => k.matrix![1]));
    const cols =
      baseLayout.viaMeta?.matrix?.cols ??
      (slotCount % (maxRow + 1) === 0
        ? Math.max(maxCol + 1, slotCount / (maxRow + 1))
        : maxCol + 1);

    const slotIndexByKeyId = new Map<string, number>();
    for (const k of physicalKeys) {
      const [r, c] = k.matrix!;
      const flatIdx = r * cols + c;
      if (flatIdx >= slotCount) {
        throw new ViaQmkParseError(
          "KEY_COUNT_MISMATCH",
          `矩阵坐标 (${r},${c}) 计算槽位 ${flatIdx} 超出备份长度 ${slotCount}`,
        );
      }
      slotIndexByKeyId.set(index.idByKey.get(k)!, flatIdx);
    }

    const skippedEmptySlots = Math.max(0, slotCount - physicalKeys.length);
    return buildUpdatedLayoutWithTokens(
      normalizedBase,
      layers,
      slotIndexByKeyId,
      "matrix",
      skippedEmptySlots,
      true,
      options.customKeycodes,
    );
  }

  // 兜底路径：无 matrix 的纯 KLE，先剔除全层均为 KC_NO 的空槽
  const activeSlotIndices: number[] = [];
  for (let s = 0; s < slotCount; s += 1) {
    const allBlank = layers.every((l) => isBlankSlotToken(l[s] ?? "KC_NO"));
    if (!allBlank) {
      activeSlotIndices.push(s);
    }
  }

  const skippedEmptySlots = slotCount - activeSlotIndices.length;
  if (activeSlotIndices.length !== physicalKeys.length) {
    throw new ViaQmkParseError(
      "KEY_COUNT_MISMATCH",
      `有效按键槽位数（${activeSlotIndices.length}）与当前配列物理键数（${physicalKeys.length}）不一致，请先导入 VIA 定义文件或 QMK info.json`,
    );
  }

  const slotIndexByKeyId = new Map<string, number>();
  for (let i = 0; i < physicalKeys.length; i += 1) {
    slotIndexByKeyId.set(index.idByKey.get(physicalKeys[i]!)!, activeSlotIndices[i]!);
  }

  return buildUpdatedLayoutWithTokens(
    normalizedBase,
    layers,
    slotIndexByKeyId,
    "sequential-fallback",
    skippedEmptySlots,
    options.confirmedAlignment === true,
    options.customKeycodes,
  );
}

/**
 * 新建 VIA 多层配列的成对校验入口（定义 + 备份缺一不可）。
 */
export function importViaLayoutPair(
  rawDefinition: string | unknown | null | undefined,
  rawBackup: string | unknown | null | undefined,
  options: {
    readonly layoutChoices?: Readonly<Record<number, number>>;
    readonly allowUnmatchedVidPid?: boolean;
  } = {},
): ApplyBackupResult {
  if (
    rawDefinition === null ||
    rawDefinition === undefined ||
    (typeof rawDefinition === "string" && !rawDefinition.trim())
  ) {
    throw new ViaQmkParseError(
      "MISSING_PAIR_FILE",
      "新建 VIA 配列需要同时提供「VIA 键盘定义文件」和「VIA 键位备份文件」（缺少定义文件）",
    );
  }
  if (
    rawBackup === null ||
    rawBackup === undefined ||
    (typeof rawBackup === "string" && !rawBackup.trim())
  ) {
    throw new ViaQmkParseError(
      "MISSING_PAIR_FILE",
      "新建 VIA 配列需要同时提供「VIA 键盘定义文件」和「VIA 键位备份文件」（缺少键位备份文件）",
    );
  }

  const parsedDef = parseViaDefinitionJson(rawDefinition, {
    layoutChoices: options.layoutChoices,
  });
  return applyViaBackupToLayout(parsedDef.layout, rawBackup, {
    allowUnmatchedVidPid: options.allowUnmatchedVidPid,
    customKeycodes: parsedDef.customKeycodes,
  });
}

/**
 * 解析 QMK info.json（读取 layouts.<name>.layout 数组，按物理键声明顺序生成带 matrix 坐标的 KeyboardLayout）。
 */
export function parseQmkInfoJson(
  rawInfo: string | unknown,
  options: { readonly layoutName?: string } = {},
): ParsedQmkInfo {
  const obj = parseJsonInput(rawInfo, "QMK info.json");
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    throw new ViaQmkParseError("INVALID_FORMAT", "QMK info.json 必须是 JSON 对象");
  }
  const rec = obj as Record<string, unknown>;
  const rawLayouts = rec["layouts"];
  if (!rawLayouts || typeof rawLayouts !== "object" || Array.isArray(rawLayouts)) {
    throw new ViaQmkParseError("INVALID_FORMAT", "QMK info.json 缺少有效的 layouts 字段");
  }

  const layoutsRec = rawLayouts as Record<string, unknown>;
  const availableLayoutNames = Object.keys(layoutsRec).filter((k) => {
    const entry = layoutsRec[k];
    return (
      entry &&
      typeof entry === "object" &&
      !Array.isArray(entry) &&
      Array.isArray((entry as Record<string, unknown>)["layout"])
    );
  });

  if (availableLayoutNames.length === 0) {
    throw new ViaQmkParseError("INVALID_FORMAT", "QMK info.json 中未找到任何有效布局");
  }

  const requestedName = options.layoutName?.trim();
  let selectedLayoutName: string;
  if (requestedName) {
    if (!availableLayoutNames.includes(requestedName)) {
      throw new ViaQmkParseError(
        "LAYOUT_NOT_FOUND",
        `QMK info.json 中未找到布局「${requestedName}」（可用布局：${availableLayoutNames.join("、")}）`,
      );
    }
    selectedLayoutName = requestedName;
  } else {
    selectedLayoutName = availableLayoutNames[0]!;
  }

  const layoutObj = layoutsRec[selectedLayoutName] as Record<string, unknown>;
  const keyItems = layoutObj["layout"] as unknown[];
  const keys: KeyDef[] = [];
  let maxRow = 0;
  let maxCol = 0;

  for (let i = 0; i < keyItems.length; i += 1) {
    const item = keyItems[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const k = item as Record<string, unknown>;
    const x = typeof k["x"] === "number" && Number.isFinite(k["x"]) ? k["x"] : 0;
    const y = typeof k["y"] === "number" && Number.isFinite(k["y"]) ? k["y"] : 0;
    const w = typeof k["w"] === "number" && Number.isFinite(k["w"]) && k["w"] > 0 ? k["w"] : 1;
    const h = typeof k["h"] === "number" && Number.isFinite(k["h"]) && k["h"] > 0 ? k["h"] : 1;

    let matrix: [number, number] | undefined;
    if (
      Array.isArray(k["matrix"]) &&
      k["matrix"].length === 2 &&
      Number.isInteger(k["matrix"][0]) &&
      Number.isInteger(k["matrix"][1])
    ) {
      matrix = [k["matrix"][0] as number, k["matrix"][1] as number];
      if (matrix[0] > maxRow) maxRow = matrix[0];
      if (matrix[1] > maxCol) maxCol = matrix[1];
    }

    const id = matrix ? `${matrix[0]},${matrix[1]}` : `qmk:${i}`;
    const rawLabel =
      typeof k["label"] === "string" && k["label"].trim()
        ? k["label"].trim()
        : id;

    keys.push({
      id,
      ...(matrix ? { matrix } : {}),
      code: id,
      label: rawLabel,
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      w: Number(w.toFixed(4)),
      h: Number(h.toFixed(4)),
    });
  }

  if (keys.length === 0) {
    throw new ViaQmkParseError("INVALID_FORMAT", `QMK 布局「${selectedLayoutName}」中未解析到任何按键`);
  }

  const usb =
    rec["usb"] && typeof rec["usb"] === "object" && !Array.isArray(rec["usb"])
      ? (rec["usb"] as Record<string, unknown>)
      : undefined;
  const vidNum = parseHexOrNumber(usb?.["vid"]);
  const pidNum = parseHexOrNumber(usb?.["pid"]);
  const vendorProductId =
    vidNum !== undefined && pidNum !== undefined
      ? (((vidNum & 0xffff) << 16) | (pidNum & 0xffff)) >>> 0
      : undefined;

  const viaMeta: ViaLayoutMeta = {
    ...(typeof usb?.["vid"] === "string" ? { vendorId: usb["vid"] } : {}),
    ...(typeof usb?.["pid"] === "string" ? { productId: usb["pid"] } : {}),
    ...(vendorProductId !== undefined ? { vendorProductId } : {}),
    ...(keys.some((k) => k.matrix) ? { matrix: { rows: maxRow + 1, cols: maxCol + 1 } } : {}),
    qmkLayoutName: selectedLayoutName,
  };

  const keyboardName =
    typeof rec["keyboard_name"] === "string" && rec["keyboard_name"].trim()
      ? rec["keyboard_name"].trim()
      : "QMK Layout";
  const safeId =
    sanitizeAppFileName(keyboardName).toLowerCase().replace(/\s+/g, "-") || "qmk-layout";
  const bounds = computeBounds(keys);

  return {
    layout: ensureLayoutKeyIds({
      id: safeId,
      name: keyboardName,
      width: bounds.width,
      height: bounds.height,
      keys,
      source: "kle",
      viaMeta,
    }),
    selectedLayoutName,
    availableLayoutNames,
    keyboardName,
  };
}

/**
 * 将 QMK keymap.json 叠加到目标配列：
 * - 按物理键声明顺序一一对应（不含空槽）；键数不一致直接拒绝；
 * - 若目标配列来自 QMK info.json（带 qmkLayoutName 或 matrix），直接对齐；
 * - 若目标配列为无 matrix 的纯 KLE，须经用户确认对齐预览（confirmedAlignment=true）才应用。
 */
export function applyQmkKeymapJsonToLayout(
  baseLayout: KeyboardLayout,
  rawKeymap: string | unknown,
  options: { readonly confirmedAlignment?: boolean } = {},
): ApplyBackupResult {
  const obj = parseJsonInput(rawKeymap, "QMK keymap.json");
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    throw new ViaQmkParseError("INVALID_FORMAT", "QMK keymap.json 必须是 JSON 对象");
  }
  const rec = obj as Record<string, unknown>;
  const rawLayers = rec["layers"];
  if (!Array.isArray(rawLayers) || rawLayers.length === 0) {
    throw new ViaQmkParseError("INVALID_FORMAT", "QMK keymap.json 缺少有效的 layers 数组");
  }

  const layers: string[][] = rawLayers.map((layer, idx) => {
    if (!Array.isArray(layer)) {
      throw new ViaQmkParseError("INVALID_FORMAT", `QMK keymap.json 第 ${idx} 层不是数组`);
    }
    return layer.map((cell) =>
      typeof cell === "string"
        ? cell
        : typeof cell === "number" && Number.isFinite(cell)
          ? String(cell)
          : "KC_NO",
    );
  });

  const keymapKeyCount = layers[0]!.length;
  const normalizedBase = ensureLayoutKeyIds(baseLayout);
  const index = buildLayoutKeyIdIndex(normalizedBase);
  const physicalKeys = normalizedBase.keys.filter((k) => k.d !== true);

  if (keymapKeyCount !== physicalKeys.length) {
    throw new ViaQmkParseError(
      "KEY_COUNT_MISMATCH",
      `QMK keymap.json 键数（${keymapKeyCount}）与当前配列物理键数（${physicalKeys.length}）不一致，无法导入`,
    );
  }

  const slotIndexByKeyId = new Map<string, number>();
  for (let i = 0; i < physicalKeys.length; i += 1) {
    slotIndexByKeyId.set(index.idByKey.get(physicalKeys[i]!)!, i);
  }

  const isTrustedQmkOrder = Boolean(
    baseLayout.viaMeta?.qmkLayoutName ||
      physicalKeys.every((k) => Array.isArray(k.matrix)),
  );

  return buildUpdatedLayoutWithTokens(
    normalizedBase,
    layers,
    slotIndexByKeyId,
    isTrustedQmkOrder ? "qmk-order" : "sequential-fallback",
    0,
    isTrustedQmkOrder || options.confirmedAlignment === true,
  );
}

/**
 * 新建 QMK 多层配列的成对校验入口（info.json + keymap.json 缺一不可；优先按 keymap.layout 匹配 info.json 对应布局）。
 */
export function importQmkLayoutPair(
  rawInfo: string | unknown | null | undefined,
  rawKeymap: string | unknown | null | undefined,
  options: { readonly layoutName?: string } = {},
): ApplyBackupResult {
  if (
    rawInfo === null ||
    rawInfo === undefined ||
    (typeof rawInfo === "string" && !rawInfo.trim())
  ) {
    throw new ViaQmkParseError(
      "MISSING_PAIR_FILE",
      "新建 QMK 配列需要同时提供「info.json」和「keymap.json」（缺少 info.json）",
    );
  }
  if (
    rawKeymap === null ||
    rawKeymap === undefined ||
    (typeof rawKeymap === "string" && !rawKeymap.trim())
  ) {
    throw new ViaQmkParseError(
      "MISSING_PAIR_FILE",
      "新建 QMK 配列需要同时提供「info.json」和「keymap.json」（缺少 keymap.json）",
    );
  }

  const keymapObj = parseJsonInput(rawKeymap, "QMK keymap.json");
  const keymapLayoutName =
    keymapObj &&
    typeof keymapObj === "object" &&
    !Array.isArray(keymapObj) &&
    typeof (keymapObj as Record<string, unknown>)["layout"] === "string"
      ? ((keymapObj as Record<string, unknown>)["layout"] as string).trim()
      : undefined;

  const parsedInfo = parseQmkInfoJson(rawInfo, {
    layoutName: options.layoutName ?? keymapLayoutName,
  });
  return applyQmkKeymapJsonToLayout(parsedInfo.layout, keymapObj);
}
