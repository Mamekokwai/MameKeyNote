import { sanitizeAppFileName } from "./filename.js";
import { ensureLayoutKeyIds } from "./layoutLayers.js";
import {
  MODIFIER_ORDER,
  type KeyboardLayout,
  type KeyboardLayoutLayer,
  type KeyDef,
  type LayerKeyAction,
  type LayerSwitchKind,
  type ManualKeyMapping,
  type ManualKeyTrigger,
  type Modifier,
  type StandardModifier,
  type ViaLayoutMeta,
} from "./types.js";

export type KleMatchStatus = "matched" | "unmatched" | "duplicate" | "decal";

export interface KleParsedKey {
  readonly index: number;
  readonly keyDef: KeyDef;
  readonly rawLegend: string;
  readonly matchStatus: KleMatchStatus;
}

export interface KleImportDraft {
  readonly layout: KeyboardLayout;
  readonly keys: readonly KleParsedKey[];
  readonly unmatchedIndices: readonly number[];
  readonly duplicateCodes: Readonly<Record<string, readonly number[]>>;
}

export class KleParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KleParseError";
  }
}

interface KleModifierMatch {
  readonly leftCode: string;
  readonly rightCode: string;
  readonly modifier: Modifier;
  readonly label: string;
}

const MODIFIER_LEGEND_MAP: ReadonlyArray<{
  readonly aliases: readonly string[];
  readonly match: KleModifierMatch;
}> = [
  {
    aliases: [
      "ctrl",
      "control",
      "lctrl",
      "rctrl",
      "ctl",
      "lctl",
      "rctl",
      "left_control",
      "right_control",
      "controlleft",
      "controlright",
      "⌃",
    ],
    match: {
      leftCode: "ControlLeft",
      rightCode: "ControlRight",
      modifier: "Ctrl",
      label: "Ctrl",
    },
  },
  {
    aliases: [
      "shift",
      "lshift",
      "rshift",
      "shft",
      "sft",
      "lsft",
      "rsft",
      "lshft",
      "rshft",
      "left_shift",
      "right_shift",
      "shiftleft",
      "shiftright",
      "⇧",
    ],
    match: {
      leftCode: "ShiftLeft",
      rightCode: "ShiftRight",
      modifier: "Shift",
      label: "Shift",
    },
  },
  {
    aliases: [
      "alt",
      "option",
      "opt",
      "lalt",
      "ralt",
      "lopt",
      "ropt",
      "altgr",
      "algr",
      "left_alt",
      "right_alt",
      "altleft",
      "altright",
      "⌥",
    ],
    match: {
      leftCode: "AltLeft",
      rightCode: "AltRight",
      modifier: "Alt",
      label: "Alt",
    },
  },
  {
    aliases: [
      "win",
      "windows",
      "meta",
      "super",
      "cmd",
      "command",
      "gui",
      "os",
      "lwin",
      "rwin",
      "lgui",
      "rgui",
      "lcmd",
      "rcmd",
      "lmeta",
      "rmeta",
      "left_gui",
      "right_gui",
      "left_command",
      "right_command",
      "left_win",
      "right_win",
      "left_meta",
      "right_meta",
      "metaleft",
      "metaright",
      "⌘",
      "⊞",
      "❖",
      "◆",
    ],
    match: {
      leftCode: "MetaLeft",
      rightCode: "MetaRight",
      modifier: "Meta",
      label: "Meta",
    },
  },
];

