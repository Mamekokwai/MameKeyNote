const CATEGORY_SLOT_COUNT = 6;

export interface CategoryColorVars {
  readonly bgVar: string;
  readonly fgVar: string;
  readonly slot: number;
}

/**
 * 按分类名稳定分配 6 组 Quiet Pro 语义分类色变量（--qp-cat-0..5）。
 * 常见中文分类优先锚定到与设计稿一致的色槽，其余自由填写分类通过 FNV-1a 哈希稳定映射。
 */
const ANCHORED_CATEGORIES: Record<string, number> = {
  文件: 0,
  编辑: 1,
  视图: 2,
  建模: 3,
  草图: 3,
  调试: 4,
  导航: 5,
  终端: 5,
};

function hashCategoryName(name: string): number {
  let hash = 2166136261;
  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % CATEGORY_SLOT_COUNT;
}

export function getCategoryColorVars(category: string): CategoryColorVars {
  const trimmed = category.trim();
  if (!trimmed) {
    return {
      bgVar: "var(--qp-accent-muted)",
      fgVar: "var(--qp-accent-default)",
      slot: -1,
    };
  }
  const slot = ANCHORED_CATEGORIES[trimmed] ?? hashCategoryName(trimmed);
  return {
    bgVar: `var(--qp-cat-${slot}-bg)`,
    fgVar: `var(--qp-cat-${slot}-fg)`,
    slot,
  };
}
