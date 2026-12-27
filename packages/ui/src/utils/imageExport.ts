import type { TextWidthMeasurer } from "@mamekeynote/core";
import type { ExportImageScale } from "./deviceSettings.js";

let cachedCanvasCtx: CanvasRenderingContext2D | null | undefined;

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (cachedCanvasCtx !== undefined) {
    return cachedCanvasCtx;
  }
  if (typeof document === "undefined") {
    cachedCanvasCtx = null;
    return null;
  }
  try {
    const canvas = document.createElement("canvas");
    cachedCanvasCtx = canvas.getContext("2d");
  } catch {
    cachedCanvasCtx = null;
  }
  return cachedCanvasCtx;
}

/**
 * 浏览器 / WebView 环境的 Canvas 2D 文本宽度测量器，用于注入 core 的 renderKeymapSvg。
 * 若运行环境不支持 Canvas（如 jsdom 测试），返回 undefined 由 core 自动回退 CJK 估算算法。
 */
export function getBrowserTextMeasurer(): TextWidthMeasurer | undefined {
  const ctx = getMeasureContext();
  if (!ctx) return undefined;
  const resolveCssFontFamily = (raw: string): string => {
    if (!raw.includes("var(") || typeof window === "undefined") return raw;
    const rootStyle = window.getComputedStyle(document.documentElement);
    return raw.replace(/var\((--[a-zA-Z0-9-]+)(?:\s*,\s*([^)]+))?\)/g, (_m, varName: string, fallback?: string) => {
      const val = rootStyle.getPropertyValue(varName).trim();
      return val || (fallback ? fallback.trim() : "sans-serif");
    });
  };
  return (text: string, fontSizePx: number, fontFamily: string): number => {
    const resolvedFamily = resolveCssFontFamily(fontFamily);
    ctx.font = `600 ${fontSizePx}px ${resolvedFamily}`;
    return ctx.measureText(text).width;
  };
}

/**
 * 将独立 SVG 字符串按指定倍率（1x / 2x / 3x）光栅化为 PNG Blob。
 */
export async function svgToPngBlob(
  svg: string,
  width: number,
  height: number,
  scale: ExportImageScale,
): Promise<Blob> {
  if (typeof document === "undefined" || typeof Image === "undefined") {
    throw new Error("当前运行环境不支持 Canvas 图片渲染");
  }

  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("SVG 图像加载失败，无法转换为 PNG"));
      image.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("无法创建 2D Canvas 上下文");
    }
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/png");
    });
    if (!pngBlob) {
      throw new Error("Canvas 导出 PNG 失败");
    }
    return pngBlob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * 尝试将 PNG Blob 写入系统剪贴板；若平台不支持 ClipboardItem 或被浏览器拒绝则返回 false（由调用方降级保存文件）。
 */
export async function copyPngBlobToClipboard(blob: Blob): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== "function" ||
    typeof ClipboardItem === "undefined"
  ) {
    return false;
  }
  try {
    await navigator.clipboard.write([
      new ClipboardItem({ "image/png": blob }),
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function blobToUint8Array(blob: Blob): Promise<Uint8Array> {
  const buf = await blob.arrayBuffer();
  return new Uint8Array(buf);
}