const LEGEND_TO_CODE: Record<string, { code: string; label: string }> = {
  esc: { code: "Escape", label: "Esc" },
  escape: { code: "Escape", label: "Esc" },
  f1: { code: "F1", label: "F1" },
  f2: { code: "F2", label: "F2" },
  f3: { code: "F3", label: "F3" },
  f4: { code: "F4", label: "F4" },
  f5: { code: "F5", label: "F5" },
  f6: { code: "F6", label: "F6" },
  f7: { code: "F7", label: "F7" },
  f8: { code: "F8", label: "F8" },
  f9: { code: "F9", label: "F9" },
  f10: { code: "F10", label: "F10" },
  f11: { code: "F11", label: "F11" },
  f12: { code: "F12", label: "F12" },
  f13: { code: "F13", label: "F13" },
  f14: { code: "F14", label: "F14" },
  f15: { code: "F15", label: "F15" },
  f16: { code: "F16", label: "F16" },
  f17: { code: "F17", label: "F17" },
  f18: { code: "F18", label: "F18" },
  f19: { code: "F19", label: "F19" },
  f20: { code: "F20", label: "F20" },
  f21: { code: "F21", label: "F21" },
  f22: { code: "F22", label: "F22" },
  f23: { code: "F23", label: "F23" },
  f24: { code: "F24", label: "F24" },
  prtsc: { code: "PrintScreen", label: "PrtSc" },
  prtscr: { code: "PrintScreen", label: "PrtSc" },
  "print screen": { code: "PrintScreen", label: "PrtSc" },
  printscreen: { code: "PrintScreen", label: "PrtSc" },
  scrlk: { code: "ScrollLock", label: "ScrLk" },
  "scroll lock": { code: "ScrollLock", label: "ScrLk" },
  scrolllock: { code: "ScrollLock", label: "ScrLk" },
  pause: { code: "Pause", label: "Pause" },
  break: { code: "Pause", label: "Pause" },
  "pause break": { code: "Pause", label: "Pause" },
  "`": { code: "Backquote", label: "`" },
  "~": { code: "Backquote", label: "`" },
  "1": { code: "Digit1", label: "1" },
  "2": { code: "Digit2", label: "2" },
  "3": { code: "Digit3", label: "3" },
  "4": { code: "Digit4", label: "4" },
  "5": { code: "Digit5", label: "5" },
  "6": { code: "Digit6", label: "6" },
  "7": { code: "Digit7", label: "7" },
  "8": { code: "Digit8", label: "8" },
  "9": { code: "Digit9", label: "9" },
  "0": { code: "Digit0", label: "0" },
  "-": { code: "Minus", label: "-" },
  "_": { code: "Minus", label: "-" },
  "=": { code: "Equal", label: "=" },
  "+": { code: "Equal", label: "=" },
  backspace: { code: "Backspace", label: "Backspace" },
  bksp: { code: "Backspace", label: "Backspace" },
  bs: { code: "Backspace", label: "Backspace" },
  "⌫": { code: "Backspace", label: "Backspace" },
  tab: { code: "Tab", label: "Tab" },
  "⇥": { code: "Tab", label: "Tab" },
  "[": { code: "BracketLeft", label: "[" },
  "{": { code: "BracketLeft", label: "[" },
  "]": { code: "BracketRight", label: "]" },
  "}": { code: "BracketRight", label: "]" },
  "\\": { code: "Backslash", label: "\\" },
  "|": { code: "Backslash", label: "\\" },
  capslock: { code: "CapsLock", label: "Caps" },
  "caps lock": { code: "CapsLock", label: "Caps" },
  caps: { code: "CapsLock", label: "Caps" },
  ";": { code: "Semicolon", label: ";" },
  ":": { code: "Semicolon", label: ";" },
  "'": { code: "Quote", label: "'" },
  '"': { code: "Quote", label: "'" },
  enter: { code: "Enter", label: "Enter" },
  return: { code: "Enter", label: "Enter" },
  ret: { code: "Enter", label: "Enter" },
  "↵": { code: "Enter", label: "Enter" },
  "⏎": { code: "Enter", label: "Enter" },
  ",": { code: "Comma", label: "," },
  "<": { code: "Comma", label: "," },
  ".": { code: "Period", label: "." },
  ">": { code: "Period", label: "." },
  "/": { code: "Slash", label: "/" },
  "?": { code: "Slash", label: "/" },
  space: { code: "Space", label: "Space" },
  spacebar: { code: "Space", label: "Space" },
  menu: { code: "ContextMenu", label: "Menu" },
  app: { code: "ContextMenu", label: "Menu" },
  contextmenu: { code: "ContextMenu", label: "Menu" },
  ins: { code: "Insert", label: "Ins" },
  insert: { code: "Insert", label: "Ins" },
  del: { code: "Delete", label: "Del" },
  delete: { code: "Delete", label: "Del" },
  home: { code: "Home", label: "Home" },
  end: { code: "End", label: "End" },
  pgup: { code: "PageUp", label: "PgUp" },
  "page up": { code: "PageUp", label: "PgUp" },
  pageup: { code: "PageUp", label: "PgUp" },
  pgdn: { code: "PageDown", label: "PgDn" },
  "page down": { code: "PageDown", label: "PgDn" },
  pagedown: { code: "PageDown", label: "PgDn" },
  "↑": { code: "ArrowUp", label: "↑" },
  up: { code: "ArrowUp", label: "↑" },
  "↓": { code: "ArrowDown", label: "↓" },
  down: { code: "ArrowDown", label: "↓" },
  "←": { code: "ArrowLeft", label: "←" },
  left: { code: "ArrowLeft", label: "←" },
  "→": { code: "ArrowRight", label: "→" },
  right: { code: "ArrowRight", label: "→" },
  numlock: { code: "NumLock", label: "Num" },
  "num lock": { code: "NumLock", label: "Num" },
  num: { code: "NumLock", label: "Num" },
  // QMK / ZMK 常用键值别名
  n0: { code: "Digit0", label: "0" },
  n1: { code: "Digit1", label: "1" },
  n2: { code: "Digit2", label: "2" },
  n3: { code: "Digit3", label: "3" },
  n4: { code: "Digit4", label: "4" },
  n5: { code: "Digit5", label: "5" },
  n6: { code: "Digit6", label: "6" },
  n7: { code: "Digit7", label: "7" },
  n8: { code: "Digit8", label: "8" },
  n9: { code: "Digit9", label: "9" },
  number_0: { code: "Digit0", label: "0" },
  number_1: { code: "Digit1", label: "1" },
  number_2: { code: "Digit2", label: "2" },
  number_3: { code: "Digit3", label: "3" },
  number_4: { code: "Digit4", label: "4" },
  number_5: { code: "Digit5", label: "5" },
  number_6: { code: "Digit6", label: "6" },
  number_7: { code: "Digit7", label: "7" },
  number_8: { code: "Digit8", label: "8" },
  number_9: { code: "Digit9", label: "9" },
  ent: { code: "Enter", label: "Enter" },
  spc: { code: "Space", label: "Space" },
  bspc: { code: "Backspace", label: "Backspace" },
  bspace: { code: "Backspace", label: "Backspace" },
  caps_lock: { code: "CapsLock", label: "Caps" },
  clck: { code: "CapsLock", label: "Caps" },
  pg_up: { code: "PageUp", label: "PgUp" },
  page_up: { code: "PageUp", label: "PgUp" },
  pg_dn: { code: "PageDown", label: "PgDn" },
  pgdown: { code: "PageDown", label: "PgDn" },
  page_down: { code: "PageDown", label: "PgDn" },
  up_arrow: { code: "ArrowUp", label: "↑" },
  down_arrow: { code: "ArrowDown", label: "↓" },
  left_arrow: { code: "ArrowLeft", label: "←" },
  rght: { code: "ArrowRight", label: "→" },
  right_arrow: { code: "ArrowRight", label: "→" },
  mins: { code: "Minus", label: "-" },
  minus: { code: "Minus", label: "-" },
  eql: { code: "Equal", label: "=" },
  equal: { code: "Equal", label: "=" },
  equals: { code: "Equal", label: "=" },
  lbrc: { code: "BracketLeft", label: "[" },
  lbracket: { code: "BracketLeft", label: "[" },
  lbkt: { code: "BracketLeft", label: "[" },
  left_bracket: { code: "BracketLeft", label: "[" },
  rbrc: { code: "BracketRight", label: "]" },
  rbracket: { code: "BracketRight", label: "]" },
  rbkt: { code: "BracketRight", label: "]" },
  right_bracket: { code: "BracketRight", label: "]" },
  bsls: { code: "Backslash", label: "\\" },
  bslash: { code: "Backslash", label: "\\" },
  bslh: { code: "Backslash", label: "\\" },
  backslash: { code: "Backslash", label: "\\" },
  scln: { code: "Semicolon", label: ";" },
  scolon: { code: "Semicolon", label: ";" },
  semi: { code: "Semicolon", label: ";" },
  semicolon: { code: "Semicolon", label: ";" },
  quot: { code: "Quote", label: "'" },
  quote: { code: "Quote", label: "'" },
  sqt: { code: "Quote", label: "'" },
  single_quote: { code: "Quote", label: "'" },
  apos: { code: "Quote", label: "'" },
  apostrophe: { code: "Quote", label: "'" },
  grv: { code: "Backquote", label: "`" },
  grave: { code: "Backquote", label: "`" },
  tild: { code: "Backquote", label: "`" },
  tilde: { code: "Backquote", label: "`" },
  comm: { code: "Comma", label: "," },
  comma: { code: "Comma", label: "," },
  dot: { code: "Period", label: "." },
  period: { code: "Period", label: "." },
  slsh: { code: "Slash", label: "/" },
  slash: { code: "Slash", label: "/" },
  fslh: { code: "Slash", label: "/" },
  fwd_slash: { code: "Slash", label: "/" },
  pscr: { code: "PrintScreen", label: "PrtSc" },
  pscreen: { code: "PrintScreen", label: "PrtSc" },
  pscrn: { code: "PrintScreen", label: "PrtSc" },
  print_screen: { code: "PrintScreen", label: "PrtSc" },
  scrl: { code: "ScrollLock", label: "ScrLk" },
  slck: { code: "ScrollLock", label: "ScrLk" },
  scroll_lock: { code: "ScrollLock", label: "ScrLk" },
  paus: { code: "Pause", label: "Pause" },
  pause_break: { code: "Pause", label: "Pause" },
  brk: { code: "Pause", label: "Pause" },
  k_app: { code: "ContextMenu", label: "Menu" },
  k_context_menu: { code: "ContextMenu", label: "Menu" },
  application: { code: "ContextMenu", label: "Menu" },
  nlck: { code: "NumLock", label: "Num" },
  kp_num: { code: "NumLock", label: "Num" },
  kp_numlock: { code: "NumLock", label: "Num" },
  p0: { code: "Numpad0", label: "0" },
  p1: { code: "Numpad1", label: "1" },
  p2: { code: "Numpad2", label: "2" },
  p3: { code: "Numpad3", label: "3" },
  p4: { code: "Numpad4", label: "4" },
  p5: { code: "Numpad5", label: "5" },
  p6: { code: "Numpad6", label: "6" },
  p7: { code: "Numpad7", label: "7" },
  p8: { code: "Numpad8", label: "8" },
  p9: { code: "Numpad9", label: "9" },
  kp_0: { code: "Numpad0", label: "0" },
  kp_1: { code: "Numpad1", label: "1" },
  kp_2: { code: "Numpad2", label: "2" },
  kp_3: { code: "Numpad3", label: "3" },
  kp_4: { code: "Numpad4", label: "4" },
  kp_5: { code: "Numpad5", label: "5" },
  kp_6: { code: "Numpad6", label: "6" },
  kp_7: { code: "Numpad7", label: "7" },
  kp_8: { code: "Numpad8", label: "8" },
  kp_9: { code: "Numpad9", label: "9" },
  kp_n0: { code: "Numpad0", label: "0" },
  kp_n1: { code: "Numpad1", label: "1" },
  kp_n2: { code: "Numpad2", label: "2" },
  kp_n3: { code: "Numpad3", label: "3" },
  kp_n4: { code: "Numpad4", label: "4" },
  kp_n5: { code: "Numpad5", label: "5" },
  kp_n6: { code: "Numpad6", label: "6" },
  kp_n7: { code: "Numpad7", label: "7" },
  kp_n8: { code: "Numpad8", label: "8" },
  kp_n9: { code: "Numpad9", label: "9" },
  kp_number_0: { code: "Numpad0", label: "0" },
  kp_number_1: { code: "Numpad1", label: "1" },
  kp_number_2: { code: "Numpad2", label: "2" },
  kp_number_3: { code: "Numpad3", label: "3" },
  kp_number_4: { code: "Numpad4", label: "4" },
  kp_number_5: { code: "Numpad5", label: "5" },
  kp_number_6: { code: "Numpad6", label: "6" },
  kp_number_7: { code: "Numpad7", label: "7" },
  kp_number_8: { code: "Numpad8", label: "8" },
  kp_number_9: { code: "Numpad9", label: "9" },
  psls: { code: "NumpadDivide", label: "/" },
  kp_slash: { code: "NumpadDivide", label: "/" },
  kp_divide: { code: "NumpadDivide", label: "/" },
  past: { code: "NumpadMultiply", label: "*" },
  "*": { code: "NumpadMultiply", label: "*" },
  kp_asterisk: { code: "NumpadMultiply", label: "*" },
  kp_multiply: { code: "NumpadMultiply", label: "*" },
  pmns: { code: "NumpadSubtract", label: "-" },
  kp_minus: { code: "NumpadSubtract", label: "-" },
  kp_subtract: { code: "NumpadSubtract", label: "-" },
  ppls: { code: "NumpadAdd", label: "+" },
  kp_plus: { code: "NumpadAdd", label: "+" },
  kp_add: { code: "NumpadAdd", label: "+" },
  pent: { code: "NumpadEnter", label: "Enter" },
  kp_enter: { code: "NumpadEnter", label: "Enter" },
  pdot: { code: "NumpadDecimal", label: "." },
  kp_dot: { code: "NumpadDecimal", label: "." },
  kp_decimal: { code: "NumpadDecimal", label: "." },
  // 补齐全键盘标准功能键 / 符号 / 媒体 / 系统 / ISO / JIS / 小键盘变体
  fn: { code: "Fn", label: "Fn" },
  func: { code: "Fn", label: "Fn" },
  function: { code: "Fn", label: "Fn" },
  fnlock: { code: "FnLock", label: "FnLk" },
  "fn lock": { code: "FnLock", label: "FnLk" },
  fn_lock: { code: "FnLock", label: "FnLk" },
  "⎋": { code: "Escape", label: "Esc" },
  "⇪": { code: "CapsLock", label: "Caps" },
  "↹": { code: "Tab", label: "Tab" },
  "↩": { code: "Enter", label: "Enter" },
  "⌅": { code: "Enter", label: "Enter" },
  cr: { code: "Enter", label: "Enter" },
  back: { code: "Backspace", label: "Backspace" },
  "␣": { code: "Space", label: "Space" },
  "⌦": { code: "Delete", label: "Del" },
  "↖": { code: "Home", label: "Home" },
  "↘": { code: "End", label: "End" },
  "⇞": { code: "PageUp", label: "PgUp" },
  "⇟": { code: "PageDown", label: "PgDn" },
  "pg up": { code: "PageUp", label: "PgUp" },
  "pg dn": { code: "PageDown", label: "PgDn" },
  "▲": { code: "ArrowUp", label: "↑" },
  "△": { code: "ArrowUp", label: "↑" },
  "▼": { code: "ArrowDown", label: "↓" },
  "▽": { code: "ArrowDown", label: "↓" },
  "◄": { code: "ArrowLeft", label: "←" },
  "◀": { code: "ArrowLeft", label: "←" },
  "◁": { code: "ArrowLeft", label: "←" },
  "►": { code: "ArrowRight", label: "→" },
  "▶": { code: "ArrowRight", label: "→" },
  "▷": { code: "ArrowRight", label: "→" },
  "prt sc": { code: "PrintScreen", label: "PrtSc" },
  sysrq: { code: "PrintScreen", label: "PrtSc" },
  "scr lk": { code: "ScrollLock", label: "ScrLk" },
  apps: { code: "ContextMenu", label: "Menu" },
  context: { code: "ContextMenu", label: "Menu" },
  "▤": { code: "ContextMenu", label: "Menu" },
  "☰": { code: "ContextMenu", label: "Menu" },
  num_lock: { code: "NumLock", label: "Num" },
  clear: { code: "NumLock", label: "Num" },
  kp0: { code: "Numpad0", label: "0" },
  kp1: { code: "Numpad1", label: "1" },
  kp2: { code: "Numpad2", label: "2" },
  kp3: { code: "Numpad3", label: "3" },
  kp4: { code: "Numpad4", label: "4" },
  kp5: { code: "Numpad5", label: "5" },
  kp6: { code: "Numpad6", label: "6" },
  kp7: { code: "Numpad7", label: "7" },
  kp8: { code: "Numpad8", label: "8" },
  kp9: { code: "Numpad9", label: "9" },
  np0: { code: "Numpad0", label: "0" },
  np1: { code: "Numpad1", label: "1" },
  np2: { code: "Numpad2", label: "2" },
  np3: { code: "Numpad3", label: "3" },
  np4: { code: "Numpad4", label: "4" },
  np5: { code: "Numpad5", label: "5" },
  np6: { code: "Numpad6", label: "6" },
  np7: { code: "Numpad7", label: "7" },
  np8: { code: "Numpad8", label: "8" },
  np9: { code: "Numpad9", label: "9" },
  num0: { code: "Numpad0", label: "0" },
  num1: { code: "Numpad1", label: "1" },
  num2: { code: "Numpad2", label: "2" },
  num3: { code: "Numpad3", label: "3" },
  num4: { code: "Numpad4", label: "4" },
  num5: { code: "Numpad5", label: "5" },
  num6: { code: "Numpad6", label: "6" },
  num7: { code: "Numpad7", label: "7" },
  num8: { code: "Numpad8", label: "8" },
  num9: { code: "Numpad9", label: "9" },
  numpad0: { code: "Numpad0", label: "0" },
  numpad1: { code: "Numpad1", label: "1" },
  numpad2: { code: "Numpad2", label: "2" },
  numpad3: { code: "Numpad3", label: "3" },
  numpad4: { code: "Numpad4", label: "4" },
  numpad5: { code: "Numpad5", label: "5" },
  numpad6: { code: "Numpad6", label: "6" },
  numpad7: { code: "Numpad7", label: "7" },
  numpad8: { code: "Numpad8", label: "8" },
  numpad9: { code: "Numpad9", label: "9" },
  peql: { code: "NumpadEqual", label: "=" },
  kp_equal: { code: "NumpadEqual", label: "=" },
  numpadequal: { code: "NumpadEqual", label: "=" },
  pcmm: { code: "NumpadComma", label: "," },
  kp_comma: { code: "NumpadComma", label: "," },
  numpadcomma: { code: "NumpadComma", label: "," },
  numpaddivide: { code: "NumpadDivide", label: "/" },
  numpadmultiply: { code: "NumpadMultiply", label: "*" },
  numpadsubtract: { code: "NumpadSubtract", label: "-" },
  numpadadd: { code: "NumpadAdd", label: "+" },
  numpadenter: { code: "NumpadEnter", label: "Enter" },
  numpaddecimal: { code: "NumpadDecimal", label: "." },
  // 媒体与系统按键
  mute: { code: "AudioVolumeMute", label: "Mute" },
  volmute: { code: "AudioVolumeMute", label: "Mute" },
  vol_mute: { code: "AudioVolumeMute", label: "Mute" },
  audio_mute: { code: "AudioVolumeMute", label: "Mute" },
  k_mute: { code: "AudioVolumeMute", label: "Mute" },
  c_mute: { code: "AudioVolumeMute", label: "Mute" },
  m_mute: { code: "AudioVolumeMute", label: "Mute" },
  audiovolumemute: { code: "AudioVolumeMute", label: "Mute" },
  "vol+": { code: "AudioVolumeUp", label: "Vol+" },
  volup: { code: "AudioVolumeUp", label: "Vol+" },
  volu: { code: "AudioVolumeUp", label: "Vol+" },
  vol_up: { code: "AudioVolumeUp", label: "Vol+" },
  "volume up": { code: "AudioVolumeUp", label: "Vol+" },
  volumeup: { code: "AudioVolumeUp", label: "Vol+" },
  c_vol_up: { code: "AudioVolumeUp", label: "Vol+" },
  k_vol_up: { code: "AudioVolumeUp", label: "Vol+" },
  audio_vol_up: { code: "AudioVolumeUp", label: "Vol+" },
  audiovolumeup: { code: "AudioVolumeUp", label: "Vol+" },
  "vol-": { code: "AudioVolumeDown", label: "Vol-" },
  voldn: { code: "AudioVolumeDown", label: "Vol-" },
  vold: { code: "AudioVolumeDown", label: "Vol-" },
  vol_dn: { code: "AudioVolumeDown", label: "Vol-" },
  vol_down: { code: "AudioVolumeDown", label: "Vol-" },
  "volume down": { code: "AudioVolumeDown", label: "Vol-" },
  volumedown: { code: "AudioVolumeDown", label: "Vol-" },
  c_vol_dn: { code: "AudioVolumeDown", label: "Vol-" },
  k_vol_dn: { code: "AudioVolumeDown", label: "Vol-" },
  audio_vol_down: { code: "AudioVolumeDown", label: "Vol-" },
  audiovolumedown: { code: "AudioVolumeDown", label: "Vol-" },
  play: { code: "MediaPlayPause", label: "Play" },
  "play/pause": { code: "MediaPlayPause", label: "Play" },
  playpause: { code: "MediaPlayPause", label: "Play" },
  mply: { code: "MediaPlayPause", label: "Play" },
  c_pp: { code: "MediaPlayPause", label: "Play" },
  media_play_pause: { code: "MediaPlayPause", label: "Play" },
  mediaplaypause: { code: "MediaPlayPause", label: "Play" },
  stop: { code: "MediaStop", label: "Stop" },
  mstp: { code: "MediaStop", label: "Stop" },
  c_stop: { code: "MediaStop", label: "Stop" },
  media_stop: { code: "MediaStop", label: "Stop" },
  mediastop: { code: "MediaStop", label: "Stop" },
  next: { code: "MediaTrackNext", label: "Next" },
  mnxt: { code: "MediaTrackNext", label: "Next" },
  c_next: { code: "MediaTrackNext", label: "Next" },
  media_next_track: { code: "MediaTrackNext", label: "Next" },
  mediatracknext: { code: "MediaTrackNext", label: "Next" },
  prev: { code: "MediaTrackPrevious", label: "Prev" },
  previous: { code: "MediaTrackPrevious", label: "Prev" },
  mprv: { code: "MediaTrackPrevious", label: "Prev" },
  c_prev: { code: "MediaTrackPrevious", label: "Prev" },
  media_prev_track: { code: "MediaTrackPrevious", label: "Prev" },
  mediatrackprevious: { code: "MediaTrackPrevious", label: "Prev" },
  eject: { code: "Eject", label: "Eject" },
  ejct: { code: "Eject", label: "Eject" },
  c_eject: { code: "Eject", label: "Eject" },
  "⏏": { code: "Eject", label: "Eject" },
  power: { code: "Power", label: "Power" },
  pwr: { code: "Power", label: "Power" },
  k_pwr: { code: "Power", label: "Power" },
  c_pwr: { code: "Power", label: "Power" },
  sleep: { code: "Sleep", label: "Sleep" },
  slep: { code: "Sleep", label: "Sleep" },
  k_sleep: { code: "Sleep", label: "Sleep" },
  c_sleep: { code: "Sleep", label: "Sleep" },
  wake: { code: "WakeUp", label: "Wake" },
  wakeup: { code: "WakeUp", label: "Wake" },
  k_wake: { code: "WakeUp", label: "Wake" },
  calc: { code: "LaunchApp2", label: "Calc" },
  calculator: { code: "LaunchApp2", label: "Calc" },
  k_calc: { code: "LaunchApp2", label: "Calc" },
  c_al_calc: { code: "LaunchApp2", label: "Calc" },
  mail: { code: "LaunchMail", label: "Mail" },
  c_al_email: { code: "LaunchMail", label: "Mail" },
  help: { code: "Help", label: "Help" },
  undo: { code: "Undo", label: "Undo" },
  cut: { code: "Cut", label: "Cut" },
  copy: { code: "Copy", label: "Copy" },
  paste: { code: "Paste", label: "Paste" },
  find: { code: "Find", label: "Find" },
  "bri+": { code: "BrightnessUp", label: "Bri+" },
  briu: { code: "BrightnessUp", label: "Bri+" },
  c_bri_up: { code: "BrightnessUp", label: "Bri+" },
  "bri-": { code: "BrightnessDown", label: "Bri-" },
  brid: { code: "BrightnessDown", label: "Bri-" },
  c_bri_dn: { code: "BrightnessDown", label: "Bri-" },
  // ISO / JIS / 国际键盘键
  nubs: { code: "IntlBackslash", label: "\\" },
  nonus_bslash: { code: "IntlBackslash", label: "\\" },
  non_us_backslash: { code: "IntlBackslash", label: "\\" },
  intlbackslash: { code: "IntlBackslash", label: "\\" },
  ro: { code: "IntlRo", label: "Ro" },
  intl1: { code: "IntlRo", label: "Ro" },
  int1: { code: "IntlRo", label: "Ro" },
  intlro: { code: "IntlRo", label: "Ro" },
  jyen: { code: "IntlYen", label: "¥" },
  "¥": { code: "IntlYen", label: "¥" },
  intl3: { code: "IntlYen", label: "¥" },
  int3: { code: "IntlYen", label: "¥" },
  intlyen: { code: "IntlYen", label: "¥" },
  henk: { code: "Convert", label: "変換" },
  henkan: { code: "Convert", label: "変換" },
  "変換": { code: "Convert", label: "変換" },
  convert: { code: "Convert", label: "変換" },
  mhen: { code: "NonConvert", label: "無変換" },
  muhenkan: { code: "NonConvert", label: "無変換" },
  "無変換": { code: "NonConvert", label: "無変換" },
  nonconvert: { code: "NonConvert", label: "無変換" },
  kana: { code: "KanaMode", label: "かな" },
  katakana: { code: "KanaMode", label: "かな" },
  hiragana: { code: "KanaMode", label: "かな" },
  "かな": { code: "KanaMode", label: "かな" },
  kanamode: { code: "KanaMode", label: "かな" },
  lang1: { code: "Lang1", label: "Lang1" },
  lng1: { code: "Lang1", label: "Lang1" },
  eisu: { code: "Lang1", label: "英数" },
  "英数": { code: "Lang1", label: "英数" },
  lang2: { code: "Lang2", label: "Lang2" },
  lng2: { code: "Lang2", label: "Lang2" },
  // 常见人体工学 / QMK / ZMK 层键名
  lower: { code: "Lower", label: "Lower" },
  raise: { code: "Raise", label: "Raise" },
  adjust: { code: "Adjust", label: "Adjust" },
  hyper: { code: "Hyper", label: "Hyper" },
  meh: { code: "Meh", label: "Meh" },
};

