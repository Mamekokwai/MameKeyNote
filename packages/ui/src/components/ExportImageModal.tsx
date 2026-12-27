import {useState, useMemo } from "react";
import { Copy, Download, FileCode, X } from "lucide-react";
import {
  QuietButton,
  QuietSegmented,
  QuietSettingRow,
  QuietSwitch,
} from "../shared/index.js";
import type {
  ExportImageScale,
  ExportImageTheme,
} from "../utils/deviceSettings.js";
import { pickText, useLocale } from "../i18n/index.js";

export type ExportLayerScope = "all-bound" | "current-only";

export interface ExportImageParams {
  readonly scale: ExportImageScale;
  readonly theme: ExportImageTheme;
  readonly scope: ExportLayerScope;
  readonly includeList: boolean;
  readonly compactMode: boolean;
}

export interface ExportImageModalProps {
  readonly appName: string;
  readonly currentLayerLabel: string;
  readonly initialScale: ExportImageScale;
  readonly initialTheme: ExportImageTheme;
  readonly busy?: boolean;
  readonly onCopyPng: (params: ExportImageParams) => void;
  readonly onExportPng: (params: ExportImageParams) => void;
  readonly onExportSvg: (params: ExportImageParams) => void;
  readonly renderPreviewSvg?: (params: ExportImageParams) => string | null;
  readonly onClose: () => void;
}

export function ExportImageModal({
  appName,
  currentLayerLabel,
  initialScale,
  initialTheme,
  busy = false,
  onCopyPng,
  onExportPng,
  onExportSvg,
  renderPreviewSvg,
  onClose,
}: ExportImageModalProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [scale, setScale] = useState<ExportImageScale>(initialScale);
  const [theme, setTheme] = useState<ExportImageTheme>(initialTheme);
  const [scope, setScope] = useState<ExportLayerScope>("all-bound");
  const [includeList, setIncludeList] = useState(true);
  const [compactMode, setCompactMode] = useState(true);

  const params: ExportImageParams = useMemo(() => ({ scale, theme, scope, includeList, compactMode }), [compactMode, includeList, scale, scope, theme]);
  const previewSrc = useMemo(() => {
    if (!renderPreviewSvg) return null;
    try {
      const svg = renderPreviewSvg(params);
      return svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null;
    } catch { return null; }
  }, [params, renderPreviewSvg]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.38)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("复制与导出图片", "Copy & export image")}
        className="qp-panel flex w-full max-w-xl flex-col gap-4 p-5"
        style={{ boxShadow: "var(--qp-shadow-overlay)" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="qp-section-title m-0">{t("复制与导出图片", "Copy & export image")}</h2>
            <p className="qp-caption mt-1 mb-0">
              {t("直接由快捷键数据生成纯净键位图，支持 PNG 与 SVG（", "Generate a clean shortcut image in PNG or SVG (")}
              {appName}
              {t("），不包含按钮与搜索栏。", "), without buttons or search bars.")}
            </p>
          </div>
          <button
            type="button"
            aria-label={t("关闭弹窗", "Close dialog")}
            disabled={busy}
            onClick={onClose}
            className="qp-btn qp-btn-ghost qp-btn-sm px-1.5"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-1">
          <QuietSettingRow
            title={t("导出倍率（PNG）", "Export scale (PNG)")}
            control={
              <QuietSegmented<string>
                ariaLabel={t("导出倍率", "Export scale")}
                value={String(scale)}
                onChange={(v) => setScale(Number(v) as ExportImageScale)}
                options={[
                  { value: "1", label: "1x" },
                  { value: "2", label: "2x" },
                  { value: "3", label: "3x" },
                ]}
              />
            }
          />
          <QuietSettingRow
            title={t("图片背景", "Image background")}
            control={
              <QuietSegmented<ExportImageTheme>
                ariaLabel={t("图片背景", "Image background")}
                value={theme}
                onChange={setTheme}
                options={[
                  { value: "auto", label: t("自动", "Auto") },
                  { value: "light", label: t("浅色", "Light") },
                  { value: "dark", label: t("深色", "Dark") },
                ]}
              />
            }
          />
          <QuietSettingRow
            title={t("包含修饰键层", "Include modifier layers")}
            control={
              <QuietSegmented<ExportLayerScope>
                ariaLabel={t("导出范围", "Export scope")}
                value={scope}
                onChange={setScope}
                options={[
                  { value: "all-bound", label: t("全部有绑定层", "All bound layers") },
                  { value: "current-only", label: `${t("仅", "Only")} ${currentLayerLabel}` },
                ]}
              />
            }
          />
          <QuietSettingRow
            title={t("包含快捷键列表", "Include shortcut list")}
            control={
              <QuietSwitch
                checked={includeList}
                label={t("包含键盘下方快捷键列表", "Include shortcut list below keyboard")}
                onChange={setIncludeList}
              />
            }
          />
          <QuietSettingRow
            title={t("紧凑键盘", "Compact keyboard")}
            description={t("隐藏空区块", "Hide unused key zones")}
            control={
              <QuietSwitch
                checked={compactMode}
                label={t("紧凑键盘（隐藏空区块）", "Compact keyboard (hide unused zones)")}
                onChange={setCompactMode}
              />
            }
          />
        </div>

        {previewSrc ? (
          <div data-testid="export-image-live-preview" className="qp-subpanel-inset flex max-h-56 items-center justify-center overflow-auto p-2">
            <img src={previewSrc} alt={t("导出图片实时预览", "Live export image preview")} className="block max-h-52 max-w-full rounded object-contain" />
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <QuietButton
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => onExportSvg(params)}
          >
            <FileCode size={13} aria-hidden="true" />
            {t("导出 SVG", "Export SVG")}
          </QuietButton>
          <QuietButton
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => onExportPng(params)}
          >
            <Download size={13} aria-hidden="true" />
            {t("导出 PNG", "Export PNG")}
          </QuietButton>
          <QuietButton
            size="sm"
            variant="primary"
            disabled={busy}
            onClick={() => onCopyPng(params)}
          >
            <Copy size={13} aria-hidden="true" />
            {t("复制图片", "Copy image")}
          </QuietButton>
        </div>
      </div>
    </div>
  );
}
