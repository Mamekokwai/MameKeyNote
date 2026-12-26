import { sanitizeAppFileName } from "./filename.js";
import { buildLayoutKeyIdIndex, ensureLayoutKeyIds } from "./layoutLayers.js";
import type {
  KeyboardLayout,
  KeyboardLayoutLayer,
  KeyDef,
  LayerKeyAction,
  LayerSwitchKind,
  Modifier,
  ViaLayoutMeta,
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
  const upper = raw.trim().toUpperCase();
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
      return friendly.length > 10 ? friendly.slice(0, 10).trim() : friendly;
    }
    return `K${customMatch[1]}`;
  }

  // 去掉 KC_/QK_/RM_/RGB_ 等冗余前缀并截短，确保绝不暴露 FW_ 前缀
  const stripped = upper.replace(/^(?:QK_|KC_|MAGIC_)/, "").replace(/_/g, " ");
  return stripped.length > 10 ? stripped.slice(0, 10).trim() : stripped || "Key";
}

/**
 * 将单条 QMK / VIA 键码字符串解析为统一 LayerKeyAction：
 * - KC_TRNS / _______ -> transparent
 * - KC_NO / XXXXXXX -> blocked
 * - MO/TG/TO/TT/OSL/DF(n) -> layerSwitch
 * - LT(n, KC_xxx) -> 同时保留敲击键与 layerSwitch
 * - 标准键（含 KC_F13-KC_F24、左右修饰键、媒体/小键盘） -> KeyboardEvent.code
 * - 灯效/宏/固件魔术键（RM_*、RESET、MAGIC_TOGGLE_NKRO、MACRO(n) 等） -> 内部 FW_* + 简短可读 label
 */
export function parseFirmwareKeycodeToAction(
  rawToken: string,
  customKeycodes?: readonly ViaCustomKeycodeDef[],
): ParsedFirmwareAction {
  const token = rawToken.trim();
  const upper = token.toUpperCase();

  if (!token || upper === "KC_NO" || upper === "XXXXXXX" || upper === "NO") {
    return {
      action: { blocked: true },
      isFirmwareFallback: false,
    };
  }

  if (upper === "KC_TRNS" || upper === "_______" || upper === "TRNS") {
    return {
      action: { transparent: true },
      isFirmwareFallback: false,
    };
  }

  // LT(layer, KC_xxx)
  const ltMatch = token.match(/^LT\s*\(\s*(\d{1,2})\s*,\s*([^)]+)\)$/i);
  if (ltMatch) {
    const targetLayer = Number.parseInt(ltMatch[1]!, 10);
    const tapParsed = parseFirmwareKeycodeToAction(ltMatch[2]!);
    const tapCode = tapParsed.action.code ?? `LT${targetLayer}`;
    const tapLabel = tapParsed.action.label ?? `LT(${targetLayer})`;
    return {
      action: {
        code: tapCode,
        label: tapLabel,
        layerSwitch: { kind: "lt", targetLayer },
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

  // 非标准固件/灯效/宏键优雅降级（内部 FW_*，展示短可读 label）
  return {
    action: {
      code: sanitizeFirmwareCode(token),
      label: formatFallbackLabel(token, customKeycodes),
    },
    isFirmwareFallback: true,
  };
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
    return layer.map((cell) => (typeof cell === "string" ? cell : "KC_NO"));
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
      `有效键值槽位数（${activeSlotIndices.length}）与当前配列物理键数（${physicalKeys.length}）不一致，请先导入 VIA 定义文件或 QMK info.json`,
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
    return layer.map((cell) => (typeof cell === "string" ? cell : "KC_NO"));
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