const FIRMWARE_BLANK_TOKENS = new Set([
  "kc_trns",
  "_______",
  "kc_no",
  "xxxxxxx",
  "&trans",
  "&none",
  "trns",
  "trans",
  "none",
]);

/**
 * 识别 QMK / ZMK 换层键与功能层键：
 * - QMK：MO(1)/MO1、TG(1)/TG1、TO(1)/TO1、TT(2)/TT2、DF(0)/DF0、OSL(1)/OSL1、LM(1, MOD_LSFT)、FN1..FN31、L1..L31、Layer1
 * - ZMK：&mo 1、&to 1、&tog 1、&sl 1
 */
function matchFirmwareLayerKey(
  raw: string,
): { readonly code: string; readonly label: string } | null {
  const token = raw.trim();
  if (!token) return null;

  // ZMK 换层行为：&mo 1 / &to 1 / &tog 1 / &sl 1
  const zmkLayer = token.match(/^&(mo|to|tog|sl)\s+(\d{1,2})$/i);
  if (zmkLayer) {
    const kind = zmkLayer[1]!.toUpperCase();
    const num = zmkLayer[2]!;
    const prefix = kind === "TOG" ? "TG" : kind === "SL" ? "OSL" : kind;
    return { code: `${prefix}${num}`, label: `${prefix}(${num})` };
  }

  // QMK 括号写法：MO(1) / TG(1) / TO(1) / TT(2) / DF(0) / OSL(1) / LM(1, ...)
  const qmkParen = token.match(
    /^(MO|TG|TO|TT|DF|OSL|LM)\s*\(\s*(\d{1,2})(?:\s*,[^)]*)?\)$/i,
  );
  if (qmkParen) {
    const prefix = qmkParen[1]!.toUpperCase();
    const num = qmkParen[2]!;
    return { code: `${prefix}${num}`, label: `${prefix}(${num})` };
  }

  // QMK 简写无括号：MO1 / TG1 / TO1 / TT2 / DF0 / OSL1
  const qmkShort = token.match(/^(MO|TG|TO|TT|DF|OSL)[_-]?(\d{1,2})$/i);
  if (qmkShort) {
    const prefix = qmkShort[1]!.toUpperCase();
    const num = qmkShort[2]!;
    return { code: `${prefix}${num}`, label: token };
  }

  // Fn1..Fn31 / Layer0..Layer31 / L0..L31 / Lyr1
  const fnNum = token.match(/^fn[_-]?(\d{1,2})$/i);
  if (fnNum) {
    const num = fnNum[1]!;
    return { code: `Fn${num}`, label: `Fn${num}` };
  }
  const layerNum = token.match(/^(?:layer|lyr|l)[_-]?(\d{1,2})$/i);
  if (layerNum) {
    const num = layerNum[1]!;
    return { code: `Layer${num}`, label: token };
  }

  return null;
}

