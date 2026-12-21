import type { ResolvedLocale } from "./i18n.js";

export const MODIFIER_ORDER = ["Ctrl", "Shift", "Alt", "Meta"] as const;

export type StandardModifier = (typeof MODIFIER_ORDER)[number];

/**
 * 修饰键：标准修饰键（Ctrl / Shift / Alt / Meta）或自定义按键 KeyboardEvent.code（如 Space / CapsLock）。
 */
export type Modifier = StandardModifier | (string & {});

/** 单个绑定在某一语言下的完整操作名、说明与简化描述。 */
export interface BindingLocaleText {
  action?: string;
  note?: string;
  short?: string;
}

export type BindingI18n = Partial<Record<ResolvedLocale, BindingLocaleText>>;

export type CategoryLocaleLabels = Partial<Record<ResolvedLocale, string>>;
export type CategoryLabelsMap = Record<string, CategoryLocaleLabels>;

export interface Binding {
  mods: Modifier[];
  code: string;
  action: string;
  note: string;
  category: string;
  /** 可选多语言文本（zh / en 各自独立存放 action、note、short） */
  i18n?: BindingI18n;
}

export interface Keymap {
  version: 1;
  app: string;
  layout: string;
  /** 可选：显式声明基础字段（binding.action / binding.note）的语种；未声明时编辑绝不盲目覆盖基础字段 */
  defaultLocale?: ResolvedLocale;
  /** 可选自定义修饰键列表（KeyboardEvent.code，如 ["Space"]） */
  customModifiers?: string[];
  /** 可选分类自定义颜色映射（分类名 -> #rrggbb） */
  categoryColors?: Record<string, string>;
  /** 可选分类多语言显示名映射（分类键 -> { zh?: string, en?: string }） */
  categoryLabels?: CategoryLabelsMap;
  bindings: Binding[];
}

/**
 * 单个按键的几何与标识定义。
 * 支持标准矩形（x / y / w / h，单位 u）以及 KLE 异形键（x2 / y2 / w2 / h2）、
 * 旋转（r / rx / ry）与装饰键（d）。
 */
export interface KeyDef {
  code: string;
  label: string;
  subLabel?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  x2?: number;
  y2?: number;
  w2?: number;
  h2?: number;
  r?: number;
  rx?: number;
  ry?: number;
  d?: boolean;
  isModifier?: boolean;
  modifier?: Modifier;
}

export interface KeyboardLayout {
  id: string;
  name: string;
  width: number;
  height: number;
  keys: readonly KeyDef[];
  source?: "builtin" | "kle";
}

export type SearchMatchField =
  | "action"
  | "note"
  | "category"
  | "code"
  | "label";

export interface SearchMatch {
  binding: Binding;
  layerKey: string;
  layerLabel: string;
  keyLabel: string;
  matchedFields: SearchMatchField[];
}

/**
 * 存储抽象接口。
 * 必选方法仅包含 list / load / save，保证桌面端与未来 Obsidian 插件都能轻量实现；
 * 可选方法用于外部修改冲突覆盖与数据目录管理。
 */
export interface Storage {
  list(): Promise<string[]>;
  load(name: string): Promise<Keymap>;
  save(name: string, data: Keymap): Promise<void>;
  forceSave?(name: string, data: Keymap): Promise<void>;
  remove?(name: string): Promise<void>;
  rename?(oldName: string, newName: string, data: Keymap): Promise<void>;
  getDataDir?(): Promise<string>;
  chooseDataDir?(): Promise<string | null>;
  resetDataDir?(): Promise<string>;
}

export class KeymapValidationError extends Error {
  readonly issues: string[];

  constructor(message: string, issues: string[] = []) {
    super(message);
    this.name = "KeymapValidationError";
    this.issues = issues;
  }
}

export class StorageConflictError extends Error {
  readonly fileName: string;

  constructor(fileName: string, message?: string) {
    super(
      message ??
        `文件「${fileName}.json」已被外部程序修改，请选择重新载入或覆盖保存`,
    );
    this.name = "StorageConflictError";
    this.fileName = fileName;
  }
}
