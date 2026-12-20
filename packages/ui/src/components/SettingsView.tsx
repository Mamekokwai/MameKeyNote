import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Database,
  FolderOpen,
  Keyboard,
  Palette,
  RotateCcw,
  Type,
  X,
} from "lucide-react";
import {
  COLOR_SCHEMES,
  SCHEME_LABELS,
  type ColorScheme,
  type ThemeVariantPreference,
} from "../theme/presets.js";
import { deriveThemeTokens } from "../theme/derive.js";
import {
  resolveThemeVariant,
  type ThemePreferences,
} from "../theme/themeController.js";
import {
  QuietButton,
  QuietInput,
  QuietKbd,
  QuietSection,
  QuietSegmented,
  QuietSettingRow,
  QuietSwitch,
} from "../shared/index.js";
import type {
  DeviceSettings,
  ExportImageScale,
  ExportImageTheme,
  FontSetting,
} from "../utils/deviceSettings.js";
import {
  filterSettingsCatalog,
  findSettingsCatalogItem,
  type SettingsSection,
} from "../utils/settingsCatalog.js";
import {
  clampListColumns,
  MAX_LIST_COLUMNS,
  MIN_LIST_COLUMNS,
  type AppLocale,
} from "@mamekeynote/core";
import { pickText, useLocale } from "../i18n/index.js";
import { FontPickerInput } from "./FontPickerInput.js";
import { queryBrowserSystemFonts } from "../utils/systemFonts.js";
import {
  APP_SHORTCUT_ACTIONS,
  APP_SHORTCUT_GROUPS,
  eventToShortcutCombo,
  resetAllShortcuts,
  setShortcut,
  SHORTCUT_GROUP_LABELS_EN,
  useShortcuts,
  type AppShortcutActionId,
} from "../utils/shortcutStore.js";

