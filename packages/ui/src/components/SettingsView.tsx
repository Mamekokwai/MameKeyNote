import { useEffect, useState } from "react";
import { Check, FolderOpen, Keyboard, RotateCcw, X } from "lucide-react";
import {
  COLOR_SCHEMES,
  SCHEME_LABELS,
  type ColorScheme,
  type ThemeVariant,
} from "../theme/presets.js";
import { deriveThemeTokens } from "../theme/derive.js";
import type { ThemePreferences } from "../theme/themeController.js";
import {
  QuietBadge,
  QuietButton,
  QuietSegmented,
  QuietSubpanel,
} from "../shared/index.js";
import {
  APP_SHORTCUT_ACTIONS,
  APP_SHORTCUT_GROUPS,
  eventToShortcutCombo,
  resetAllShortcuts,
  setShortcut,
  useShortcuts,
  type AppShortcutActionId,
} from "../utils/shortcutStore.js";

export interface SettingsViewProps {
  themePrefs: ThemePreferences;
  onChangeVariant: (variant: ThemeVariant) => void;
  onChangeScheme: (scheme: ColorScheme) => void;
  dataDir: string | null;
  canChooseDataDir: boolean;
  canResetDataDir: boolean;
  onChooseDataDir: () => void;
  onResetDataDir: () => void;
}

