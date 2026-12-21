import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Download,
  FolderOpen,
  Keyboard,
  Palette,
  RotateCcw,
  SlidersHorizontal,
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
import {
  exportPersonalizationJson,
  formatCssFontStack,
  matchPersonalizationPreset,
  parsePersonalizationJson,
  PERSONALIZATION_PRESETS,
  type DeviceSettings,
  type ExportImageScale,
  type ExportImageTheme,
  type FontSetting,
} from "../utils/deviceSettings.js";
import {
  filterSettingsCatalog,
  findSettingsCatalogItem,
  type SettingsSection,
} from "../utils/settingsCatalog.js";
import {
  clampKeycapRadius,
  clampKeyGap,
  clampListColumns,
  clampSparseLayerThreshold,
  computeKeycapTypography,
  createKeyboardTypographyPolicy,
  formatKeycapActionLines,
  formatLayerShortcut,
  MAX_KEYCAP_RADIUS,
  MAX_KEY_GAP,
  MAX_LIST_COLUMNS,
  MAX_SPARSE_LAYER_THRESHOLD,
  MIN_KEYCAP_RADIUS,
  MIN_KEY_GAP,
  MIN_LIST_COLUMNS,
  MIN_SPARSE_LAYER_THRESHOLD,
  type AppLocale,
  type BoundKeyVisualStyle,
  type KeycapVisualStyle,
  type ListItemVisualStyle,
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
  const [importBoxOpen, setImportBoxOpen] = useState(false);
  const [importDraft, setImportDraft] = useState("");
  const [portableNotice, setPortableNotice] = useState<{
    tone: "ready" | "danger";
    text: string;
  } | null>(null);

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
    { id: "personalization", label: t("个性化", "Personalization"), icon: <SlidersHorizontal size={15} /> },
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

          {section === "personalization" && deviceSettings && onChangeDeviceSettings ? (() => {
            const activePresetId = matchPersonalizationPreset(deviceSettings);
            const previewActionLayout = formatKeycapActionLines(
              t("重复上次", "Repeat Last"),
              deviceSettings.fourCharMode,
            );
            const previewStageStyle = {
              "--qp-key-radius": `${clampKeycapRadius(deviceSettings.keycapRadius)}px`,
              "--qp-key-gap": `${clampKeyGap(deviceSettings.keyGap)}px`,
              ...(deviceSettings.keyLabelFont.family
                ? { "--qp-font-key-label": deviceSettings.keyLabelFont.family }
                : {}),
              "--qp-size-key-label": `${Math.min(deviceSettings.keyLabelFont.sizePx, 16)}px`,
              ...(deviceSettings.keyActionFont.family
                ? { "--qp-font-key-action": deviceSettings.keyActionFont.family }
                : {}),
              "--qp-size-key-action": `${Math.min(deviceSettings.keyActionFont.sizePx, 15)}px`,
              ...(deviceSettings.listFont.family
                ? { "--qp-font-list": deviceSettings.listFont.family }
                : {}),
              "--qp-size-list": `${deviceSettings.listFont.sizePx}px`,
            } as CSSProperties;

            const handleCopyPortableJson = () => {
              const json = exportPersonalizationJson(deviceSettings);
              if (
                typeof navigator !== "undefined" &&
                navigator.clipboard &&
                typeof navigator.clipboard.writeText === "function"
              ) {
                void navigator.clipboard
                  .writeText(json)
                  .then(() => {
                    setPortableNotice({
                      tone: "ready",
                      text: t(
                        "已复制个性化配置 JSON，可直接粘贴导入到 Obsidian 或网页端",
                        "Copied personalization JSON. Paste into Obsidian or Web to import.",
                      ),
                    });
                  })
                  .catch(() => {
                    setPortableNotice({
                      tone: "danger",
                      text: t("复制失败，请检查剪贴板权限", "Clipboard write failed"),
                    });
                  });
              } else {
                setImportDraft(json);
                setImportBoxOpen(true);
                setPortableNotice({
                  tone: "ready",
                  text: t(
                    "已展开配置 JSON，可手动全选复制",
                    "Config JSON shown below for manual copy",
                  ),
                });
              }
            };

            const handleApplyImportJson = () => {
              const patch = parsePersonalizationJson(importDraft);
              if (!patch) {
                setPortableNotice({
                  tone: "danger",
                  text: t(
                    "JSON 格式无效或未包含可识别的个性化字段",
                    "Invalid JSON or no recognizable personalization fields found",
                  ),
                });
                return;
              }
              onChangeDeviceSettings(patch);
              setImportBoxOpen(false);
              setImportDraft("");
              setPortableNotice({
                tone: "ready",
                text: t(
                  "已成功导入并应用个性化配置",
                  "Personalization configuration imported and applied",
                ),
              });
            };

            return (
              <>
                {/* 实时迷你键帽 + 列表预览条 */}
                <QuietSection
                  title={t("实时预览", "Live Preview")}
                  description={t(
                    "调整下方任意参数，键帽造型、圆角、间距与组合键列表样式即时生效（导出图片同步一致）。",
                    "Every tweak updates keycap shape, radius, spacing, and list items live (synced with exports).",
                  )}
                  action={
                    onResetDeviceSettings ? (
                      <QuietButton
                        size="sm"
                        variant="ghost"
                        icon={<RotateCcw size={13} />}
                        onClick={onResetDeviceSettings}
                      >
                        {t("恢复默认", "Reset")}
                      </QuietButton>
                    ) : null
                  }
                >
                  <div
                    className="qp-personalization-preview"
                    data-testid="personalization-preview"
                  >
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="qp-caption font-semibold">
                        {deviceSettings.showLayerCounts
                          ? t("Ctrl · 2 条", "Ctrl · 2")
                          : "Ctrl"}
                      </span>
                      <span className="qp-caption qp-mono">
                        {deviceSettings.keycapRadius}px · {t("间距", "Gap")} {deviceSettings.keyGap}
                      </span>
                    </div>
                    <div
                      className="qp-keyboard-stage qp-preview-stage"
                      data-keycap-style={deviceSettings.keycapStyle}
                      data-bound-style={deviceSettings.boundKeyStyle}
                      style={previewStageStyle}
                    >
                      <div className="qp-preview-keys">
                        <div className="qp-preview-key-cell">
                          <div className="qp-keycap qp-keycap-mod-active">
                            <span className="qp-keycap-label">Ctrl</span>
                          </div>
                        </div>
                        <div className="qp-preview-key-cell">
                          <div className="qp-keycap qp-keycap-bound">
                            <span className="qp-keycap-label">D</span>
                            {previewActionLayout.twoLine &&
                            previewActionLayout.lines.length >= 2 ? (
                              <span className="qp-keycap-action qp-keycap-action-two-line">
                                <span className="truncate">{previewActionLayout.lines[0]}</span>
                                <span className="truncate">{previewActionLayout.lines[1]}</span>
                              </span>
                            ) : (
                              <span className="qp-keycap-action truncate">
                                {previewActionLayout.lines[0]}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="qp-preview-key-cell">
                          <div className="qp-keycap">
                            <span className="qp-keycap-label">A</span>
                            {deviceSettings.showSubLabels ? (
                              <span className="qp-keycap-sublabel">@</span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div
                      className="qp-overview-panel qp-preview-list-wrap mt-2"
                      data-list-style={deviceSettings.listItemStyle}
                      style={previewStageStyle}
                    >
                      <div className="qp-overview-bubble-list">
                        {(
                          [
                            [["Ctrl"], "D", t("重复上次", "Repeat Last")],
                            [["Ctrl", "Alt"], "A", t("水平垂直", "Align HV")],
                          ] as const
                        ).map(([mods, keyLabel, action]) => (
                          <span key={keyLabel} className="qp-overview-bubble">
                            {deviceSettings.showCategoryDot ? (
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: "var(--qp-accent-default)" }}
                                aria-hidden="true"
                              />
                            ) : null}
                            <span className="qp-overview-bubble-key">
                              {formatLayerShortcut(
                                mods,
                                keyLabel,
                                deviceSettings.omitModifierPrefix,
                              )}
                            </span>
                            <span className="qp-overview-bubble-action">
                              {action}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </QuietSection>

                {/* 4 套一键视觉预设 */}
                <QuietSection
                  title={t("一键视觉预设", "Visual Presets")}
                  description={t(
                    "选择精选预设快速换肤，切换后仍可自由微调下方任意元素。",
                    "Pick a curated visual style in one click, then fine-tune any detail below.",
                  )}
                >
                  <div
                    className="qp-preset-grid"
                    data-setting-id="personalization.preset"
                  >
                    {PERSONALIZATION_PRESETS.map((preset) => {
                      const active = activePresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangeDeviceSettings(preset.patch)}
                          className={`qp-preset-card ${
                            active ? "qp-preset-card-active" : ""
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold">
                              {t(preset.nameZh, preset.nameEn)}
                            </span>
                            {active ? (
                              <Check
                                size={13}
                                style={{ color: "var(--qp-accent-default)" }}
                                aria-hidden="true"
                              />
                            ) : null}
                          </div>
                          <span className="qp-caption text-left">
                            {t(preset.descZh, preset.descEn)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </QuietSection>

                {/* 键帽与绑定造型 */}
                <QuietSection title={t("键帽与绑定样式", "Keycaps & Bound Keys")}>
                  <QuietSettingRow
                    dataSettingId="personalization.keycapStyle"
                    title={t("键帽造型", "Keycap style")}
                    description={t(
                      "扁平清爽、拟真机械（立体底座裙边）或极简线框",
                      "Flat, sculpted mechanical skirt, or minimalist outlined",
                    )}
                    control={
                      <QuietSegmented<KeycapVisualStyle>
                        ariaLabel={t("键帽造型", "Keycap style")}
                        value={deviceSettings.keycapStyle}
                        onChange={(v) =>
                          onChangeDeviceSettings({ keycapStyle: v })
                        }
                        options={[
                          { value: "flat", label: t("扁平", "Flat") },
                          { value: "sculpted", label: t("机械", "Sculpted") },
                          { value: "outlined", label: t("线框", "Outlined") },
                        ]}
                      />
                    }
                  />
                  <QuietSettingRow
                    dataSettingId="personalization.boundKeyStyle"
                    title={t("已绑定键样式", "Bound key style")}
                    description={t(
                      "控制已绑定快捷键的高亮方式",
                      "How keys with bindings are highlighted",
                    )}
                    control={
                      <QuietSegmented<BoundKeyVisualStyle>
                        ariaLabel={t("已绑定键样式", "Bound key style")}
                        value={deviceSettings.boundKeyStyle}
                        onChange={(v) =>
                          onChangeDeviceSettings({ boundKeyStyle: v })
                        }
                        options={[
                          { value: "solid", label: t("实心", "Solid") },
                          { value: "tinted", label: t("浅底", "Tinted") },
                          { value: "accent-bar", label: t("色条", "Bar") },
                        ]}
                      />
                    }
                  />
                  <QuietSettingRow
                    dataSettingId="personalization.keycapRadius"
                    title={t("键帽圆角", "Keycap corner radius")}
                    description={t(
                      `调节键帽四角弧度（${MIN_KEYCAP_RADIUS}–${MAX_KEYCAP_RADIUS} px）`,
                      `Corner rounding (${MIN_KEYCAP_RADIUS}–${MAX_KEYCAP_RADIUS} px)`,
                    )}
                    control={
                      <div className="flex items-center gap-2.5">
                        <input
                          type="range"
                          aria-label={t("键帽圆角", "Keycap corner radius")}
                          min={MIN_KEYCAP_RADIUS}
                          max={MAX_KEYCAP_RADIUS}
                          step={1}
                          value={clampKeycapRadius(deviceSettings.keycapRadius)}
                          onChange={(e) =>
                            onChangeDeviceSettings({
                              keycapRadius: clampKeycapRadius(
                                Number(e.target.value),
                              ),
                            })
                          }
                          className="qp-range"
                        />
                        <span className="qp-caption qp-mono w-9 text-right">
                          {clampKeycapRadius(deviceSettings.keycapRadius)}px
                        </span>
                      </div>
                    }
                  />
                  <QuietSettingRow
                    dataSettingId="personalization.keyGap"
                    title={t("按键间距", "Key spacing")}
                    description={t(
                      `调节键帽之间的呼吸空隙（${MIN_KEY_GAP}–${MAX_KEY_GAP}）`,
                      `Gap density between keycaps (${MIN_KEY_GAP}–${MAX_KEY_GAP})`,
                    )}
                    control={
                      <div className="flex items-center gap-2.5">
                        <input
                          type="range"
                          aria-label={t("按键间距", "Key spacing")}
                          min={MIN_KEY_GAP}
                          max={MAX_KEY_GAP}
                          step={1}
                          value={clampKeyGap(deviceSettings.keyGap)}
                          onChange={(e) =>
                            onChangeDeviceSettings({
                              keyGap: clampKeyGap(Number(e.target.value)),
                            })
                          }
                          className="qp-range"
                        />
                        <span className="qp-caption qp-mono w-9 text-right">
                          {clampKeyGap(deviceSettings.keyGap)}
                        </span>
                      </div>
                    }
                  />
                </QuietSection>

                {/* 列表与信息密度 */}
                <QuietSection title={t("列表与信息密度", "List & Information Density")}>
                  <QuietSettingRow
                    dataSettingId="personalization.listItemStyle"
                    title={t("列表项样式", "List item style")}
                    description={t(
                      "快捷键列表项的容器造型",
                      "Container style for shortcut list items",
                    )}
                    control={
                      <QuietSegmented<ListItemVisualStyle>
                        ariaLabel={t("列表项样式", "List item style")}
                        value={deviceSettings.listItemStyle}
                        onChange={(v) =>
                          onChangeDeviceSettings({ listItemStyle: v })
                        }
                        options={[
                          { value: "card", label: t("卡片", "Card") },
                          { value: "pill", label: t("胶囊", "Pill") },
                          { value: "minimal", label: t("极简", "Minimal") },
                        ]}
                      />
                    }
                  />
                  {switchRow(
                    "omitModifierPrefix",
                    t("省略组合键前置修饰键", "Omit modifier prefix in combo lists"),
                    t(
                      "在 Ctrl / Alt / Ctrl + Alt 等修饰键层列表中统一显示 + A，节省横向空间",
                      "Show compact + A inside modifier layer lists instead of repeating prefixes",
                    ),
                    "personalization.omitModifierPrefix",
                  )}
                  {switchRow(
                    "showCategoryDot",
                    t("列表显示分类色圆点", "Show category color dots"),
                    t(
                      "在快捷键列表项左侧显示分类颜色标识点",
                      "Show a category color indicator dot beside each list item",
                    ),
                    "personalization.showCategoryDot",
                  )}
                  {switchRow(
                    "showLayerCounts",
                    t("显示层快捷键统计", "Show per-layer shortcut counts"),
                    t(
                      "在各层标题旁显示绑定条数",
                      "Display shortcut counts beside each layer heading",
                    ),
                    "personalization.showLayerCounts",
                  )}
                  {switchRow(
                    "sparseLayerCompact",
                    t("少量快捷键时紧凑显示", "Compact sparse layers"),
                    t(
                      "非完整键盘模式下，本层绑定数不超过阈值时只紧凑渲染已绑定按键",
                      "When Full Keyboard is off and a layer has few bindings, render bound keys compactly",
                    ),
                    "personalization.sparseLayerCompact",
                  )}
                  <div
                    data-setting-id="personalization.sparseLayerThreshold"
                    className={`qp-setting-row ${
                      !deviceSettings.sparseLayerCompact ? "opacity-50" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium">
                        {t("稀疏层阈值", "Sparse layer threshold")}
                      </div>
                      <div className="qp-caption">
                        {t(
                          `本层已绑定按键数 ≤ 阈值时启用紧凑显示（${MIN_SPARSE_LAYER_THRESHOLD}–${MAX_SPARSE_LAYER_THRESHOLD}）`,
                          `Use compact display when bound keys ≤ threshold (${MIN_SPARSE_LAYER_THRESHOLD}–${MAX_SPARSE_LAYER_THRESHOLD})`,
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <input
                        type="range"
                        aria-label={t("稀疏层阈值", "Sparse layer threshold")}
                        min={MIN_SPARSE_LAYER_THRESHOLD}
                        max={MAX_SPARSE_LAYER_THRESHOLD}
                        step={1}
                        disabled={!deviceSettings.sparseLayerCompact}
                        value={clampSparseLayerThreshold(
                          deviceSettings.sparseLayerThreshold,
                        )}
                        onChange={(e) =>
                          onChangeDeviceSettings({
                            sparseLayerThreshold: clampSparseLayerThreshold(
                              Number(e.target.value),
                            ),
                          })
                        }
                        className="w-24 cursor-pointer"
                      />
                      <span className="qp-mono w-6 text-right text-xs font-semibold">
                        {clampSparseLayerThreshold(
                          deviceSettings.sparseLayerThreshold,
                        )}
                      </span>
                    </div>
                  </div>
                </QuietSection>

                {/* 跨端配置移植 */}
                <QuietSection
                  title={t("跨端配置移植", "Portable Configuration")}
                  description={t(
                    "一键导出或导入个性化 JSON，在 Obsidian 插件、桌面端与网页端之间无缝迁移外观。",
                    "Copy or import personalization JSON to sync visual preferences across Obsidian, Desktop, and Web.",
                  )}
                >
                  <div
                    className="flex flex-col gap-2 py-1"
                    data-setting-id="personalization.portable"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <QuietButton
                        size="sm"
                        variant="secondary"
                        icon={<Copy size={13} />}
                        onClick={handleCopyPortableJson}
                      >
                        {t("复制配置 JSON", "Copy config JSON")}
                      </QuietButton>
                      <QuietButton
                        size="sm"
                        variant="ghost"
                        icon={<Download size={13} />}
                        onClick={() => {
                          setImportBoxOpen((v) => !v);
                          setPortableNotice(null);
                        }}
                      >
                        {t("导入配置 JSON", "Import config JSON")}
                      </QuietButton>
                    </div>
                    {importBoxOpen ? (
                      <div className="flex flex-col gap-2 pt-1">
                        <textarea
                          aria-label={t("粘贴个性化配置 JSON", "Paste personalization JSON")}
                          rows={5}
                          value={importDraft}
                          onChange={(e) => setImportDraft(e.target.value)}
                          placeholder='{"schema":"mamekeynote.personalization.v1","settings":{...}}'
                          className="qp-input qp-mono h-auto py-2 text-xs"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <QuietButton
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setImportBoxOpen(false);
                              setImportDraft("");
                            }}
                          >
                            {t("取消", "Cancel")}
                          </QuietButton>
                          <QuietButton
                            size="sm"
                            variant="primary"
                            onClick={handleApplyImportJson}
                          >
                            {t("导入并应用", "Import & Apply")}
                          </QuietButton>
                        </div>
                      </div>
                    ) : null}
                    {portableNotice ? (
                      <div
                        role="status"
                        className={`qp-caption ${
                          portableNotice.tone === "danger"
                            ? "text-[var(--qp-status-danger)]"
                            : "text-[var(--qp-status-ready)]"
                        }`}
                      >
                        {portableNotice.text}
                      </div>
                    ) : null}
                  </div>
                </QuietSection>
              </>
            );
          })() : null}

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

          {section === "fonts" && deviceSettings && onChangeDeviceSettings ? (() => {
            const fontPreviewVars: CSSProperties & Record<string, string> = {
              "--qp-key-radius": `${clampKeycapRadius(deviceSettings.keycapRadius)}px`,
              "--qp-key-gap": `${clampKeyGap(deviceSettings.keyGap)}px`,
              "--qp-font-key-label": formatCssFontStack(
                deviceSettings.keyLabelFont.family,
                "var(--qp-font-mono)",
              ),
              "--qp-size-key-label": `${Math.min(deviceSettings.keyLabelFont.sizePx, 16)}px`,
              "--qp-font-key-action": formatCssFontStack(
                deviceSettings.keyActionFont.family,
                "var(--qp-font-sans)",
              ),
              "--qp-size-key-action": `${Math.min(deviceSettings.keyActionFont.sizePx, 15)}px`,
              "--qp-font-list": formatCssFontStack(
                deviceSettings.listFont.family,
                "var(--qp-font-sans)",
              ),
              "--qp-size-list": `${deviceSettings.listFont.sizePx}px`,
            };
            const fontPreviewPolicy = createKeyboardTypographyPolicy({
              baseKeyFontSize: deviceSettings.keyLabelFont.sizePx,
              baseActionFontSize: deviceSettings.keyActionFont.sizePx,
              baseListFontSize: deviceSettings.listFont.sizePx,
              adaptive: true,
            });
            const PREVIEW_COLS = 6;
            const PREVIEW_ROWS = 2;
            const PREVIEW_UNIT_PX = 56;
            const previewGapPx = clampKeyGap(deviceSettings.keyGap);
            const previewKeys: ReadonlyArray<{
              readonly code: string;
              readonly x: number;
              readonly y: number;
              readonly w: number;
              readonly h: number;
              readonly action: string;
              readonly kind: "bound" | "unbound" | "modifier";
            }> = [
              { code: "Tab", x: 0, y: 0, w: 1.5, h: 1, action: "", kind: "unbound" },
              { code: "Q", x: 1.5, y: 0, w: 1, h: 1, action: t("绘制圆形", "Circle"), kind: "bound" },
              { code: "W", x: 2.5, y: 0, w: 1, h: 1, action: t("中心矩形", "Cent Rect"), kind: "bound" },
              { code: "E", x: 3.5, y: 0, w: 1, h: 1, action: "", kind: "unbound" },
              { code: "Ctrl", x: 0, y: 1, w: 1.25, h: 1, action: "", kind: "modifier" },
              { code: "Alt", x: 1.25, y: 1, w: 1.25, h: 1, action: "", kind: "unbound" },
              { code: "Space", x: 2.5, y: 1, w: 2.25, h: 1, action: t("完成草图", "Finish"), kind: "bound" },
            ];
            const isoEnterActionLayout = formatKeycapActionLines(
              t("确认草图", "Confirm"),
              deviceSettings.fourCharMode,
            );
            const isoEnterTypo = computeKeycapTypography({
              keyWidthPx: 1.25 * PREVIEW_UNIT_PX - previewGapPx * 2,
              keyHeightPx: 2 * PREVIEW_UNIT_PX - previewGapPx * 2,
              label: "Enter",
              actionLines: isoEnterActionLayout.lines,
              policy: fontPreviewPolicy,
              padX: 4,
              padY: 4,
            });
            const isoEnterFill =
              deviceSettings.boundKeyStyle === "accent-bar"
                ? deviceSettings.keycapStyle === "outlined"
                  ? "transparent"
                  : "var(--qp-bg-panel)"
                : "var(--qp-accent-muted)";
            const isoEnterStroke =
              deviceSettings.boundKeyStyle === "accent-bar"
                ? "var(--qp-border-default)"
                : "var(--qp-accent-default)";
            const isoEnterRadius = Math.min(
              14,
              Math.max(4, clampKeycapRadius(deviceSettings.keycapRadius) * 1.4),
            );
            const r = isoEnterRadius;
            // ISO L-shaped Enter in 150x200 coordinate space (top arm 1.5u = 150, lower leg 1.25u = 125 starting at x=25)
            const isoEnterPath = [
              `M ${2 + r} 2`,
              `H ${148 - r}`,
              `Q 148 2 148 ${2 + r}`,
              `V ${198 - r}`,
              `Q 148 198 ${148 - r} 198`,
              `H ${27 + r}`,
              `Q 27 198 27 ${198 - r}`,
              `V ${98 + 4}`,
              `Q 27 98 ${27 - 4} 98`,
              `H ${2 + r}`,
              `Q 2 98 2 ${98 - r}`,
              `V ${2 + r}`,
              `Q 2 2 ${2 + r} 2`,
              "Z",
            ].join(" ");
            return (
              <>
                <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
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
                        ["keyLabelFont", t("键帽按键名", "Keycap label"), 8, 16],
                        ["keyActionFont", t("键帽操作名", "Keycap action"), 8, 15],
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

                  <QuietSection
                    title={t("预览效果", "Live Preview")}
                    description={t(
                      "实时反映键帽键名、操作名与下方列表的字体及字号",
                      "Live preview of keycap label, action, and shortcut list fonts",
                    )}
                  >
                    <div
                      className="qp-subpanel-inset flex flex-col gap-3 p-3"
                      data-keycap-style={deviceSettings.keycapStyle}
                      data-bound-style={deviceSettings.boundKeyStyle}
                      style={fontPreviewVars}
                    >
                      <div className="mx-auto w-full max-w-[348px]">
                        <div
                          className="relative w-full select-none"
                          style={{ aspectRatio: `${PREVIEW_COLS} / ${PREVIEW_ROWS}` }}
                          aria-label={t("键帽比例与字体实时预览", "Proportional keycap font preview")}
                        >
                          {previewKeys.map((k) => {
                            const actionLayout =
                              k.kind === "bound"
                                ? formatKeycapActionLines(
                                    k.action,
                                    deviceSettings.fourCharMode,
                                  )
                                : null;
                            const typo = computeKeycapTypography({
                              keyWidthPx: k.w * PREVIEW_UNIT_PX - previewGapPx * 2,
                              keyHeightPx: k.h * PREVIEW_UNIT_PX - previewGapPx * 2,
                              label: k.code,
                              actionLines: actionLayout ? actionLayout.lines : [],
                              policy: fontPreviewPolicy,
                              padX: 4,
                              padY: 3,
                            });
                            const kindClass =
                              k.kind === "bound"
                                ? "qp-keycap-bound"
                                : k.kind === "modifier"
                                  ? "qp-keycap-mod-active"
                                  : "";
                            return (
                              <div
                                key={k.code}
                                className="qp-key-slot"
                                style={{
                                  left: `${(k.x / PREVIEW_COLS) * 100}%`,
                                  top: `${(k.y / PREVIEW_ROWS) * 100}%`,
                                  width: `${(k.w / PREVIEW_COLS) * 100}%`,
                                  height: `${(k.h / PREVIEW_ROWS) * 100}%`,
                                }}
                              >
                                <div className={`qp-keycap cursor-default ${kindClass}`}>
                                  <span
                                    className="qp-keycap-label"
                                    style={{ fontSize: `${typo.keyFontSize}px` }}
                                  >
                                    {k.code}
                                  </span>
                                  {k.kind === "bound" && actionLayout ? (
                                    actionLayout.twoLine &&
                                    actionLayout.lines.length >= 2 ? (
                                      <span
                                        className="qp-keycap-action qp-keycap-action-two-line"
                                        style={{
                                          fontSize: `${typo.actionFontSize}px`,
                                          lineHeight: typo.lineHeight,
                                        }}
                                      >
                                        <span className="max-w-full truncate">
                                          {actionLayout.lines[0]}
                                        </span>
                                        <span className="max-w-full truncate">
                                          {actionLayout.lines[1]}
                                        </span>
                                      </span>
                                    ) : (
                                      <span
                                        className="qp-keycap-action truncate"
                                        style={{
                                          fontSize: `${typo.actionFontSize}px`,
                                          lineHeight: typo.lineHeight,
                                        }}
                                      >
                                        {actionLayout.lines[0]}
                                      </span>
                                    )
                                  ) : null}
                                </div>
                              </div>
                            );
                          })}

                          {/* 异形 L 型 ISO Enter 键帽预览（固定 1.5u 上翼 + 1.25u 下身，不随窗口拉伸变形） */}
                          <div
                            className="qp-key-slot"
                            style={{
                              left: `${(4.5 / PREVIEW_COLS) * 100}%`,
                              top: "0%",
                              width: `${(1.5 / PREVIEW_COLS) * 100}%`,
                              height: "100%",
                            }}
                          >
                            <div className="relative h-full w-full">
                              <svg
                                viewBox="0 0 150 200"
                                preserveAspectRatio="none"
                                className="block h-full w-full"
                                aria-hidden="true"
                              >
                                <path
                                  d={isoEnterPath}
                                  fill={isoEnterFill}
                                  stroke={isoEnterStroke}
                                  strokeWidth={
                                    deviceSettings.keycapStyle === "outlined" ||
                                    deviceSettings.boundKeyStyle === "tinted"
                                      ? 3
                                      : 2
                                  }
                                />
                                {deviceSettings.boundKeyStyle === "accent-bar" ? (
                                  <rect
                                    x="38"
                                    y="186"
                                    width="98"
                                    height="6"
                                    rx="3"
                                    fill="var(--qp-accent-default)"
                                  />
                                ) : null}
                              </svg>
                              <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-1.5">
                                <span
                                  className="qp-keycap-label"
                                  style={{ fontSize: `${isoEnterTypo.keyFontSize}px` }}
                                >
                                  Enter
                                </span>
                                <div className="pl-[18%] pb-0.5">
                                  {isoEnterActionLayout.twoLine &&
                                  isoEnterActionLayout.lines.length >= 2 ? (
                                    <span
                                      className="qp-keycap-action qp-keycap-action-two-line"
                                      style={{
                                        fontSize: `${isoEnterTypo.actionFontSize}px`,
                                        lineHeight: isoEnterTypo.lineHeight,
                                      }}
                                    >
                                      <span className="max-w-full truncate">
                                        {isoEnterActionLayout.lines[0]}
                                      </span>
                                      <span className="max-w-full truncate">
                                        {isoEnterActionLayout.lines[1]}
                                      </span>
                                    </span>
                                  ) : (
                                    <span
                                      className="qp-keycap-action truncate"
                                      style={{
                                        fontSize: `${isoEnterTypo.actionFontSize}px`,
                                        lineHeight: isoEnterTypo.lineHeight,
                                      }}
                                    >
                                      {isoEnterActionLayout.lines[0]}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { k: "Ctrl + S", v: t("保存当前文档", "Save current document") },
                          { k: "Ctrl + Z", v: t("撤销上一步", "Undo last action") },
                        ].map((row) => (
                          <div
                            key={row.k}
                            className="qp-overview-row pointer-events-none"
                            style={{
                              fontFamily: "var(--qp-font-list)",
                              fontSize: "var(--qp-size-list)",
                            }}
                          >
                            <span className="qp-kbd">{row.k}</span>
                            <span>{row.v}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </QuietSection>
                </div>

                <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
                  <QuietSection title={t("键盘显示", "Keyboard Display")}>
                    {switchRow("compactMode", t("紧凑键盘", "Compact keyboard"), t("隐藏无绑定的功能键、导航与方向键区", "Hide unused function/nav/arrow keys"), "fonts.compactMode")}
                    {switchRow("fourCharMode", t("简化描述", "Short labels"), t("键帽上中文最多 4 个字，英文最多 2 个单词", "Up to 4 Chinese characters or 2 English words on keycaps"), "fonts.fourCharMode")}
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
                </div>
              </>
            );
          })() : null}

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
