import { useCallback, useState } from "react";
import {
  collectSortedLayers,
  renderKeymapSvg,
  type KeyboardLayout,
  type Keymap,
  type Modifier,
  type ResolvedLocale,
} from "@mamekeynote/core";
import type { ExportImageParams } from "../components/ExportImageModal.js";
import { pickText } from "../i18n/index.js";
import {
  resolveExportTheme,
  type DeviceSettings,
} from "../utils/deviceSettings.js";
import type { ThemeVariant } from "../theme/presets.js";
import {
  blobToUint8Array,
  copyPngBlobToClipboard,
  getBrowserTextMeasurer,
  svgToPngBlob,
} from "../utils/imageExport.js";

export interface AppNotice {
  tone: "ready" | "warning" | "danger";
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  autoDismissMs?: number;
}

export interface UseImageExportActionsOptions {
  keymap: Keymap | null;
  currentAppFile: string | null;
  layout: KeyboardLayout;
  activeMods: readonly Modifier[];
  activeLayoutLayer?: number;
  deviceSettings: DeviceSettings;
  resolvedLocale: ResolvedLocale;
  resolvedThemeVariant?: ThemeVariant;
  exportPngToFile?: (
    fileName: string,
    pngBytes: Uint8Array,
  ) => Promise<string | null>;
  exportSvgToFile?: (
    fileName: string,
    svgText: string,
  ) => Promise<string | null>;
  onUpdateDeviceSettings: (patch: Partial<DeviceSettings>) => void;
  onNotice: (notice: AppNotice) => void;
  onCloseModal: () => void;
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function useImageExportActions({
  keymap,
  currentAppFile,
  layout,
  activeMods,
  activeLayoutLayer = 0,
  deviceSettings,
  resolvedLocale,
  resolvedThemeVariant,
  exportPngToFile,
  exportSvgToFile,
  onUpdateDeviceSettings,
  onNotice,
  onCloseModal,
}: UseImageExportActionsOptions) {
  const [exportImageBusy, setExportImageBusy] = useState(false);
  const t = useCallback(
    (zh: string, en: string) => pickText(resolvedLocale, zh, en),
    [resolvedLocale],
  );

  const renderSvgForParams = useCallback(
    (targetKeymap: Keymap, params: ExportImageParams) => {
      const layers =
        params.scope === "current-only"
          ? [activeMods]
          : collectSortedLayers(targetKeymap);
      return renderKeymapSvg({
        keymap: targetKeymap,
        layout,
        layers,
        compactMode: params.compactMode,
        sparseLayerCompact: deviceSettings.sparseLayerCompact,
        sparseLayerThreshold: deviceSettings.sparseLayerThreshold,
        includeList: params.includeList,
        compactList: deviceSettings.compactList,
        listColumns: deviceSettings.listColumns,
        listViewOptions: deviceSettings.listViewOptions,
        showNotes: deviceSettings.showNotes,
        fourCharMode: deviceSettings.fourCharMode,
        showSubLabels: deviceSettings.showSubLabels,
        locale: resolvedLocale,
        activeLayoutLayer,
        showTransparentBindings: deviceSettings.showTransparentBindings,
        showMouseIcons: deviceSettings.showMouseIcons,
        theme: resolveExportTheme(params.theme, resolvedThemeVariant),
        omitModifierPrefix: deviceSettings.omitModifierPrefix,
        keycapStyle: deviceSettings.keycapStyle,
        boundKeyStyle: deviceSettings.boundKeyStyle,
        keycapRadius: deviceSettings.keycapRadius,
        keyGap: deviceSettings.keyGap,
        listItemStyle: deviceSettings.listItemStyle,
        showCategoryDot: deviceSettings.showCategoryDot,
        keyboardScale: deviceSettings.keyboardScale,
        keycapGrid: deviceSettings.keycapGrid,
        fonts: {
          keyLabel: deviceSettings.keyLabelFont,
          keyAction: deviceSettings.keyActionFont,
          list: deviceSettings.listFont,
        },
        measureTextWidth: getBrowserTextMeasurer(),
      });
    },
    [
      activeLayoutLayer,
      activeMods,
      deviceSettings,
      layout,
      resolvedLocale,
      resolvedThemeVariant,
    ],
  );

  const handleCopyPng = useCallback(
    (params: ExportImageParams) => {
      if (!keymap) return;
      onUpdateDeviceSettings({
        exportScale: params.scale,
        exportTheme: params.theme,
      });
      setExportImageBusy(true);
      const rendered = renderSvgForParams(keymap, params);
      void svgToPngBlob(
        rendered.svg,
        rendered.width,
        rendered.height,
        params.scale,
      )
        .then(async (blob) => {
          const ok = await copyPngBlobToClipboard(blob);
          onCloseModal();
          if (ok) {
            onNotice({
              tone: "ready",
              message: t(
                `已复制图片到剪贴板（${rendered.layerCount} 层 · ${params.scale}x）`,
                `Copied image to clipboard (${rendered.layerCount} ${rendered.layerCount === 1 ? "layer" : "layers"} · ${params.scale}x)`,
              ),
            });
          } else {
            onNotice({
              tone: "warning",
              message: t(
                "当前环境不支持剪贴板图片写入，请点击「导出图片 → 导出 PNG」保存文件。",
                "Clipboard image copy is not supported here. Use \"Export Image → Export PNG\" to save the file.",
              ),
            });
          }
        })
        .catch((error) => {
          const detail = error instanceof Error ? error.message : String(error);
          onNotice({
            tone: "danger",
            message: t(`复制图片失败：${detail}`, `Failed to copy image: ${detail}`),
          });
        })
        .finally(() => setExportImageBusy(false));
    },
    [keymap, onCloseModal, onNotice, onUpdateDeviceSettings, renderSvgForParams, t],
  );

  const handleExportPng = useCallback(
    (params: ExportImageParams) => {
      if (!keymap || !currentAppFile) return;
      onUpdateDeviceSettings({
        exportScale: params.scale,
        exportTheme: params.theme,
      });
      setExportImageBusy(true);
      const rendered = renderSvgForParams(keymap, params);
      void svgToPngBlob(
        rendered.svg,
        rendered.width,
        rendered.height,
        params.scale,
      )
        .then(async (blob) => {
          const bytes = await blobToUint8Array(blob);
          const fileStem = `${currentAppFile}-${params.scale}x`;
          if (exportPngToFile) {
            const savedPath = await exportPngToFile(fileStem, bytes);
            if (savedPath) {
              onCloseModal();
              onNotice({
                tone: "ready",
                message: t(
                  `已导出 PNG 图片至：${savedPath}`,
                  `Exported PNG image to: ${savedPath}`,
                ),
              });
            }
            return;
          }
          triggerBlobDownload(blob, `${fileStem}.png`);
          onCloseModal();
          onNotice({
            tone: "ready",
            message: t(
              `已触发下载 ${fileStem}.png`,
              `Download started: ${fileStem}.png`,
            ),
          });
        })
        .catch((error) => {
          const detail = error instanceof Error ? error.message : String(error);
          onNotice({
            tone: "danger",
            message: t(`导出 PNG 失败：${detail}`, `Failed to export PNG: ${detail}`),
          });
        })
        .finally(() => setExportImageBusy(false));
    },
    [
      currentAppFile,
      exportPngToFile,
      keymap,
      onCloseModal,
      onNotice,
      onUpdateDeviceSettings,
      renderSvgForParams,
      t,
    ],
  );

  const handleExportSvg = useCallback(
    (params: ExportImageParams) => {
      if (!keymap || !currentAppFile) return;
      onUpdateDeviceSettings({
        exportScale: params.scale,
        exportTheme: params.theme,
      });
      setExportImageBusy(true);
      const rendered = renderSvgForParams(keymap, params);
      void (async () => {
        if (exportSvgToFile) {
          const savedPath = await exportSvgToFile(currentAppFile, rendered.svg);
          if (savedPath) {
            onCloseModal();
            onNotice({
              tone: "ready",
              message: t(
                `已导出 SVG 矢量图至：${savedPath}`,
                `Exported SVG vector to: ${savedPath}`,
              ),
            });
          }
          return;
        }
        const blob = new Blob([rendered.svg], {
          type: "image/svg+xml;charset=utf-8",
        });
        triggerBlobDownload(blob, `${currentAppFile}.svg`);
        onCloseModal();
        onNotice({
          tone: "ready",
          message: t(
            `已触发下载 ${currentAppFile}.svg`,
            `Download started: ${currentAppFile}.svg`,
          ),
        });
      })()
        .catch((error) => {
          const detail = error instanceof Error ? error.message : String(error);
          onNotice({
            tone: "danger",
            message: t(`导出 SVG 失败：${detail}`, `Failed to export SVG: ${detail}`),
          });
        })
        .finally(() => setExportImageBusy(false));
    },
    [
      currentAppFile,
      exportSvgToFile,
      keymap,
      onCloseModal,
      onNotice,
      onUpdateDeviceSettings,
      renderSvgForParams,
      t,
    ],
  );

  return {
    exportImageBusy,
    handleCopyPng,
    handleExportPng,
    handleExportSvg,
  };
}
