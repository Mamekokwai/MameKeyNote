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
  QuietInput,
  QuietSegmented,
  QuietSubpanel,
} from "../shared/index.js";
import type {
  DeviceSettings,
  ExportImageScale,
  ExportImageTheme,
  FontSetting,
} from "../utils/deviceSettings.js";
import type { AppLocale } from "@mamekeynote/core";
import { pickText, useLocale } from "../i18n/index.js";
import { FontPickerInput } from "./FontPickerInput.js";
import { queryBrowserSystemFonts } from "../utils/systemFonts.js";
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
  deviceSettings?: DeviceSettings;
  onChangeDeviceSettings?: (patch: Partial<DeviceSettings>) => void;
  onResetDeviceSettings?: () => void;
  listSystemFonts?: () => Promise<string[]>;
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
  deviceSettings,
  onChangeDeviceSettings,
  onResetDeviceSettings,
  listSystemFonts,
}: SettingsViewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const shortcuts = useShortcuts();
  const [recordingId, setRecordingId] = useState<AppShortcutActionId | null>(
    null,
  );
  const [systemFonts, setSystemFonts] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    const loader = listSystemFonts ?? queryBrowserSystemFonts;
    void loader()
      .then((fonts) => {
        if (active) setSystemFonts(fonts);
      })
      .catch(() => {
        if (active) setSystemFonts([]);
      });
    return () => {
      active = false;
    };
  }, [listSystemFonts]);

  const updateFontField = (
    key: "keyLabelFont" | "keyActionFont" | "listFont",
    patch: Partial<FontSetting>,
  ) => {
    if (!deviceSettings || !onChangeDeviceSettings) return;
    onChangeDeviceSettings({
      [key]: { ...deviceSettings[key], ...patch },
    });
  };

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
          <h1 className="qp-page-title m-0">{t("设置与外观", "Settings & Appearance")}</h1>
          <QuietBadge tone="neutral">Quiet Pro</QuietBadge>
        </div>
        <span className="qp-caption">
          {t(
            "所有主题、语言、字体与快捷键偏好均自动持久化到本地",
            "Theme, language, fonts, and shortcuts are saved locally per device.",
          )}
        </span>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        {/* Left column: Appearance + Data directory */}
        <div className="flex min-w-0 flex-col gap-4">
          <QuietSubpanel title={t("界面外观与主题色卡", "Appearance & Themes")}>
            <div className="flex flex-col gap-4">
              {deviceSettings && onChangeDeviceSettings ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-col">
                    <span className="qp-body font-medium">
                      {t("界面语言 / Language", "Language / 界面语言")}
                    </span>
                    <span className="qp-caption">
                      {t(
                        "支持自动跟随系统、简体中文与 English 实时切换",
                        "Follow system language or switch between Chinese and English.",
                      )}
                    </span>
                  </div>
                  <QuietSegmented<AppLocale>
                    ariaLabel={t("界面语言", "Interface language")}
                    value={deviceSettings.locale}
                    onChange={(nextLocale) =>
                      onChangeDeviceSettings({ locale: nextLocale })
                    }
                    options={[
                      { value: "auto", label: t("自动", "Auto") },
                      { value: "zh", label: "中文" },
                      { value: "en", label: "English" },
                    ]}
                  />
                </div>
              ) : null}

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

          {deviceSettings && onChangeDeviceSettings ? (
            <QuietSubpanel
              title="字体、显示与导出偏好（本设备）"
              action={
                onResetDeviceSettings ? (
                  <QuietButton
                    size="sm"
                    variant="ghost"
                    icon={<RotateCcw size={13} />}
                    onClick={onResetDeviceSettings}
                  >
                    恢复默认
                  </QuietButton>
                ) : null
              }
            >
              <div className="flex flex-col gap-3">
                <p className="qp-caption m-0">
                  仅保存在当前设备本地，不写入快捷键数据文件；图片导出同步使用以下字体设置，字体缺失时自动回退默认字体。
                </p>

                {(
                  [
                    ["keyLabelFont", "键帽按键名字体", 8, 18],
                    ["keyActionFont", "键帽操作描述字体", 8, 18],
                    ["listFont", "快捷键列表字体", 10, 22],
                  ] as const
                ).map(([fieldKey, title, minSize, maxSize]) => {
                  const fontVal = deviceSettings[fieldKey];
                  return (
                    <div
                      key={fieldKey}
                      className="qp-subpanel-inset flex flex-wrap items-end gap-2 p-2.5"
                    >
                      <div className="min-w-[150px] flex-1">
                        <label className="qp-label mb-1 block">{title}</label>
                        <FontPickerInput
                          ariaLabel={title}
                          fonts={systemFonts}
                          placeholder={
                            systemFonts.length > 0
                              ? "搜索选择系统字体或手动输入"
                              : "留空使用默认字体，可手动输入"
                          }
                          value={fontVal.family}
                          onChange={(nextFamily) =>
                            updateFontField(fieldKey, { family: nextFamily })
                          }
                        />
                      </div>
                      <div className="w-24">
                        <label className="qp-label mb-1 block">字号 (px)</label>
                        <QuietInput
                          aria-label={`${title}字号`}
                          type="number"
                          min={minSize}
                          max={maxSize}
                          value={fontVal.sizePx}
                          onChange={(e) => {
                            const n = Number(e.target.value);
                            if (Number.isFinite(n) && n >= minSize && n <= maxSize) {
                              updateFontField(fieldKey, { sizePx: Math.round(n) });
                            }
                          }}
                        />
                      </div>
                    </div>
                  );
                })}

                <label className="inline-flex cursor-pointer items-center gap-2 pt-1 text-xs">
                  <input
                    type="checkbox"
                    checked={deviceSettings.fourCharMode}
                    onChange={(e) =>
                      onChangeDeviceSettings({
                        fourCharMode: e.target.checked,
                      })
                    }
                  />
                  <span>
                    四字描述（键帽最多显示前 4 字：4 字上 2 下 2、3 字上 2 下 1、2 字底部对齐；允许录入超过 4 字）
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs font-medium">默认导出倍率</span>
                  <QuietSegmented<string>
                    ariaLabel="默认导出倍率"
                    value={String(deviceSettings.exportScale)}
                    onChange={(v) =>
                      onChangeDeviceSettings({
                        exportScale: Number(v) as ExportImageScale,
                      })
                    }
                    options={[
                      { value: "1", label: "1x" },
                      { value: "2", label: "2x" },
                      { value: "3", label: "3x" },
                    ]}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium">默认导出背景</span>
                  <QuietSegmented<ExportImageTheme>
                    ariaLabel="默认导出背景"
                    value={deviceSettings.exportTheme}
                    onChange={(v) =>
                      onChangeDeviceSettings({ exportTheme: v })
                    }
                    options={[
                      { value: "light", label: "浅色" },
                      { value: "dark", label: "深色" },
                    ]}
                  />
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={deviceSettings.showNotes}
                    onChange={(e) =>
                      onChangeDeviceSettings({ showNotes: e.target.checked })
                    }
                  />
                  <span>导出列表时显示备注内容</span>
                </label>
              </div>
            </QuietSubpanel>
          ) : null}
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