/**
 * 解析 QMK（如 KC_A、LT(1, KC_SPC)、LCTL_T(KC_ESC)）与 ZMK（如 &kp A、&lt 1 SPACE、&mt LSHFT Z）
 * 键值包装，提取实际基础键码或识别为透传/空占位键。
 */
function unwrapFirmwareKeycode(raw: string): {
  readonly token: string;
  readonly isBlank: boolean;
} {
  let token = raw.trim();
  if (!token) return { token: "", isBlank: false };

  const lower = token.toLowerCase();
  if (FIRMWARE_BLANK_TOKENS.has(lower)) {
    return { token: "", isBlank: true };
  }

  // ZMK 行为包装：&kp KEY / &kt KEY / &sk MOD / &lt layer KEY / &mt mod KEY / &hm(l|r) mod KEY
  const zmkMatch = token.match(
    /^&(kp|kt|sk|lt|mt|hm|hml|hmr)\s+(.+)$/i,
  );
  if (zmkMatch) {
    const behavior = zmkMatch[1]!.toLowerCase();
    const parts = zmkMatch[2]!.trim().split(/\s+/);
    token =
      behavior === "kp" || behavior === "kt" || behavior === "sk"
        ? (parts[0] ?? "")
        : (parts[parts.length - 1] ?? "");
  }

  // QMK 双参宏：LT(layer, KEY) / MT(mod, KEY)
  const qmkPairMatch = token.match(/^(?:LT|MT)\s*\([^,]+,\s*([^)]+)\)$/i);
  if (qmkPairMatch) {
    token = qmkPairMatch[1]!.trim();
  }

  // QMK 单参 Mod-Tap / OSM 宏：LCTL_T(KEY) / LSFT_T(KEY) / OSM(MOD_LSFT) 等
  const qmkSingleMatch = token.match(
    /^(?:[LR]?(?:CTL|CTRL|SFT|SHFT|ALT|OPT|GUI|CMD|WIN)|ALGR|ALL|MEH|[LR]CAG|C_S|SGUI|SCMD|SWIN|LCA|LSA|RSA|RCS)_T\s*\(([^)]+)\)$/i,
  );
  if (qmkSingleMatch) {
    token = qmkSingleMatch[1]!.trim();
  } else {
    const osmMatch = token.match(/^OSM\s*\(([^)]+)\)$/i);
    if (osmMatch) {
      token = osmMatch[1]!.trim().replace(/^MOD_/i, "");
    }
  }

  if (FIRMWARE_BLANK_TOKENS.has(token.toLowerCase())) {
    return { token: "", isBlank: true };
  }

  // 剥离 QMK 的 KC_ 前缀与 ZMK/QMK 的 MOD_ 前缀
  token = token.replace(/^KC_/i, "").replace(/^MOD_/i, "");

  return { token, isBlank: false };
}

