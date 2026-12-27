import { useEffect, useState } from "react";
import { Copy, Minus, Pin, Square, X } from "lucide-react";
import { APP_BRAND_NAME, APP_SUBTITLE, APP_VERSION } from "@mamekeynote/core";
import { pickText, useLocale } from "@mamekeynote/ui";
import { isTauriRuntime } from "../platform/tauriStorage.js";
import {
  isWindowAlwaysOnTop,
  minimizeWindow,
  requestCloseWindow,
  setWindowAlwaysOnTop,
  subscribeWindowMaximized,
  toggleMaximizeWindow,
} from "../platform/windowService.js";

export interface TitleBarProps {
  onBeforeClose?: () => Promise<boolean>;
  onOpenReleaseNotes?: () => void;
}

export function TitleBar({
  onBeforeClose,
  onOpenReleaseNotes,
}: TitleBarProps) {
  const [maximized, setMaximized] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const inTauri = isTauriRuntime();
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  useEffect(() => {
    if (!inTauri) return;
    void isWindowAlwaysOnTop()
      .then(setAlwaysOnTop)
      .catch(() => {});
    return subscribeWindowMaximized(setMaximized);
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
          {APP_BRAND_NAME}
        </span>
        {onOpenReleaseNotes ? (
          <button
            type="button"
            onClick={onOpenReleaseNotes}
            title={t("查看当前版本更新内容", "View release notes")}
            aria-label={t(
              `版本 v${APP_VERSION}，点击查看更新内容`,
              `Version v${APP_VERSION}, click for release notes`,
            )}
            className="qp-mono shrink-0 cursor-pointer rounded border px-1.5 py-0.5 text-[10px] leading-none transition-colors"
            style={{
              borderColor: "var(--qp-border-default)",
              backgroundColor: "var(--qp-bg-control)",
              color: "var(--qp-text-secondary)",
            }}
          >
            v{APP_VERSION}
          </button>
        ) : null}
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
            aria-label={
              alwaysOnTop
                ? t("取消窗口置顶", "Unpin window")
                : t("窗口置顶", "Pin window on top")
            }
            aria-pressed={alwaysOnTop}
            title={
              alwaysOnTop
                ? t("取消窗口置顶", "Unpin window")
                : t("窗口置顶", "Pin window on top")
            }
            onClick={() => {
              void setWindowAlwaysOnTop(!alwaysOnTop)
                .then(setAlwaysOnTop)
                .catch(() => {});
            }}
            className="qp-titlebar-btn"
            style={
              alwaysOnTop
                ? {
                    color: "var(--qp-accent-default)",
                    backgroundColor: "var(--qp-accent-muted)",
                  }
                : undefined
            }
          >
            <Pin
              size={13}
              aria-hidden="true"
              style={
                alwaysOnTop ? { transform: "rotate(-30deg)" } : undefined
              }
            />
          </button>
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
