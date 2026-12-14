import { useEffect, useState } from "react";
import { Copy, Minus, Square, X } from "lucide-react";
import { isTauriRuntime } from "../platform/tauriStorage.js";
import {
  isWindowMaximized,
  minimizeWindow,
  requestCloseWindow,
  toggleMaximizeWindow,
} from "../platform/windowService.js";

export interface TitleBarProps {
  onBeforeClose?: () => Promise<boolean>;
}

export function TitleBar({ onBeforeClose }: TitleBarProps) {
  const [maximized, setMaximized] = useState(false);
  const inTauri = isTauriRuntime();

  useEffect(() => {
    if (!inTauri) return;
    void isWindowMaximized().then(setMaximized).catch(() => {});
  }, [inTauri]);

  return (
    <div className="qp-titlebar" data-tauri-drag-region>
      <div
        className="flex min-w-0 flex-1 items-center gap-2"
        data-tauri-drag-region
        onDoubleClick={() => {
          if (!inTauri) return;
          void toggleMaximizeWindow().then(setMaximized);
        }}
      >
        <img
          src="/mamekeynote-icon.svg"
          alt=""
          aria-hidden="true"
          className="h-4 w-4 shrink-0 rounded-sm"
          draggable={false}
          data-tauri-drag-region
        />
        <span
          className="truncate text-xs font-semibold tracking-tight"
          data-tauri-drag-region
        >
          MameKeyNote
        </span>
        <span
          className="qp-caption hidden truncate sm:inline"
          data-tauri-drag-region
        >
          快捷键可视化记录工具
        </span>
      </div>

      {inTauri ? (
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            aria-label="最小化窗口"
            onClick={() => void minimizeWindow()}
            className="qp-titlebar-btn"
          >
            <Minus size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={maximized ? "还原窗口" : "最大化窗口"}
            onClick={() => void toggleMaximizeWindow().then(setMaximized)}
            className="qp-titlebar-btn"
          >
            {maximized ? (
              <Copy size={12} aria-hidden="true" />
            ) : (
              <Square size={12} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            aria-label="关闭窗口"
            onClick={() => void requestCloseWindow(onBeforeClose)}
            className="qp-titlebar-btn qp-titlebar-btn-close"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
