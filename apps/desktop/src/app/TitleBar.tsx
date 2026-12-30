import { useEffect, useState } from "react";
import { Copy, Minus, PictureInPicture2, Pin, Square, X } from "lucide-react";
import { APP_BRAND_NAME, APP_SUBTITLE, APP_VERSION } from "@mamekeynote/core";
import { pickText, QuietTooltip, useLocale } from "@mamekeynote/ui";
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
  onRequestClose?: () => void;
  onOpenReleaseNotes?: () => void;
  onEnterReferenceMode?: () => void;
  readyUpdate?: {
    readonly version: string;
    readonly installing?: boolean;
  } | null;
  onInstallReadyUpdate?: () => void;
}

export function TitleBar({
  onBeforeClose,
  onRequestClose,
  onOpenReleaseNotes,
  onEnterReferenceMode,
  readyUpdate,
  onInstallReadyUpdate,
}: TitleBarProps) {
  const [maximized, setMaximized] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [copiedVersion, setCopiedVersion] = useState(false);
  const inTauri = isTauriRuntime();
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  useEffect(() => {
    if (!copiedVersion) return;
    const timer = window.setTimeout(() => setCopiedVersion(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedVersion]);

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
        {readyUpdate && onInstallReadyUpdate ? (
          <QuietTooltip
            placement="bottom"
            label={t(
              `新版本 v${readyUpdate.version} 已下载并校验完成，点击立即安装并重启`,
              `v${readyUpdate.version} is downloaded and verified — click to install and restart`,
            )}
          >
            <button
              type="button"
              disabled={readyUpdate.installing}
              onClick={onInstallReadyUpdate}
              aria-label={t(
                `安装新版本 v${readyUpdate.version}`,
                `Install update v${readyUpdate.version}`,
              )}
              className="qp-titlebar-version-pill qp-titlebar-version-pill-update"
            >
              {readyUpdate.installing
                ? t("正在安装…", "Installing…")
                : t("安装新版本", "Install update")}
            </button>
          </QuietTooltip>
        ) : onOpenReleaseNotes ? (
          <QuietTooltip
            placement="bottom"
            label={
              copiedVersion
                ? t(`已复制版本号 v${APP_VERSION}`, `Copied v${APP_VERSION}`)
                : t(
                    `${APP_BRAND_NAME} ${APP_VERSION} · 稳定版 — 单击查看本版本的更新内容，右键复制版本号`,
                    `${APP_BRAND_NAME} ${APP_VERSION} · Stable — Click for release notes, right-click to copy version`,
                  )
            }
          >
            <button
              type="button"
              onClick={onOpenReleaseNotes}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (navigator.clipboard?.writeText) {
                  void navigator.clipboard
                    .writeText(`v${APP_VERSION}`)
                    .then(() => setCopiedVersion(true))
                    .catch(() => {});
                }
              }}
              aria-label={t(
                `版本 v${APP_VERSION}，单击查看更新内容，右键复制版本号`,
                `Version v${APP_VERSION}, click for release notes, right-click to copy`,
              )}
              className="qp-titlebar-version-pill"
            >
              {copiedVersion ? t("已复制", "Copied") : `v${APP_VERSION}`}
            </button>
          </QuietTooltip>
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
          {onEnterReferenceMode ? (
            <button
              type="button"
              aria-label={t("进入查阅模式（置顶紧凑速查）", "Enter Reference Mode (compact overlay)")}
              title={t("查阅模式（置顶紧凑速查）", "Reference Mode (compact overlay)")}
              onClick={onEnterReferenceMode}
              className="qp-titlebar-btn"
            >
              <PictureInPicture2 size={13} aria-hidden="true" />
            </button>
          ) : null}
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
            onClick={() => {
              if (onRequestClose) {
                onRequestClose();
              } else {
                void requestCloseWindow(onBeforeClose);
              }
            }}
            className="qp-titlebar-btn qp-titlebar-btn-close"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
