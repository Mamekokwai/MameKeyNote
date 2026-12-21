import { useEffect, useState } from "react";
import { Copy, Minus, Square, X } from "lucide-react";
import { APP_BRAND_NAME, APP_SUBTITLE } from "@mamekeynote/core";
import { pickText, useLocale } from "@mamekeynote/ui";
import { isTauriRuntime } from "../platform/tauriStorage.js";
import {
  minimizeWindow,
  requestCloseWindow,
  subscribeWindowMaximized,
  toggleMaximizeWindow,
} from "../platform/windowService.js";

export interface TitleBarProps {
  onBeforeClose?: () => Promise<boolean>;
}

export function TitleBar({ onBeforeClose }: TitleBarProps) {
  const [maximized, setMaximized] = useState(false);
  const inTauri = isTauriRuntime();
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  useEffect(() => {
    if (!inTauri) return;
    return subscribeWindowMaximized(setMaximized);
  }, [inTauri]);

  return (
    <div className="qp-titlebar" data-tauri-drag-region>
      <div
        className="flex min-w-0 flex-1 items-center gap-2.5"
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
          {APP_BRAND_NAME}
        </span>
        <span
          className="qp-caption hidden truncate sm:inline"
          data-tauri-drag-region
        >
          {t(APP_SUBTITLE, "Visual Keyboard Shortcut Organizer")}
        </span>
      </div>

      {inTauri ? (
        <div className="flex h-full shrink-0 items-stretch">
          <button
            type="button"
            aria-label={t("最小化窗口", "Minimize window")}
            onClick={() => void minimizeWindow()}
            className="qp-titlebar-btn"
          >
            <Minus size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={
              maximized
                ? t("还原窗口", "Restore window")
                : t("最大化窗口", "Maximize window")
            }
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
            aria-label={t("关闭窗口", "Close window")}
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
