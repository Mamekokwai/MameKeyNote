import { describe, expect, it } from "vitest";
import { COLOR_SCHEMES, deriveThemeTokens, type ThemeVariant } from "../src/index.js";

function parseColor(raw: string): [number, number, number, number] {
  const s = raw.trim();
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    const full =
      hex.length === 3
        ? hex
            .split("")
            .map((c) => c + c)
            .join("")
        : hex;
    return [
      Number.parseInt(full.slice(0, 2), 16),
      Number.parseInt(full.slice(2, 4), 16),
      Number.parseInt(full.slice(4, 6), 16),
      1,
    ];
  }
  const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!m) throw new Error(`Unsupported color format: ${raw}`);
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] ? Number(m[4]) : 1];
}

function compositeOver(fg: string, bg: string): [number, number, number] {
  const [fr, fg2, fb, fa] = parseColor(fg);
  const [br, bg2, bb] = parseColor(bg);
  return [
    Math.round(fr * fa + br * (1 - fa)),
    Math.round(fg2 * fa + bg2 * (1 - fa)),
    Math.round(fb * fa + bb * (1 - fa)),
  ];
}

function relLuminance([r, g, b]: [number, number, number]): number {
  const toLin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function contrastRatio(fgRgb: [number, number, number], bgRgb: [number, number, number]): number {
  const l1 = relLuminance(fgRgb);
  const l2 = relLuminance(bgRgb);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return Number(((hi + 0.05) / (lo + 0.05)).toFixed(2));
}

describe("theme bound keycap action contrast audit (WCAG AA >= 4.5:1)", () => {
  it("ensures every light and dark scheme meets >= 4.5:1 for bound keycap action text", () => {
    const report: string[] = [];
    const failures: string[] = [];

    for (const variant of ["light", "dark"] as ThemeVariant[]) {
      for (const scheme of COLOR_SCHEMES) {
        const tokens = deriveThemeTokens(variant, scheme);
        const panelBg = tokens["--qp-bg-panel"];
        const boundBg = compositeOver(tokens["--qp-accent-muted"], panelBg);
        const textFg = compositeOver(tokens["--qp-text-primary"], panelBg);
        const ratio = contrastRatio(textFg, boundBg);
        report.push(`${variant}/${scheme}: ${ratio}:1`);
        if (ratio < 4.5) {
          failures.push(`${variant}/${scheme}=${ratio}:1`);
        }
      }
    }

    console.log("[theme-contrast-audit]\n" + report.join("\n"));
    expect(failures).toEqual([]);
  });
});