export interface SettingsViewProps {
  themePrefs: ThemePreferences;
  onChangeVariant: (variant: ThemeVariantPreference) => void;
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
  /** 受控分区，供全局搜索/页面跳转定位。 */
  activeSection?: SettingsSection;
  onSectionChange?: (section: SettingsSection) => void;
  /** 需要在本页滚动并短暂高亮的设置项 id。 */
  highlightedSettingId?: string | null;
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
  activeSection,
  onSectionChange,
  highlightedSettingId,
}: SettingsViewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const switchIdBase = useId();
  const shortcuts = useShortcuts();
  const [internalSection, setInternalSection] =
    useState<SettingsSection>("appearance");
  const section = activeSection ?? internalSection;
  const [filterQuery, setFilterQuery] = useState("");
  const [localHighlight, setLocalHighlight] = useState<string | null>(null);
  const highlightTarget = highlightedSettingId ?? localHighlight;
  const contentRef = useRef<HTMLDivElement | null>(null);
  const changeSection = useCallback(
    (next: SettingsSection) => {
      if (onSectionChange) onSectionChange(next);
      else setInternalSection(next);
    },
    [onSectionChange],
  );
  const filteredSettings = useMemo(
    () => filterSettingsCatalog(filterQuery).slice(0, 6),
    [filterQuery],
  );
  const jumpToSetting = useCallback(
    (id: string) => {
      const item = findSettingsCatalogItem(id);
      if (!item) return;
      changeSection(item.section);
      setFilterQuery("");
      setLocalHighlight(id);
    },
    [changeSection],
  );
  const [schemesOpen, setSchemesOpen] = useState(false);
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

  useEffect(() => {
    if (!highlightTarget) return;
    const item = findSettingsCatalogItem(highlightTarget);
    if (!item) return;
    changeSection(item.section);
    let clearTimer: number | undefined;
    const scrollTimer = window.setTimeout(() => {
      const root = contentRef.current;
      const target = root
        ? Array.from(root.querySelectorAll<HTMLElement>("[data-setting-id]")).find(
            (node) => node.dataset.settingId === highlightTarget,
          )
        : undefined;
      target?.scrollIntoView?.({ block: "center" });
      target?.classList.add("qp-setting-row-highlight");
      clearTimer = window.setTimeout(() => {
        target?.classList.remove("qp-setting-row-highlight");
        if (!highlightedSettingId) setLocalHighlight(null);
      }, 1500);
    }, 60);
    return () => {
      window.clearTimeout(scrollTimer);
      if (clearTimer !== undefined) window.clearTimeout(clearTimer);
    };
  }, [highlightTarget, highlightedSettingId, changeSection]);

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

  const sections: { id: SettingsSection; label: string; icon: ReactNode }[] = [
    { id: "appearance", label: t("外观", "Appearance"), icon: <Palette size={15} /> },
    { id: "data", label: t("数据", "Data"), icon: <Database size={15} /> },
    { id: "fonts", label: t("字体与导出", "Fonts & Export"), icon: <Type size={15} /> },
    { id: "shortcuts", label: t("快捷键", "Shortcuts"), icon: <Keyboard size={15} /> },
  ];

  const switchRow = (
    key: keyof DeviceSettings,
    title: string,
    description?: string,
    dataSettingId?: string,
  ): ReactNode => {
    if (!deviceSettings || !onChangeDeviceSettings) return null;
    const id = `${switchIdBase}-${String(key)}`;
    return (
      <QuietSettingRow
        dataSettingId={dataSettingId}
        title={title}
        description={description}
        htmlFor={id}
        control={
          <QuietSwitch
            id={id}
            checked={Boolean(deviceSettings[key])}
            label={title}
            onChange={(next) =>
              onChangeDeviceSettings({ [key]: next })
            }
          />
        }
      />
    );
  };

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <header className="qp-panel relative z-20 px-4 py-3">
        <h1 className="qp-page-title m-0">{t("设置与外观", "Settings & Appearance")}</h1>
        <div className="relative mt-2 max-w-md">
          <QuietInput
            aria-label={t("筛选设置项", "Filter settings")}
            placeholder={t("筛选设置项（中英文或关键词）...", "Filter settings (name or keyword)...")}
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
          />
          {filterQuery.trim() && filteredSettings.length > 0 ? (
            <div
              role="listbox"
              aria-label={t("设置项筛选结果", "Filtered settings")}
              className="qp-menu qp-menu-popover top-full left-0 mt-1 w-full"
            >
              {filteredSettings.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => jumpToSetting(item.id)}
                  className="qp-menu-item"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {locale === "en" ? item.titleEn : item.title}
                  </span>
                  <span className="qp-caption shrink-0">
                    {sections.find((s) => s.id === item.section)?.label}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 gap-4">
        {/* 左侧分类导航：水平单项，固定宽不溢出，选中浅底 + 左侧色条 */}
        <nav
          aria-label={t("设置分类", "Settings sections")}
          className="qp-panel flex w-[196px] shrink-0 flex-col gap-0.5 p-2"
        >
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-current={section === s.id ? "page" : undefined}
              onClick={() => changeSection(s.id)}
              className={`qp-settings-nav-item ${
                section === s.id ? "qp-settings-nav-item-active" : ""
              }`}
            >
              {s.icon}
              <span className="truncate">{s.label}</span>
            </button>
          ))}
        </nav>

        {/* 右侧单列内容 */}
        <div
          ref={contentRef}
          className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto"
        >
          {section === "appearance" ? (
            <QuietSection title={t("界面外观与主题色卡", "Appearance & Themes")}>
              {deviceSettings && onChangeDeviceSettings ? (
                <QuietSettingRow
                  dataSettingId="appearance.locale"
                  title={t("界面语言", "Interface language")}
                  description={t("自动跟随系统，或切换中文 / English", "Follow system or pick a language.")}
                  control={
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
                  }
                />
              ) : null}
              <QuietSettingRow
                dataSettingId="appearance.variant"
                title={t("外观模式", "Appearance")}
                control={
                  <QuietSegmented<ThemeVariantPreference>
                    ariaLabel={t("外观模式", "Appearance")}
                    value={themePrefs.variant}
                    onChange={onChangeVariant}
                    options={[
                      { value: "auto", label: t("自动", "Auto") },
                      { value: "light", label: t("浅色", "Light") },
                      { value: "dark", label: t("深色", "Dark") },
                    ]}
                  />
                }
              />
              <div className="qp-field py-2" data-setting-id="appearance.scheme">
                <button
                  type="button"
                  aria-expanded={schemesOpen}
                  onClick={() => setSchemesOpen((v) => !v)}
                  className="qp-btn qp-btn-ghost qp-btn-sm qp-btn-flush flex items-center gap-1.5"
                >
                  {schemesOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  {t("主题配色", "Theme colors")}
                  {t("（当前：", " (current: ")}
                  {themePrefs.scheme === "default"
                    ? t(SCHEME_LABELS[themePrefs.scheme], "Default")
                    : SCHEME_LABELS[themePrefs.scheme]}
                  )
                </button>
                {schemesOpen ? (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {COLOR_SCHEMES.map((scheme) => {
                      const tokens = deriveThemeTokens(
                        resolveThemeVariant(themePrefs.variant),
                        scheme,
                      );
                      const active = themePrefs.scheme === scheme;
                      return (
                        <button
                          key={scheme}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangeScheme(scheme)}
                          title={scheme === "default" ? t(SCHEME_LABELS[scheme], "Default") : SCHEME_LABELS[scheme]}
                          className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium"
                          style={{
                            backgroundColor: tokens["--qp-bg-panel"],
                            border: `1px solid ${active ? tokens["--qp-accent-default"] : tokens["--qp-border-subtle"]}`,
                            color: tokens["--qp-text-primary"],
                          }}
                        >
                          <span
                            className="inline-block h-3 w-3 rounded-full"
                            style={{ backgroundColor: tokens["--qp-accent-default"] }}
                          />
                          <span className="max-w-[10ch] truncate">
                            {scheme === "default"
                              ? t(SCHEME_LABELS[scheme], "Default")
                              : SCHEME_LABELS[scheme]}
                          </span>
                          {active ? <Check size={12} /> : null}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </QuietSection>
          ) : null}

          {section === "data" ? (
            <QuietSection title={t("快捷键数据存储目录", "Keymap Data Directory")}>
              <div data-setting-id="data.dir">
              <p className="qp-caption m-0 py-2">
                {t(
                  "可指向 Obsidian 仓库内的文件夹，实现快捷键 JSON 档案与笔记库同步管理。",
                  "Point to a folder inside your Obsidian vault to share keymap JSON files.",
                )}
              </p>
              <div data-testid="data-dir-path" className="qp-subpanel-inset qp-mono break-all text-xs">
                {dataDir ?? t("默认应用数据目录", "Default App Data Directory")}
              </div>
              <div className="flex flex-wrap items-center gap-2 py-2">
                {canChooseDataDir ? (
                  <span data-setting-id="data.choose">
                    <QuietButton size="sm" variant="secondary" icon={<FolderOpen size={13} />} onClick={onChooseDataDir}>
                      {t("选择数据目录", "Choose Folder")}
                    </QuietButton>
                  </span>
                ) : null}
                {canResetDataDir ? (
                  <span data-setting-id="data.reset">
                    <QuietButton size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={onResetDataDir}>
                      {t("恢复默认目录", "Reset Folder")}
                    </QuietButton>
                  </span>
                ) : null}
              </div>
              </div>
            </QuietSection>
          ) : null}

          {section === "fonts" && deviceSettings && onChangeDeviceSettings ? (
            <>
              <QuietSection
                title={t("字体", "Fonts")}
                action={
                  onResetDeviceSettings ? (
                    <QuietButton size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={onResetDeviceSettings}>
                      {t("恢复默认", "Reset")}
                    </QuietButton>
                  ) : null
                }
              >
                <div className="qp-font-row qp-font-row-header" aria-hidden="true">
                  <span className="qp-font-row-name">{t("名称", "Element")}</span>
                  <span>{t("字体", "Font")}</span>
                  <span>{t("字号 (px)", "Size (px)")}</span>
                </div>
                {(
                  [
                    ["keyLabelFont", t("键帽按键名", "Keycap label"), 8, 18],
                    ["keyActionFont", t("键帽操作名", "Keycap action"), 8, 18],
                    ["listFont", t("快捷键列表", "Shortcut list"), 10, 22],
                  ] as const
                ).map(([fieldKey, title, minSize, maxSize]) => {
                  const fontVal = deviceSettings[fieldKey];
                  const fontSettingId =
                    fieldKey === "keyLabelFont"
                      ? "fonts.keyLabel"
                      : fieldKey === "keyActionFont"
                        ? "fonts.keyAction"
                        : "fonts.list";
                  return (
                    <div
                      key={fieldKey}
                      className="qp-font-row"
                      data-setting-id={fontSettingId}
                    >
                      <span className="qp-font-row-name">{title}</span>
                      <FontPickerInput
                        ariaLabel={title}
                        fonts={systemFonts}
                        placeholder={
                          systemFonts.length > 0
                            ? t("搜索或输入字体", "Search or type font")
                            : t("输入字体名", "Type font name")
                        }
                        value={fontVal.family}
                        onChange={(nextFamily) => updateFontField(fieldKey, { family: nextFamily })}
                      />
                      <QuietInput
                        aria-label={`${title}${t("字号", " size")}`}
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
                        className="qp-font-row-size"
                      />
                    </div>
                  );
                })}
              </QuietSection>

              <QuietSection title={t("键盘显示", "Keyboard Display")}>
                {switchRow("compactMode", t("紧凑键盘", "Compact keyboard"), t("隐藏无绑定的功能键、导航与方向键区", "Hide unused function/nav/arrow keys"), "fonts.compactMode")}
                {switchRow("fourCharMode", t("双排键帽", "Two-row keycaps"), t("中文前 4 字；英文两词上下排列", "Up to 4 Chinese chars / two English words"), "fonts.fourCharMode")}
                {switchRow("showSubLabels", t("显示副符号", "Show sub-labels"), t("键帽右上角显示 ! @ # 等副符号", "Show secondary symbols such as ! @ #"), "fonts.showSubLabels")}
                {switchRow("compactList", t("紧凑列表", "Compact list"), t("按内容自适应宽度流式排布", "Auto-width flowing layout"), "fonts.compactList")}
                {!deviceSettings.compactList ? (
                  <QuietSettingRow
                    dataSettingId="fonts.listColumns"
                    title={t(`列表列数（${MIN_LIST_COLUMNS}–${MAX_LIST_COLUMNS} 列）`, `List columns (${MIN_LIST_COLUMNS}–${MAX_LIST_COLUMNS})`)}
                    control={
                      <QuietSegmented<string>
                        ariaLabel={t("列表列数", "List columns")}
                        value={String(clampListColumns(deviceSettings.listColumns))}
                        onChange={(v) => onChangeDeviceSettings({ listColumns: clampListColumns(Number(v)) })}
                        options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `${n}` }))}
                      />
                    }
                  />
                ) : null}
              </QuietSection>

              <QuietSection title={t("导出", "Export")}>
                <QuietSettingRow
                  dataSettingId="fonts.exportScale"
                  title={t("默认导出倍率", "Default export scale")}
                  control={
                    <QuietSegmented<string>
                      ariaLabel={t("默认导出倍率", "Default export scale")}
                      value={String(deviceSettings.exportScale)}
                      onChange={(v) => onChangeDeviceSettings({ exportScale: Number(v) as ExportImageScale })}
                      options={[{ value: "1", label: "1x" }, { value: "2", label: "2x" }, { value: "3", label: "3x" }]}
                    />
                  }
                />
                <QuietSettingRow
                  dataSettingId="fonts.exportTheme"
                  title={t("默认导出背景", "Default export theme")}
                  control={
                    <QuietSegmented<ExportImageTheme>
                      ariaLabel={t("默认导出背景", "Default export theme")}
                      value={deviceSettings.exportTheme}
                      onChange={(v) => onChangeDeviceSettings({ exportTheme: v })}
                      options={[
                        { value: "auto", label: t("自动", "Auto") },
                        { value: "light", label: t("浅色", "Light") },
                        { value: "dark", label: t("深色", "Dark") },
                      ]}
                    />
                  }
                />
                {switchRow("showNotes", t("导出列表时显示备注", "Include notes in exported lists"), undefined, "fonts.showNotes")}
              </QuietSection>
            </>
          ) : null}

          {section === "shortcuts" ? (
            <div data-setting-id="shortcuts.customize">
            <QuietSection
              title={t("应用快捷键自定义", "App Keyboard Shortcuts")}
              action={
                <span data-setting-id="shortcuts.reset">
                  <QuietButton size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={() => { setRecordingId(null); resetAllShortcuts(); }}>
                    {t("恢复默认", "Reset")}
                  </QuietButton>
                </span>
              }
            >
              <p className="qp-caption m-0 py-1">
                {locale === "en" ? (
                  <>Click a keycap pill and press a combo; <QuietKbd>Esc</QuietKbd> cancels, <QuietKbd>Backspace</QuietKbd> clears.</>
                ) : (
                  <>点击按键胶囊后按下组合键完成录制；<QuietKbd>Esc</QuietKbd> 取消，<QuietKbd>Backspace</QuietKbd> 清除。</>
                )}
              </p>
              {APP_SHORTCUT_GROUPS.map((group) => {
                const items = APP_SHORTCUT_ACTIONS.filter((a) => a.group === group);
                const groupLabel = locale === "en" ? SHORTCUT_GROUP_LABELS_EN[group] : group;
                return (
                  <div key={group} className="flex flex-col gap-1 py-1">
                    <div className="qp-field-label flex items-center gap-1.5"><Keyboard size={13} aria-hidden="true" /><span>{groupLabel}</span></div>
                    <div className="qp-shortcut-rows">
                      {items.map((item) => {
                        const isRecording = recordingId === item.id;
                        const combo = shortcuts[item.id];
                        const itemLabel = locale === "en" ? item.labelEn : item.label;
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-3 py-1"
                            data-setting-id={
                              item.id === "app.globalSearch"
                                ? "shortcuts.globalSearch"
                                : undefined
                            }
                          >
                            <span className="min-w-0 truncate text-xs font-medium">{itemLabel}</span>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                data-shortcut-record={item.id}
                                aria-label={locale === "en" ? `Record shortcut: ${itemLabel}` : `录制快捷键：${itemLabel}`}
                                onClick={() => setRecordingId(isRecording ? null : item.id)}
                                className="qp-kbd min-w-[84px] justify-center py-1 text-xs"
                                style={isRecording ? { borderColor: "var(--qp-accent-default)", backgroundColor: "var(--qp-accent-muted)", color: "var(--qp-accent-default)" } : undefined}
                              >
                                {isRecording ? t("请按键...", "Press keys...") : (combo ?? t("未绑定", "Unbound"))}
                              </button>
                              {combo && !isRecording ? (
                                <button type="button" aria-label={locale === "en" ? `Clear shortcut: ${itemLabel}` : `清除快捷键：${itemLabel}`} onClick={() => setShortcut(item.id, null)} className="qp-btn qp-btn-ghost qp-btn-sm px-1.5"><X size={12} /></button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </QuietSection>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