function cleanLegendToken(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractLegendParts(rawLegend: string): {
  readonly primary: string;
  readonly secondary?: string;
  readonly candidates: readonly string[];
} {
  const lines = rawLegend
    .split("\n")
    .map(cleanLegendToken)
    .filter((s) => s.length > 0);
  if (lines.length === 0) {
    return { primary: "", candidates: [] };
  }
  if (lines.length === 1) {
    return { primary: lines[0]!, candidates: [lines[0]!] };
  }
  // KLE 中双行键帽分两类：
  // 1) 小键盘主数字/小数点在上、导航说明在下（如 "7\nHome"、"8\n↑"、"0\nIns"、".\nDel"）：首行为主标签；
  // 2) 常规主键副符号在上、主字符在下（如 "!\n1"、"*\n8"、"+\n="、"~\n`"）：下行为主标签。
  const top = lines[0]!;
  const bottom = lines[1]!;
  const isNumpadTopPrimary = /^(?:[0-9]|00|\.)$/.test(top);
  if (isNumpadTopPrimary) {
    const rest = lines.slice(1).join(" ");
    return {
      primary: top,
      secondary: rest || undefined,
      candidates: [top, ...lines.slice(1), `${top} ${rest}`.trim()],
    };
  }
  return {
    primary: bottom,
    secondary: top,
    candidates: [bottom, top, `${top} ${bottom}`],
  };
}

function matchKeyCodeFromLegend(
  rawLegend: string,
  width: number,
  seenModifiers: Map<Modifier, number>,
  spaceAssigned: { value: boolean },
  seenFnCount: { value: number },
): {
  readonly code: string;
  readonly label: string;
  readonly subLabel?: string;
  readonly modifier?: Modifier;
  readonly matched: boolean;
  readonly isBlankPlaceholder?: boolean;
} {
  const { primary, secondary, candidates } = extractLegendParts(rawLegend);

  // 空字符且宽度 >= 2u（兼容分裂空格 2u / 2.25u / 2.75u 与标准 6.25u），首个默认识别为空格键
  if (candidates.length === 0) {
    if (width >= 2 && !spaceAssigned.value) {
      spaceAssigned.value = true;
      return { code: "Space", label: "Space", matched: true };
    }
    return { code: "", label: "?", matched: false };
  }

  // 优先识别 QMK / ZMK 换层键（如 MO(1)、TT2、TG(2)、&mo 1、Fn1、Layer1）
  for (const cand of candidates) {
    const layerKey = matchFirmwareLayerKey(cand);
    if (layerKey) {
      return {
        code: layerKey.code,
        label: layerKey.label,
        subLabel: secondary && secondary !== layerKey.label ? secondary : undefined,
        matched: true,
      };
    }
  }

  // 直接透传标准 W3C KeyboardEvent.code（如 KeyA / Digit1 / F13 / Backquote）
  for (const cand of candidates) {
    if (/^Key[A-Z]$/.test(cand)) {
      return {
        code: cand,
        label: cand.slice(3),
        subLabel: secondary,
        matched: true,
      };
    }
    if (/^Digit[0-9]$/.test(cand)) {
      return {
        code: cand,
        label: cand.slice(5),
        subLabel: secondary,
        matched: true,
      };
    }
  }

  const normalizedCandidates: string[] = [];
  for (const cand of candidates) {
    const unwrapped = unwrapFirmwareKeycode(cand);
    if (unwrapped.isBlank) {
      return {
        code: "",
        label: "",
        matched: true,
        isBlankPlaceholder: true,
      };
    }
    if (unwrapped.token) {
      normalizedCandidates.push(unwrapped.token);
    }
  }

  // 先匹配修饰键（区分左右）
  for (const cand of normalizedCandidates) {
    const lower = cand.toLowerCase();
    for (const entry of MODIFIER_LEGEND_MAP) {
      if (entry.aliases.includes(lower)) {
        const count = seenModifiers.get(entry.match.modifier) ?? 0;
        seenModifiers.set(entry.match.modifier, count + 1);
        const isExplicitRight =
          lower.startsWith("r") ||
          lower.startsWith("right_") ||
          lower.endsWith("right") ||
          lower === "altgr" ||
          lower === "algr";
        const code =
          isExplicitRight || count >= 1
            ? entry.match.rightCode
            : entry.match.leftCode;
        return {
          code,
          label: entry.match.label,
          modifier: entry.match.modifier,
          matched: true,
        };
      }
    }
  }

  // 单字母 A-Z
  for (const cand of normalizedCandidates) {
    if (/^[a-zA-Z]$/.test(cand)) {
      const upper = cand.toUpperCase();
      return {
        code: `Key${upper}`,
        label: upper,
        subLabel: secondary && secondary !== upper ? secondary : undefined,
        matched: true,
      };
    }
  }

  // 标准按键映射表（含全键盘标准键、媒体/系统键、ISO/JIS、QMK/ZMK 键值）
  for (const cand of normalizedCandidates) {
    const mapped = LEGEND_TO_CODE[cand.toLowerCase()];
    if (mapped) {
      if (mapped.code === "Space") {
        spaceAssigned.value = true;
      }
      if (mapped.code === "Fn") {
        seenFnCount.value += 1;
        const fnCode = seenFnCount.value === 1 ? "Fn" : `Fn${seenFnCount.value}`;
        return {
          code: fnCode,
          label: mapped.label,
          subLabel: secondary && secondary !== mapped.label ? secondary : undefined,
          matched: true,
        };
      }
      return {
        code: mapped.code,
        label: mapped.label,
        subLabel: secondary && secondary !== mapped.label ? secondary : undefined,
        matched: true,
      };
    }
  }

  return {
    code: "",
    label: primary || "?",
    subLabel: secondary,
    matched: false,
  };
}

function rotatePoint(
  px: number,
  py: number,
  rx: number,
  ry: number,
  deg: number,
): [number, number] {
  if (!deg) return [px, py];
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = px - rx;
  const dy = py - ry;
  return [rx + dx * cos - dy * sin, ry + dx * sin + dy * cos];
}

function computeLayoutBounds(keys: readonly KeyDef[]): {
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
} {
  if (keys.length === 0) {
    return { width: 1, height: 1, offsetX: 0, offsetY: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const includeRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    r = 0,
    rx = 0,
    ry = 0,
  ) => {
    const corners: [number, number][] = [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ];
    for (const [cx, cy] of corners) {
      const [tx, ty] = rotatePoint(cx, cy, rx, ry, r);
      if (tx < minX) minX = tx;
      if (ty < minY) minY = ty;
      if (tx > maxX) maxX = tx;
      if (ty > maxY) maxY = ty;
    }
  };

  for (const k of keys) {
    includeRect(k.x, k.y, k.w, k.h, k.r, k.rx, k.ry);
    if (k.w2 !== undefined || k.h2 !== undefined || k.x2 !== undefined || k.y2 !== undefined) {
      includeRect(
        k.x + (k.x2 ?? 0),
        k.y + (k.y2 ?? 0),
        k.w2 ?? k.w,
        k.h2 ?? k.h,
        k.r,
        k.rx,
        k.ry,
      );
    }
  }

  const offsetX = minX < 0 ? -minX : 0;
  const offsetY = minY < 0 ? -minY : 0;
  return {
    width: Math.max(1, Number((maxX + offsetX).toFixed(3))),
    height: Math.max(1, Number((maxY + offsetY).toFixed(3))),
    offsetX,
    offsetY,
  };
}

/**
 * 依据当前 keys 重新计算未识别键、重复 code 键与整体包围盒（供导入预览交互编辑时复用）。
 */
export function buildKleImportDraft(
  id: string,
  name: string,
  rawEntries: ReadonlyArray<{ readonly keyDef: KeyDef; readonly rawLegend: string }>,
): KleImportDraft {
  const codeIndices = new Map<string, number[]>();
  rawEntries.forEach((entry, idx) => {
    if (entry.keyDef.d) return;
    const code = entry.keyDef.code.trim();
    if (!code) return;
    const list = codeIndices.get(code) ?? [];
    list.push(idx);
    codeIndices.set(code, list);
  });

  const duplicateCodes: Record<string, number[]> = {};
  for (const [code, indices] of codeIndices.entries()) {
    if (indices.length > 1) {
      duplicateCodes[code] = indices;
    }
  }

  const unmatchedIndices: number[] = [];
  const parsedKeys: KleParsedKey[] = rawEntries.map((entry, index) => {
    if (entry.keyDef.d) {
      return {
        index,
        keyDef: entry.keyDef,
        rawLegend: entry.rawLegend,
        matchStatus: "decal",
      };
    }
    const code = entry.keyDef.code.trim();
    if (!code) {
      unmatchedIndices.push(index);
      return {
        index,
        keyDef: entry.keyDef,
        rawLegend: entry.rawLegend,
        matchStatus: "unmatched",
      };
    }
    if (duplicateCodes[code]) {
      return {
        index,
        keyDef: entry.keyDef,
        rawLegend: entry.rawLegend,
        matchStatus: "duplicate",
      };
    }
    return {
      index,
      keyDef: entry.keyDef,
      rawLegend: entry.rawLegend,
      matchStatus: "matched",
    };
  });

  const allKeyDefs = parsedKeys.map((k) => k.keyDef);
  const bounds = computeLayoutBounds(allKeyDefs);

  const shiftedKeys =
    bounds.offsetX > 0 || bounds.offsetY > 0
      ? allKeyDefs.map((k) => ({
          ...k,
          x: Number((k.x + bounds.offsetX).toFixed(4)),
          y: Number((k.y + bounds.offsetY).toFixed(4)),
          rx:
            k.rx !== undefined
              ? Number((k.rx + bounds.offsetX).toFixed(4))
              : undefined,
          ry:
            k.ry !== undefined
              ? Number((k.ry + bounds.offsetY).toFixed(4))
              : undefined,
        }))
      : allKeyDefs;

  return {
    layout: {
      id,
      name,
      width: bounds.width,
      height: bounds.height,
      keys: shiftedKeys,
      source: "kle",
    },
    keys: parsedKeys.map((pk, idx) => ({
      ...pk,
      keyDef: shiftedKeys[idx]!,
    })),
    unmatchedIndices,
    duplicateCodes,
  };
}

/**
 * 解析 keyboard-layout-editor.com 下载的 JSON（严格忽略颜色、字体、字号等外观属性）。
 */
/**
 * 将 KLE Raw Data（常见 JSON5 格式：未加引号的键名、单引号字符串、尾随逗号、注释）
 * 安全转换为严格 JSON 字符串（不使用 eval / new Function）。
 */
function normalizeKleRelaxedJson(input: string): string {
  let out = "";
  let i = 0;
  const n = input.length;

  const isIdentStart = (ch: string) =>
    (ch >= "a" && ch <= "z") ||
    (ch >= "A" && ch <= "Z") ||
    ch === "_" ||
    ch === "$";
  const isIdentPart = (ch: string) => isIdentStart(ch) || (ch >= "0" && ch <= "9");

  while (i < n) {
    const ch = input[i]!;

    // 跳过行注释 //
    if (ch === "/" && input[i + 1] === "/") {
      i += 2;
      while (i < n && input[i] !== "\n" && input[i] !== "\r") {
        i += 1;
      }
      continue;
    }

    // 跳过块注释 /* ... */
    if (ch === "/" && input[i + 1] === "*") {
      i += 2;
      while (i < n && !(input[i] === "*" && input[i + 1] === "/")) {
        i += 1;
      }
      i += 2;
      continue;
    }

    // 双引号字符串：原样保留（处理转义）
    if (ch === '"') {
      out += '"';
      i += 1;
      while (i < n) {
        const c = input[i]!;
        if (c === "\\") {
          out += c;
          if (i + 1 < n) {
            out += input[i + 1]!;
            i += 2;
          } else {
            i += 1;
          }
          continue;
        }
        out += c;
        i += 1;
        if (c === '"') break;
      }
      continue;
    }

    // 单引号字符串：转换为合法双引号 JSON 字符串
    if (ch === "'") {
      out += '"';
      i += 1;
      while (i < n) {
        const c = input[i]!;
        if (c === "\\") {
          const next = input[i + 1];
          if (next === "'") {
            out += "'";
            i += 2;
          } else if (next === '"') {
            out += '\\"';
            i += 2;
          } else if (next !== undefined) {
            out += c + next;
            i += 2;
          } else {
            out += c;
            i += 1;
          }
          continue;
        }
        if (c === '"') {
          out += '\\"';
          i += 1;
          continue;
        }
        if (c === "'") {
          out += '"';
          i += 1;
          break;
        }
        if (c === "\n") {
          out += "\\n";
          i += 1;
          continue;
        }
        if (c === "\r") {
          i += 1;
          continue;
        }
        out += c;
        i += 1;
      }
      continue;
    }

    // 未加引号的对象键名（如 {c:"#fd6f84",w:1.25}）
    if (isIdentStart(ch)) {
      let j = i + 1;
      while (j < n && isIdentPart(input[j]!)) {
        j += 1;
      }
      let k = j;
      while (k < n && (input[k] === " " || input[k] === "\t" || input[k] === "\r" || input[k] === "\n")) {
        k += 1;
      }
      if (input[k] === ":") {
        const ident = input.slice(i, j);
        if (ident === "true" || ident === "false" || ident === "null") {
          out += ident;
        } else {
          out += `"${ident}"`;
        }
        i = j;
        continue;
      }
    }

    // 移除对象或数组尾随逗号（如 ,] 或 ,}）
    if (ch === ",") {
      let k = i + 1;
      while (k < n && (input[k] === " " || input[k] === "\t" || input[k] === "\r" || input[k] === "\n")) {
        k += 1;
      }
      if (input[k] === "]" || input[k] === "}") {
        i += 1;
        continue;
      }
    }

    out += ch;
    i += 1;
  }

  return out;
}

function repairKleMissingCommas(jsonText: string): string {
  return jsonText.replace(
    /("(?:\\.|[^"\\])*"|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?|\}|\])\s+(\{|\[|"(?:\\.|[^"\\])*")/g,
    "$1, $2",
  );
}

const MAX_KLE_INPUT_BYTES = 2 * 1024 * 1024;

function parseKlePayload(rawJson: string): unknown {
  if (rawJson.length > MAX_KLE_INPUT_BYTES) {
    throw new KleParseError(
      `KLE 输入过大（超过 ${Math.round(MAX_KLE_INPUT_BYTES / (1024 * 1024))} MB 上限），请精简后重试`,
    );
  }
  const trimmed = rawJson.trim();
  const candidates: Array<() => string> = [
    () => trimmed,
    () => normalizeKleRelaxedJson(trimmed),
    () => normalizeKleRelaxedJson(`[${trimmed}]`),
    () => repairKleMissingCommas(normalizeKleRelaxedJson(trimmed)),
    () => repairKleMissingCommas(normalizeKleRelaxedJson(`[${trimmed}]`)),
  ];

  let firstError: unknown;
  for (const buildCandidate of candidates) {
    try {
      return JSON.parse(buildCandidate());
    } catch (error) {
      if (firstError === undefined) {
        firstError = error;
      }
    }
  }

  const detail =
    firstError instanceof Error ? firstError.message : String(firstError);
  throw new KleParseError(`KLE JSON 解析失败：${detail}`);
}

export function parseKleJson(
  rawJson: string,
  fallbackName = "自定义 KLE 配列",
): KleImportDraft {
  const rawParsed: unknown = parseKlePayload(rawJson);

  if (!Array.isArray(rawParsed) || rawParsed.length === 0) {
    throw new KleParseError("KLE 文件格式无效：顶层必须是非空数组");
  }

  // 兼容单行 Raw Data（如 [{w:1.25},"Tab","Q"] 未包外层数组）
  const parsed: unknown[] = !rawParsed.some((item) => Array.isArray(item))
    ? [rawParsed]
    : rawParsed;

  let layoutName = fallbackName.trim() || "自定义 KLE 配列";
  let startIndex = 0;

  // 第一项若为元数据对象（如 { name: "...", author: "..." }）
  const first: unknown = parsed[0];
  if (first && typeof first === "object" && !Array.isArray(first)) {
    const meta = first as Record<string, unknown>;
    if (typeof meta["name"] === "string" && meta["name"].trim().length > 0) {
      layoutName = meta["name"].trim();
    }
    startIndex = 1;
  }

  // 持久旋转状态（跨行保留）
  let rotationAngle = 0;
  let rotationX = 0;
  let rotationY = 0;
  let currentY = 0;

  const seenModifiers = new Map<Modifier, number>();
  const spaceAssigned = { value: false };
  const seenFnCount = { value: 0 };
  const rawEntries: Array<{ keyDef: KeyDef; rawLegend: string }> = [];

  for (let rowIdx = startIndex; rowIdx < parsed.length; rowIdx += 1) {
    const row: unknown = parsed[rowIdx];
    if (!Array.isArray(row)) {
      throw new KleParseError(`KLE 第 ${rowIdx + 1} 项不是有效的按键行数组`);
    }

    let currentX = rotationX;
    // 单键属性（每个按键后重置）
    let w = 1;
    let h = 1;
    let x2: number | undefined;
    let y2: number | undefined;
    let w2: number | undefined;
    let h2: number | undefined;
    let decal = false;

    for (const item of row) {
      if (item && typeof item === "object" && !Array.isArray(item)) {
        const props = item as Record<string, unknown>;
        // 旋转控制：r / rx / ry（在 KLE 中设置 rx/ry 会重置对应坐标原点）
        if (typeof props["r"] === "number" && Number.isFinite(props["r"])) {
          rotationAngle = props["r"];
        }
        if (typeof props["rx"] === "number" && Number.isFinite(props["rx"])) {
          rotationX = props["rx"];
          currentX = rotationX;
          currentY = rotationY;
        }
        if (typeof props["ry"] === "number" && Number.isFinite(props["ry"])) {
          rotationY = props["ry"];
          currentY = rotationY;
        }
        if (typeof props["x"] === "number" && Number.isFinite(props["x"])) {
          currentX += props["x"];
        }
        if (typeof props["y"] === "number" && Number.isFinite(props["y"])) {
          currentY += props["y"];
        }
        if (typeof props["w"] === "number" && Number.isFinite(props["w"]) && props["w"] > 0) {
          w = props["w"];
        }
        if (typeof props["h"] === "number" && Number.isFinite(props["h"]) && props["h"] > 0) {
          h = props["h"];
        }
        if (typeof props["x2"] === "number" && Number.isFinite(props["x2"])) {
          x2 = props["x2"];
        }
        if (typeof props["y2"] === "number" && Number.isFinite(props["y2"])) {
          y2 = props["y2"];
        }
        if (typeof props["w2"] === "number" && Number.isFinite(props["w2"]) && props["w2"] > 0) {
          w2 = props["w2"];
        }
        if (typeof props["h2"] === "number" && Number.isFinite(props["h2"]) && props["h2"] > 0) {
          h2 = props["h2"];
        }
        if (typeof props["d"] === "boolean") {
          decal = props["d"];
        }
        // 忽略所有外观属性（c/t/f/fa/a/p/g/sm/sb/st）
        continue;
      }

      if (typeof item === "string") {
        const matched = decal
          ? {
              code: `Decal_${rawEntries.length + 1}`,
              label: cleanLegendToken(item.split("\n")[0] ?? ""),
              subLabel: undefined,
              modifier: undefined,
              matched: true,
              isBlankPlaceholder: false,
            }
          : matchKeyCodeFromLegend(item, w, seenModifiers, spaceAssigned, seenFnCount);

        const isDecalKey = decal || Boolean(matched.isBlankPlaceholder);
        const resolvedCode = matched.isBlankPlaceholder
          ? `Decal_${rawEntries.length + 1}`
          : matched.code;

        const keyDef: KeyDef = {
          code: resolvedCode,
          label: matched.label,
          ...(matched.subLabel ? { subLabel: matched.subLabel } : {}),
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
          ...(isDecalKey ? { d: true } : {}),
          ...(matched.modifier
            ? { isModifier: true, modifier: matched.modifier }
            : {}),
        };

        rawEntries.push({ keyDef, rawLegend: item });

        currentX += w;
        // 重置单键属性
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

  if (rawEntries.length === 0) {
    throw new KleParseError("KLE 文件中未解析到任何按键");
  }

  const safeId =
    sanitizeAppFileName(layoutName)
      .toLowerCase()
      .replace(/\s+/g, "-") || "custom-layout";

  return buildKleImportDraft(safeId, layoutName, rawEntries);
}

/**
 * 保存 KLE 配列前的收口处理：将仍未识别的按键转为干净的空白占位键（不阻塞保存、不产生重复 code）。
 */
export function finalizeKleLayoutForSave(draft: KleImportDraft): KeyboardLayout {
  const keys = draft.layout.keys.map((keyDef, idx) => {
    if (keyDef.d || keyDef.code.trim().length > 0) {
      return keyDef;
    }
    return {
      ...keyDef,
      code: `Decal_${idx + 1}`,
      label: "",
      d: true,
    };
  });
  return {
    ...draft.layout,
    keys,
  };
}

export function inferModifierFromCode(code: string): Modifier | undefined {
  if (code === "ControlLeft" || code === "ControlRight") return "Ctrl";
  if (code === "ShiftLeft" || code === "ShiftRight") return "Shift";
  if (code === "AltLeft" || code === "AltRight") return "Alt";
  if (code === "MetaLeft" || code === "MetaRight") return "Meta";
  return undefined;
}

const LAYOUT_FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const KNOWN_LAYOUT_KEYS = new Set([
  "version",
  "id",
  "name",
  "width",
  "height",
  "source",
  "keys",
  "layers",
  "manualMappings",
  "viaMeta",
]);
const KNOWN_KEYDEF_KEYS = new Set([
  "id",
  "matrix",
  "code",
  "label",
  "subLabel",
  "x",
  "y",
  "w",
  "h",
  "x2",
  "y2",
  "w2",
  "h2",
  "r",
  "rx",
  "ry",
  "d",
  "isModifier",
  "modifier",
]);
const VALID_LAYER_SWITCH_KINDS = new Set<LayerSwitchKind>([
  "mo",
  "tg",
  "to",
  "tt",
  "lt",
  "osl",
  "df",
]);

function parseOptionalMatrix(
  raw: unknown,
): readonly [number, number] | undefined {
  if (
    Array.isArray(raw) &&
    raw.length === 2 &&
    typeof raw[0] === "number" &&
    typeof raw[1] === "number" &&
    Number.isInteger(raw[0]) &&
    Number.isInteger(raw[1])
  ) {
    return [raw[0], raw[1]];
  }
  return undefined;
}

function parseOptionalLayers(
  raw: unknown,
): readonly KeyboardLayoutLayer[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const layers: KeyboardLayoutLayer[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec["index"] !== "number" ||
      !Number.isInteger(rec["index"]) ||
      rec["index"] < 0
    ) {
      continue;
    }
    const rawKeys = rec["keys"];
    if (!rawKeys || typeof rawKeys !== "object" || Array.isArray(rawKeys)) {
      continue;
    }
    const keys: Record<string, LayerKeyAction> = {};
    for (const [keyId, val] of Object.entries(
      rawKeys as Record<string, unknown>,
    )) {
      if (LAYOUT_FORBIDDEN_KEYS.has(keyId)) continue;
      if (!val || typeof val !== "object" || Array.isArray(val)) continue;
      const a = val as Record<string, unknown>;
      let layerSwitch: LayerKeyAction["layerSwitch"];
      if (
        a["layerSwitch"] &&
        typeof a["layerSwitch"] === "object" &&
        !Array.isArray(a["layerSwitch"])
      ) {
        const sw = a["layerSwitch"] as Record<string, unknown>;
        if (
          typeof sw["kind"] === "string" &&
          VALID_LAYER_SWITCH_KINDS.has(sw["kind"] as LayerSwitchKind) &&
          typeof sw["targetLayer"] === "number" &&
          Number.isInteger(sw["targetLayer"]) &&
          sw["targetLayer"] >= 0
        ) {
          layerSwitch = {
            kind: sw["kind"] as LayerSwitchKind,
            targetLayer: sw["targetLayer"],
          };
        }
      }
      let parsedMods: StandardModifier[] | undefined;
      if (Array.isArray(a["mods"])) {
        const modSet = new Set<StandardModifier>();
        for (const m of a["mods"]) {
          if (
            typeof m === "string" &&
            (MODIFIER_ORDER as readonly string[]).includes(m)
          ) {
            modSet.add(m as StandardModifier);
          }
        }
        if (modSet.size > 0) {
          parsedMods = MODIFIER_ORDER.filter((m) => modSet.has(m));
        }
      }
      keys[keyId] = {
        ...(typeof a["code"] === "string" ? { code: a["code"] } : {}),
        ...(parsedMods ? { mods: parsedMods } : {}),
        ...(typeof a["label"] === "string" ? { label: a["label"] } : {}),
        ...(a["transparent"] === true ? { transparent: true } : {}),
        ...(a["blocked"] === true ? { blocked: true } : {}),
        ...(a["unrecognized"] === true ? { unrecognized: true } : {}),
        ...(typeof a["rawToken"] === "string" && a["rawToken"].length > 0
          ? { rawToken: a["rawToken"] }
          : {}),
        ...(layerSwitch ? { layerSwitch } : {}),
      };
    }
    layers.push({
      index: rec["index"],
      ...(typeof rec["name"] === "string" && rec["name"].trim()
        ? { name: rec["name"].trim() }
        : {}),
      keys,
    });
  }
  return layers.length > 0 ? layers : undefined;
}

function parseOptionalManualMappings(
  raw: unknown,
): readonly ManualKeyMapping[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const mappings: ManualKeyMapping[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec["code"] !== "string" ||
      !rec["code"].trim() ||
      typeof rec["targetKeyId"] !== "string" ||
      !rec["targetKeyId"].trim() ||
      !Array.isArray(rec["triggers"])
    ) {
      continue;
    }
    const triggers: ManualKeyTrigger[] = [];
    for (const trig of rec["triggers"]) {
      if (!trig || typeof trig !== "object" || Array.isArray(trig)) continue;
      const tRec = trig as Record<string, unknown>;
      if (
        typeof tRec["keyId"] === "string" &&
        tRec["keyId"].trim() &&
        typeof tRec["kind"] === "string" &&
        VALID_LAYER_SWITCH_KINDS.has(tRec["kind"] as LayerSwitchKind)
      ) {
        triggers.push({
          keyId: tRec["keyId"].trim(),
          kind: tRec["kind"] as LayerSwitchKind,
        });
      }
    }
    if (triggers.length === 0) continue;
    mappings.push({
      code: rec["code"].trim(),
      triggers,
      targetKeyId: rec["targetKeyId"].trim(),
      ...(typeof rec["layerIndex"] === "number" &&
      Number.isInteger(rec["layerIndex"]) &&
      rec["layerIndex"] >= 0
        ? { layerIndex: rec["layerIndex"] }
        : {}),
    });
  }
  return mappings.length > 0 ? mappings : undefined;
}

function parseOptionalViaMeta(raw: unknown): ViaLayoutMeta | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  const vendorId =
    typeof rec["vendorId"] === "string" && rec["vendorId"].trim()
      ? rec["vendorId"].trim()
      : undefined;
  const productId =
    typeof rec["productId"] === "string" && rec["productId"].trim()
      ? rec["productId"].trim()
      : undefined;
  const vendorProductId =
    typeof rec["vendorProductId"] === "number" &&
    Number.isInteger(rec["vendorProductId"]) &&
    rec["vendorProductId"] >= 0
      ? rec["vendorProductId"]
      : undefined;
  const qmkLayoutName =
    typeof rec["qmkLayoutName"] === "string" && rec["qmkLayoutName"].trim()
      ? rec["qmkLayoutName"].trim()
      : undefined;
  let matrix: ViaLayoutMeta["matrix"];
  if (
    rec["matrix"] &&
    typeof rec["matrix"] === "object" &&
    !Array.isArray(rec["matrix"])
  ) {
    const m = rec["matrix"] as Record<string, unknown>;
    if (
      typeof m["rows"] === "number" &&
      Number.isInteger(m["rows"]) &&
      m["rows"] > 0 &&
      typeof m["cols"] === "number" &&
      Number.isInteger(m["cols"]) &&
      m["cols"] > 0
    ) {
      matrix = { rows: m["rows"], cols: m["cols"] };
    }
  }
  if (
    vendorId === undefined &&
    productId === undefined &&
    vendorProductId === undefined &&
    matrix === undefined &&
    qmkLayoutName === undefined
  ) {
    return undefined;
  }
  return {
    ...(vendorId !== undefined ? { vendorId } : {}),
    ...(productId !== undefined ? { productId } : {}),
    ...(vendorProductId !== undefined ? { vendorProductId } : {}),
    ...(matrix !== undefined ? { matrix } : {}),
    ...(qmkLayoutName !== undefined ? { qmkLayoutName } : {}),
  };
}

const MAX_LAYOUT_UNKNOWN_CLONE_DEPTH = 64;

function cloneLayoutUnknownValue(value: unknown, depth = 0): unknown {
  if (depth > MAX_LAYOUT_UNKNOWN_CLONE_DEPTH) {
    throw new KleParseError(
      `自定义配列文件嵌套层级过深（超过 ${MAX_LAYOUT_UNKNOWN_CLONE_DEPTH} 层），已拒绝加载`,
    );
  }
  if (Array.isArray(value)) {
    return value.map((item) => cloneLayoutUnknownValue(item, depth + 1));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (LAYOUT_FORBIDDEN_KEYS.has(k) || v === undefined) continue;
      Object.defineProperty(out, k, {
        value: cloneLayoutUnknownValue(v, depth + 1),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return out;
  }
  return value;
}

function extractLayoutUnknownFields(
  record: Record<string, unknown>,
  knownKeys: ReadonlySet<string>,
): Record<string, unknown> | undefined {
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) {
    if (knownKeys.has(k) || LAYOUT_FORBIDDEN_KEYS.has(k) || v === undefined) {
      continue;
    }
    Object.defineProperty(extra, k, {
      value: cloneLayoutUnknownValue(v),
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return Object.keys(extra).length > 0 ? extra : undefined;
}

/**
 * 构建可序列化的自定义配列对象，完整保留顶层及单键上的所有未知扩展字段（防止旧版/外部字段在保存时丢失）。
 */
export function toSerializableCustomLayout(
  layout: KeyboardLayout,
): Record<string, unknown> {
  const normalized = ensureLayoutKeyIds(layout);
  const topExtra = extractLayoutUnknownFields(
    normalized as unknown as Record<string, unknown>,
    KNOWN_LAYOUT_KEYS,
  );
  const serializedKeys = normalized.keys.map((keyDef) => {
    const keyExtra = extractLayoutUnknownFields(
      keyDef as unknown as Record<string, unknown>,
      KNOWN_KEYDEF_KEYS,
    );
    return {
      ...(keyDef.id !== undefined ? { id: keyDef.id } : {}),
      ...(keyDef.matrix !== undefined ? { matrix: [...keyDef.matrix] } : {}),
      code: keyDef.code,
      label: keyDef.label,
      ...(keyDef.subLabel !== undefined ? { subLabel: keyDef.subLabel } : {}),
      x: keyDef.x,
      y: keyDef.y,
      w: keyDef.w,
      h: keyDef.h,
      ...(keyDef.x2 !== undefined ? { x2: keyDef.x2 } : {}),
      ...(keyDef.y2 !== undefined ? { y2: keyDef.y2 } : {}),
      ...(keyDef.w2 !== undefined ? { w2: keyDef.w2 } : {}),
      ...(keyDef.h2 !== undefined ? { h2: keyDef.h2 } : {}),
      ...(keyDef.r !== undefined ? { r: keyDef.r } : {}),
      ...(keyDef.rx !== undefined ? { rx: keyDef.rx } : {}),
      ...(keyDef.ry !== undefined ? { ry: keyDef.ry } : {}),
      ...(keyDef.d === true ? { d: true } : {}),
      ...(keyDef.isModifier ? { isModifier: true } : {}),
      ...(keyDef.modifier !== undefined ? { modifier: keyDef.modifier } : {}),
      ...(keyExtra ?? {}),
    };
  });
  return {
    version: 1,
    id: normalized.id,
    name: normalized.name,
    width: normalized.width,
    height: normalized.height,
    source: normalized.source ?? "kle",
    keys: serializedKeys,
    ...(normalized.layers && normalized.layers.length > 0
      ? { layers: normalized.layers }
      : {}),
    ...(normalized.manualMappings && normalized.manualMappings.length > 0
      ? { manualMappings: normalized.manualMappings }
      : {}),
    ...(normalized.viaMeta ? { viaMeta: normalized.viaMeta } : {}),
    ...(topExtra ?? {}),
  };
}

export function serializeCustomLayout(layout: KeyboardLayout): string {
  return JSON.stringify(toSerializableCustomLayout(layout), null, 2);
}

export function parseCustomLayoutJson(raw: string): KeyboardLayout {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new KleParseError(`自定义配列 JSON 解析失败：${detail}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new KleParseError("自定义配列文件内容必须是 JSON 对象");
  }
  const obj = parsed as Record<string, unknown>;
  if (typeof obj["id"] !== "string" || !obj["id"].trim()) {
    throw new KleParseError("自定义配列缺少有效的 id 字段");
  }
  if (typeof obj["name"] !== "string" || !obj["name"].trim()) {
    throw new KleParseError("自定义配列缺少有效的 name 字段");
  }
  if (
    typeof obj["width"] !== "number" ||
    !Number.isFinite(obj["width"]) ||
    obj["width"] <= 0
  ) {
    throw new KleParseError("自定义配列缺少有效的 width 字段");
  }
  if (
    typeof obj["height"] !== "number" ||
    !Number.isFinite(obj["height"]) ||
    obj["height"] <= 0
  ) {
    throw new KleParseError("自定义配列缺少有效的 height 字段");
  }
  if (!Array.isArray(obj["keys"]) || obj["keys"].length === 0) {
    throw new KleParseError("自定义配列 keys 必须是非空数组");
  }

  const keys: KeyDef[] = obj["keys"].map((item, idx) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new KleParseError(`自定义配列第 ${idx + 1} 个按键格式无效`);
    }
    const k = item as Record<string, unknown>;
    if (
      typeof k["code"] !== "string" ||
      typeof k["label"] !== "string" ||
      typeof k["x"] !== "number" ||
      typeof k["y"] !== "number" ||
      typeof k["w"] !== "number" ||
      typeof k["h"] !== "number"
    ) {
      throw new KleParseError(`自定义配列第 ${idx + 1} 个按键缺少必填几何或 code 字段`);
    }
    const mod =
      typeof k["modifier"] === "string" &&
      (MODIFIER_ORDER as readonly string[]).includes(k["modifier"])
        ? k["modifier"]
        : inferModifierFromCode(k["code"]);

    const keyExtra = extractLayoutUnknownFields(k, KNOWN_KEYDEF_KEYS);
    const matrix = parseOptionalMatrix(k["matrix"]);
    return {
      ...(typeof k["id"] === "string" && k["id"].trim()
        ? { id: k["id"].trim() }
        : {}),
      ...(matrix ? { matrix } : {}),
      code: k["code"],
      label: k["label"],
      ...(typeof k["subLabel"] === "string" ? { subLabel: k["subLabel"] } : {}),
      x: k["x"],
      y: k["y"],
      w: k["w"],
      h: k["h"],
      ...(typeof k["x2"] === "number" ? { x2: k["x2"] } : {}),
      ...(typeof k["y2"] === "number" ? { y2: k["y2"] } : {}),
      ...(typeof k["w2"] === "number" ? { w2: k["w2"] } : {}),
      ...(typeof k["h2"] === "number" ? { h2: k["h2"] } : {}),
      ...(typeof k["r"] === "number" ? { r: k["r"] } : {}),
      ...(typeof k["rx"] === "number" ? { rx: k["rx"] } : {}),
      ...(typeof k["ry"] === "number" ? { ry: k["ry"] } : {}),
      ...(k["d"] === true ? { d: true } : {}),
      ...(mod ? { isModifier: true, modifier: mod } : {}),
      ...(keyExtra ?? {}),
    };
  });

  const topExtra = extractLayoutUnknownFields(obj, KNOWN_LAYOUT_KEYS);
  const layers = parseOptionalLayers(obj["layers"]);
  const manualMappings = parseOptionalManualMappings(obj["manualMappings"]);
  const viaMeta = parseOptionalViaMeta(obj["viaMeta"]);
  const result: KeyboardLayout = {
    id: obj["id"].trim(),
    name: obj["name"].trim(),
    width: obj["width"],
    height: obj["height"],
    keys,
    source: obj["source"] === "builtin" ? "builtin" : "kle",
    ...(layers ? { layers } : {}),
    ...(manualMappings ? { manualMappings } : {}),
    ...(viaMeta ? { viaMeta } : {}),
  };
  if (topExtra) {
    Object.assign(result, topExtra);
  }
  return ensureLayoutKeyIds(result);
}
