export type FontWeightRole = "regular" | "medium" | "emphasis";

export type TypographyRole =
  | "page-title"
  | "section-title"
  | "group-title"
  | "body"
  | "caption"
  | "metric"
  | "compact";

export interface TypographySpec {
  readonly role: TypographyRole;
  readonly fontSizeRem: string;
  readonly lineHeightRem: string;
  readonly defaultWeight: FontWeightRole;
}

export const FONT_WEIGHTS: Record<FontWeightRole, number> = {
  regular: 400,
  medium: 500,
  emphasis: 600,
};

export const FONT_FAMILIES = {
  sans: '"Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", "PingFang SC", "IBM Plex Sans", system-ui, -apple-system, sans-serif',
  mono: '"Cascadia Mono", "IBM Plex Mono", "JetBrains Mono", "SFMono-Regular", Consolas, monospace',
} as const;

export const TYPOGRAPHY_ROLES: Record<TypographyRole, TypographySpec> = {
  "page-title": {
    role: "page-title",
    fontSizeRem: "1.125rem",
    lineHeightRem: "1.5rem",
    defaultWeight: "emphasis",
  },
  "section-title": {
    role: "section-title",
    fontSizeRem: "1rem",
    lineHeightRem: "1.375rem",
    defaultWeight: "emphasis",
  },
  "group-title": {
    role: "group-title",
    fontSizeRem: "0.9375rem",
    lineHeightRem: "1.25rem",
    defaultWeight: "emphasis",
  },
  body: {
    role: "body",
    fontSizeRem: "0.875rem",
    lineHeightRem: "1.25rem",
    defaultWeight: "regular",
  },
  caption: {
    role: "caption",
    fontSizeRem: "0.75rem",
    lineHeightRem: "1.125rem",
    defaultWeight: "medium",
  },
  metric: {
    role: "metric",
    fontSizeRem: "1.5rem",
    lineHeightRem: "1.75rem",
    defaultWeight: "emphasis",
  },
  compact: {
    role: "compact",
    fontSizeRem: "0.625rem",
    lineHeightRem: "0.875rem",
    defaultWeight: "medium",
  },
};

export const GEOMETRY_TOKENS = {
  "--qp-radius-panel": "14px",
  "--qp-radius-control": "10px",
  "--qp-radius-button": "8px",
  "--qp-radius-chip": "8px",
  "--qp-space-page": "20px",
  "--qp-space-section": "16px",
  "--qp-space-group": "12px",
  "--qp-row-height": "38px",
  "--qp-titlebar-height": "36px",
  "--qp-scrollbar-size": "6px",
  "--qp-motion-fast": "120ms",
  "--qp-motion-base": "180ms",
  "--qp-motion-ease": "cubic-bezier(0.2, 0, 0, 1)",
} as const;
