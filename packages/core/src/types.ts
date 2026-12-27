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
  /** 可选：查阅状态按前台进程自动匹配的可执行文件名列表（小写，如 ["blender.exe", "code.exe"]） */
  matchProcesses?: string[];
  bindings: Binding[];
}

export type LayerSwitchKind = "mo" | "tg" | "to" | "tt" | "lt" | "osl" | "df";

export interface LayerSwitchSpec {
  readonly kind: LayerSwitchKind;
  readonly targetLayer: number;
}

export interface LayerKeyAction {
  /** 该层此物理位置输出的逻辑键（KeyboardEvent.code） */
  readonly code?: string;
  /** 可选：该层此物理位置输出时附带的修饰键集合（如 MEH(KC_P) -> ["Ctrl","Shift","Alt"]） */
  readonly mods?: readonly StandardModifier[];
  /** 可选显示名（未填时由 code/mods 推导） */
  readonly label?: string;
  /** 透明穿透（KC_TRNS / &trans），在当前激活层集合内向下穿透 */
  readonly transparent?: boolean;
  /** 明确空键（KC_NO / &none），阻断穿透 */
  readonly blocked?: boolean;
  /** 无法识别的固件键码（宏、自定义、未知 QK_* 等），不强行降级为普通键 */
  readonly unrecognized?: boolean;
  /** 原始固件键码文本（如 "MEH(KC_P)"、"0x0313"、"MACRO(0)"），便于未来升级解析器重解读 */
  readonly rawToken?: string;
  /** 若该位置为换层键，声明换层方式与目标层（LT 可同时具备 code 与 layerSwitch） */
  readonly layerSwitch?: LayerSwitchSpec;
}

export interface KeyboardLayoutLayer {
  readonly index: number;
  readonly name?: string;
  /** 以物理键稳定 id（如 "0,4" 或 "k:..."）为键，严禁使用 layout.keys 下标 */
  readonly keys: Readonly<Record<string, LayerKeyAction>>;
}

export interface ManualKeyTrigger {
  readonly keyId: string;
  readonly kind: LayerSwitchKind;
}

export interface ManualKeyMapping {
  /** 目标逻辑键（如 "F1"） */
  readonly code: string;
  readonly triggers: readonly ManualKeyTrigger[];
  readonly targetKeyId: string;
  readonly layerIndex?: number;
}

/**
 * 单个按键的几何与标识定义。
 * 支持标准矩形（x / y / w / h，单位 u）以及 KLE 异形键（x2 / y2 / w2 / h2）、
 * 旋转（r / rx / ry）与装饰键（d）。
 */
export interface KeyDef {
  /** 物理键稳定标识（有矩阵坐标时为 "行,列"，否则按物理坐标与基础键值确定性生成） */
  id?: string;
  /** 可选硬件矩阵坐标 [row, col] */
  matrix?: readonly [number, number];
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

export interface ViaLayoutMeta {
  readonly vendorId?: string;
  readonly productId?: string;
  readonly vendorProductId?: number;
  readonly matrix?: {
    readonly rows: number;
    readonly cols: number;
  };
  /** 若来源为 QMK info.json，记录选中的物理布局名称（如 LAYOUT_all） */
  readonly qmkLayoutName?: string;
}

export interface KeyboardLayout {
  id: string;
  name: string;
  width: number;
  height: number;
  keys: readonly KeyDef[];
  source?: "builtin" | "kle";
  /** 可选：多层键盘的各层键值表（按稳定 keyDef.id 索引） */
  layers?: readonly KeyboardLayoutLayer[];
  /** 可选：用户在配列中手动补充的逻辑键换层路径（不写入快捷键文件） */
  manualMappings?: readonly ManualKeyMapping[];
  /** 可选：VIA / QMK 键盘定义元数据（VID/PID、矩阵行列数等，用于备份一致性校验） */
  viaMeta?: ViaLayoutMeta;
}

export type SearchMatchField =
  | "action"
  | "note"
  | "category"
  | "code"
  | "label"
  | "path";

export interface SearchMatch {
  binding: Binding;
  layerKey: string;
  layerLabel: string;
  keyLabel: string;
  matchedFields: SearchMatchField[];
  /** 可选：经由换层可达时的路径简写（如 "TT1+T"） */
  accessPathLabel?: string;
  /** 可选：经由换层可达时的目标配列层号（如 1） */
  accessLayerIndex?: number;
}

export type SnapshotReason =
  | "before-delete"
  | "before-clear-layer"
  | "before-import"
  | "before-delete-app"
  | "before-restore"
  | "periodic"
  | "before-switch"
  | "before-exit";

export interface KeymapSnapshotMeta {
  readonly id: string;
  readonly fileName: string;
  readonly createdAt: string;
  readonly reason: SnapshotReason;
  readonly bindingCount: number;
  readonly bytes: number;
}

export interface SaveSnapshotOptions {
  readonly reason: SnapshotReason;
  readonly maxCount?: number;
  readonly maxTotalBytes?: number;
}

/**
 * 存储抽象接口。
 * 必选方法仅包含 list / load / save，保证桌面端与未来 Obsidian 插件都能轻量实现；
 * 可选方法用于外部修改冲突覆盖、数据目录管理与自动历史快照。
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
  saveSnapshot?(
    name: string,
    data: Keymap,
    options: SaveSnapshotOptions,
  ): Promise<KeymapSnapshotMeta | null>;
  listSnapshots?(name: string): Promise<KeymapSnapshotMeta[]>;
  loadSnapshot?(name: string, snapshotId: string): Promise<Keymap>;
  listActivityFiles?(): Promise<{
    readonly dataDir: string;
    readonly entries: readonly string[];
    readonly hasSyncMarker: boolean;
  }>;
  readActivityFile?(fileName: string): Promise<string | null>;
  writeActivityFile?(fileName: string, content: string): Promise<void>;
  renameActivityFile?(fromName: string, toName: string): Promise<void>;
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