export function SettingsView({
  themePrefs,
  onChangeVariant,
  onChangeScheme,
  dataDir,
  canChooseDataDir,
  canResetDataDir,
  onChooseDataDir,
  onResetDataDir,
}: SettingsViewProps) {
  const shortcuts = useShortcuts();
  const [recordingId, setRecordingId] = useState<AppShortcutActionId | null>(
    null,
  );

  useEffect(() => {
    if (!recordingId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecordingId(null);
        return;
      }
      if (
        e.key === "Backspace" &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.shiftKey &&
        !e.metaKey
      ) {
        setShortcut(recordingId, null);
        setRecordingId(null);
        return;
      }
      const combo = eventToShortcutCombo(e);
      if (combo) {
        setShortcut(recordingId, combo);
        setRecordingId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingId]);

  return (
    <div className="flex flex-col gap-4">
      <header className="qp-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <h1 className="qp-page-title m-0">设置与外观</h1>
          <QuietBadge tone="neutral">Quiet Pro 主题引擎</QuietBadge>
        </div>
        <span className="qp-caption">
          所有主题与快捷键偏好均自动持久化到本地
        </span>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        {/* Left column: Appearance + Data directory */}
        <div className="flex min-w-0 flex-col gap-4">
          <QuietSubpanel title="界面外观与主题色卡">
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-col">
                  <span className="qp-body font-medium">外观模式</span>
                  <span className="qp-caption">
                    支持浅色 / 深色实时切换，主按钮自动满足 WCAG ≥ 4.5:1 对比度
                  </span>
                </div>
                <QuietSegmented
                  ariaLabel="外观模式"
                  value={themePrefs.variant}
                  onChange={onChangeVariant}
                  options={[
                    { value: "light", label: "浅色" },
                    { value: "dark", label: "深色" },
                  ]}
                />
              </div>

              <div className="qp-field">
                <span className="qp-field-label">
                  主题配色预设（11 套色卡，点击实时切换）
                </span>
                <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3">
                  {COLOR_SCHEMES.map((scheme) => {
                    const tokens = deriveThemeTokens(
                      themePrefs.variant,
                      scheme,
                    );
                    const active = themePrefs.scheme === scheme;
                    return (
                      <button
                        key={scheme}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChangeScheme(scheme)}
                        className="flex min-w-0 flex-col gap-2 rounded-lg p-2.5 text-left transition-colors"
                        style={{
                          backgroundColor: tokens["--qp-bg-panel"],
                          border: `1px solid ${
                            active
                              ? tokens["--qp-accent-default"]
                              : tokens["--qp-border-subtle"]
                          }`,
                          boxShadow: active
                            ? `inset 0 0 0 1px ${tokens["--qp-accent-default"]}`
                            : "none",
                          color: tokens["--qp-text-primary"],
                        }}
                      >
                        <div className="flex h-4 items-center justify-between gap-1.5">
                          <span className="min-w-0 truncate text-xs font-semibold leading-4">
                            {SCHEME_LABELS[scheme]}
                          </span>
                          {active ? (
                            <Check
                              size={13}
                              className="shrink-0"
                              style={{ color: tokens["--qp-accent-default"] }}
                            />
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-3.5 w-3.5 rounded-full"
                            style={{
                              backgroundColor: tokens["--qp-bg-canvas"],
                              border: `1px solid ${tokens["--qp-border-strong"]}`,
                            }}
                          />
                          <span
                            className="h-3.5 w-3.5 rounded-full"
                            style={{
                              backgroundColor: tokens["--qp-accent-default"],
                            }}
                          />
                          <span
                            className="h-3.5 w-3.5 rounded-full"
                            style={{
                              backgroundColor: tokens["--qp-status-ready"],
                            }}
                          />
                          <span
                            className="h-3.5 w-3.5 rounded-full"
                            style={{
                              backgroundColor: tokens["--qp-status-warning"],
                            }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </QuietSubpanel>

          <QuietSubpanel title="快捷键数据存储目录">
            <div className="flex flex-col gap-3">
              <p className="qp-caption m-0">
                可指向 Obsidian 仓库内的文件夹，实现快捷键 JSON 档案与笔记库同步管理。
              </p>
              <div
                data-testid="data-dir-path"
                className="qp-subpanel-inset qp-mono break-all text-xs"
              >
                {dataDir ?? "默认应用数据目录"}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canChooseDataDir ? (
                  <QuietButton
                    size="sm"
                    variant="secondary"
                    icon={<FolderOpen size={13} />}
                    onClick={onChooseDataDir}
                  >
                    选择数据目录
                  </QuietButton>
                ) : null}
                {canResetDataDir ? (
                  <QuietButton
                    size="sm"
                    variant="ghost"
                    icon={<RotateCcw size={13} />}
                    onClick={onResetDataDir}
                  >
                    恢复默认目录
                  </QuietButton>
                ) : null}
              </div>
            </div>
          </QuietSubpanel>
        </div>

        {/* Right column: Custom App Shortcuts Recorder */}
        <div className="flex min-w-0 flex-col gap-4">
          <QuietSubpanel
            title="应用快捷键自定义"
            action={
              <QuietButton
                size="sm"
                variant="ghost"
                icon={<RotateCcw size={13} />}
                onClick={() => {
                  setRecordingId(null);
                  resetAllShortcuts();
                }}
              >
                恢复默认
              </QuietButton>
            }
          >
            <div className="flex flex-col gap-4">
              <p className="qp-caption m-0">
                点击右侧按键胶囊后直接按下组合键完成录制；按{" "}
                <kbd className="qp-kbd">Esc</kbd> 取消，按{" "}
                <kbd className="qp-kbd">Backspace</kbd> 清除绑定。所有按钮悬浮提示（QuietTooltip）会自动同步展示。
              </p>

              {APP_SHORTCUT_GROUPS.map((group) => {
                const items = APP_SHORTCUT_ACTIONS.filter(
                  (a) => a.group === group,
                );
                return (
                  <div key={group} className="flex flex-col gap-2">
                    <div className="qp-field-label flex items-center gap-1.5">
                      <Keyboard size={13} aria-hidden="true" />
                      <span>{group}</span>
                    </div>
                    <div className="qp-subpanel-inset flex flex-col gap-2">
                      {items.map((item) => {
                        const isRecording = recordingId === item.id;
                        const combo = shortcuts[item.id];
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-3 py-1"
                          >
                            <span className="min-w-0 truncate text-xs font-medium">
                              {item.label}
                            </span>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                data-shortcut-record={item.id}
                                aria-label={`录制快捷键：${item.label}`}
                                onClick={() =>
                                  setRecordingId(isRecording ? null : item.id)
                                }
                                className="qp-kbd min-w-[84px] justify-center py-1 text-xs"
                                style={
                                  isRecording
                                    ? {
                                        borderColor:
                                          "var(--qp-accent-default)",
                                        backgroundColor:
                                          "var(--qp-accent-muted)",
                                        color: "var(--qp-accent-default)",
                                      }
                                    : undefined
                                }
                              >
                                {isRecording
                                  ? "请按键..."
                                  : (combo ?? "未绑定")}
                              </button>
                              {combo && !isRecording ? (
                                <button
                                  type="button"
                                  aria-label={`清除快捷键：${item.label}`}
                                  onClick={() => setShortcut(item.id, null)}
                                  className="qp-btn qp-btn-ghost qp-btn-sm px-1.5"
                                >
                                  <X size={12} />
                                </button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </QuietSubpanel>
        </div>
      </div>
    </div>
  );
}
