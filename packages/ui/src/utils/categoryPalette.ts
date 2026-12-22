/**
 * 12 档高对比分类语义色板（浅色/深色主题共用单一事实源）。
 * - 后续调整配色只需修改本文件；
 * - C0..C7 为高区分度优先色相（常规 <= 8 分类软件默认优先落入），C8..C11 为扩展色槽；
 * - C9 采用橄榄绿（Olive），与蓝/紫/青/橙拉开色差，避免 Premiere 内「项目面板」与「编辑/播放」撞红；
 * - 所有槽位均满足：浅色/深色胶囊文字 vs 底色 >= 4.5:1，色点 vs 面板底色 >= 3.0:1；
 * - 用户自定义的 categoryColors 永远优先，不受本色板影响。
 */
export interface CategoryPaletteSlot {
  readonly index: number;
  readonly name: string;
  readonly lightFg: string;
  readonly lightBg: string;
  readonly darkFg: string;
  readonly darkBg: string;
}

export const CATEGORY_PALETTE_12: readonly CategoryPaletteSlot[] = [
  { index: 0, name: "blue", lightFg: "#1d4f91", lightBg: "#dbe8fb", darkFg: "#7aa7e8", darkBg: "#162840" },
  { index: 1, name: "orange", lightFg: "#9a3412", lightBg: "#ffedd5", darkFg: "#f59e0b", darkBg: "#331d0c" },
  { index: 2, name: "violet", lightFg: "#5b21b6", lightBg: "#ede9fe", darkFg: "#a78bfa", darkBg: "#24153d" },
  { index: 3, name: "green", lightFg: "#15803d", lightBg: "#dcfce7", darkFg: "#4ade80", darkBg: "#112e1d" },
  { index: 4, name: "rose", lightFg: "#be123c", lightBg: "#ffe4e6", darkFg: "#fb7185", darkBg: "#38121e" },
  { index: 5, name: "teal", lightFg: "#0f766e", lightBg: "#ccfbf1", darkFg: "#2dd4bf", darkBg: "#0e2e2c" },
  { index: 6, name: "amber", lightFg: "#a16207", lightBg: "#fef9c3", darkFg: "#facc15", darkBg: "#2e260c" },
  { index: 7, name: "slate", lightFg: "#334155", lightBg: "#e2e8f0", darkFg: "#94a3b8", darkBg: "#1c2430" },
  { index: 8, name: "sky", lightFg: "#0369a1", lightBg: "#e0f2fe", darkFg: "#38bdf8", darkBg: "#0e293b" },
  { index: 9, name: "olive", lightFg: "#4d5d2b", lightBg: "#edf2e1", darkFg: "#a3b86c", darkBg: "#212915" },
  { index: 10, name: "magenta", lightFg: "#86198f", lightBg: "#fae8ff", darkFg: "#e879f9", darkBg: "#311235" },
  { index: 11, name: "crimson", lightFg: "#b91c1c", lightBg: "#fee2e2", darkFg: "#f87171", darkBg: "#361313" },
] as const;

export const CATEGORY_SLOT_COUNT = CATEGORY_PALETTE_12.length;

/** 精选高可读分类色板（供颜色选择器色块展示） */
export const CATEGORY_COLOR_SWATCHES: readonly string[] = CATEGORY_PALETTE_12.map(
  (s) => s.lightFg,
);

/**
 * 已知分类的固定锚定槽位（跨软件稳定映射）。
 * 同一软件内若出现冲突，由 allocateCategorySlots() 按分类 key 稳定排序后顺延到空闲槽位；
 * 若某个软件内存在低色差组合，仅在该软件内做确定性槽位互换（见 APP_CATEGORY_SLOT_OVERRIDES）。
 */
export const ANCHORED_CATEGORY_SLOTS: Readonly<Record<string, number>> = {
  文件: 0,
  编辑: 1,
  视图: 2,
  工具: 3,
  变换: 3,
  重构: 3,
  标签页: 3,
  建模: 4,
  图层: 4,
  调试: 4,
  播放: 4,
  物体: 5,
  调色: 5,
  导航: 5,
  标记: 5,
  选择: 6,
  选区: 6,
  搜索: 6,
  时间轴: 6,
  草图: 3,
  动画: 7,
  终端: 7,
  剪辑: 7,
  效果: 10,
  项目面板: 9,
};

/**
 * 单软件内确定性槽位互换规则（仅在对应软件内生效，不影响其他软件与用户自定义颜色）：
 * - Premiere Pro 10 分类同时含「文件(C0)」「编辑(C1)」「播放(C4)」「效果」「项目面板」，
 *   将「效果」锚定到 C10、「项目面板」锚定到 C9（橄榄绿），避免与「编辑/播放」撞红。
 */
export const APP_CATEGORY_SLOT_OVERRIDES: Readonly<
  Record<string, Readonly<Record<string, number>>>
> = {
  "premiere pro": {
    效果: 10,
    项目面板: 9,
  },
  premiere: {
    效果: 10,
    项目面板: 9,
  },
};
