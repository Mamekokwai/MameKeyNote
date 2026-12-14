import { useState } from "react";
import { Copy, Download, FileCode, X } from "lucide-react";
import { QuietButton, QuietSegmented } from "../shared/index.js";
import type {
  ExportImageScale,
  ExportImageTheme,
} from "../utils/deviceSettings.js";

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
  onClose,
}: ExportImageModalProps) {
  const [scale, setScale] = useState<ExportImageScale>(initialScale);
  const [theme, setTheme] = useState<ExportImageTheme>(initialTheme);
  const [scope, setScope] = useState<ExportLayerScope>("all-bound");
  const [includeList, setIncludeList] = useState(true);
  const [compactMode, setCompactMode] = useState(true);

  const params: ExportImageParams = {
    scale,
    theme,
    scope,
    includeList,
    compactMode,
  };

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
        aria-label="复制与导出图片"
        className="qp-panel flex w-full max-w-md flex-col gap-4 p-5"
        style={{ boxShadow: "var(--qp-shadow-overlay)" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="qp-section-title m-0">复制与导出图片</h2>
            <p className="qp-caption mt-1 mb-0">
              直接由快捷键数据生成纯净矢量图（{appName}），不包含按钮与搜索栏。
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭弹窗"
            disabled={busy}
            onClick={onClose}
            className="qp-btn qp-btn-ghost qp-btn-sm px-1.5"
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium">导出倍率（PNG）</span>
            <QuietSegmented<string>
              ariaLabel="导出倍率"
              value={String(scale)}
              onChange={(v) => setScale(Number(v) as ExportImageScale)}
              options={[
                { value: "1", label: "1x" },
                { value: "2", label: "2x" },
                { value: "3", label: "3x" },
              ]}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium">图片背景</span>
            <QuietSegmented<ExportImageTheme>
              ariaLabel="图片背景"
              value={theme}
              onChange={setTheme}
              options={[
                { value: "light", label: "浅色" },
                { value: "dark", label: "深色" },
              ]}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium">包含修饰键层</span>
            <QuietSegmented<ExportLayerScope>
              ariaLabel="导出范围"
              value={scope}
              onChange={setScope}
              options={[
                { value: "all-bound", label: "全部有绑定层" },
                { value: "current-only", label: `仅 ${currentLayerLabel}` },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={includeList}
                onChange={(e) => setIncludeList(e.target.checked)}
              />
              <span>包含键盘下方快捷键列表</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={compactMode}
                onChange={(e) => setCompactMode(e.target.checked)}
              />
              <span>紧凑键盘（隐藏空区块）</span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <QuietButton
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => onExportSvg(params)}
          >
            <FileCode size={13} aria-hidden="true" />
            导出 SVG
          </QuietButton>
          <QuietButton
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => onExportPng(params)}
          >
            <Download size={13} aria-hidden="true" />
            导出 PNG
          </QuietButton>
          <QuietButton
            size="sm"
            variant="primary"
            disabled={busy}
            onClick={() => onCopyPng(params)}
          >
            <Copy size={13} aria-hidden="true" />
            复制图片
          </QuietButton>
        </div>
      </div>
    </div>
  );
}
