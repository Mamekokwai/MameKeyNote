import { useEffect, useState } from "react";
import {
  Check,
  FolderOpen,
  Keyboard,
  Palette,
  ShieldCheck,
  Store,
  X,
} from "lucide-react";
import { APP_BRAND_NAME } from "@mamekeynote/core";
import { pickText, useLocale } from "../i18n/index.js";
import {
  QuietBadge,
  QuietButton,
  QuietInput,
  QuietSegmented,
  QuietSwitch,
} from "../shared/index.js";
import {
  COLOR_SCHEMES,
  SCHEME_LABELS,
  type ColorScheme,
  type ThemeVariantPreference,
} from "../theme/presets.js";
import type { ThemePreferences } from "../theme/themeController.js";
import type { DeviceSettings } from "../utils/deviceSettings.js";

const ONBOARDING_COMPLETED_KEY = "mamekeynote.onboarding.v1.completed";

export function loadOnboardingCompleted(): boolean {
  if (typeof localStorage === "undefined") return false;
  try {
    return localStorage.getItem(ONBOARDING_COMPLETED_KEY) === "1";
  } catch {
    return false;
  }
}

export function markOnboardingCompleted(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(ONBOARDING_COMPLETED_KEY, "1");
  } catch {
    // ignore storage quota errors
  }
}

export interface OnboardingModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly themePrefs: ThemePreferences;
  readonly onChangeVariant: (variant: ThemeVariantPreference) => void;
  readonly onChangeScheme: (scheme: ColorScheme) => void;
  readonly deviceSettings: DeviceSettings;
  readonly onChangeDeviceSettings: (patch: Partial<DeviceSettings>) => void;
  readonly dataDir: string;
  readonly isPortable: boolean;
  readonly canChooseDataDir: boolean;
  readonly onChooseDataDir?: () => void;
  readonly onOpenStore: () => void;
  readonly referenceHotkey: string;
  readonly referenceHotkeyError?: string | null;
  readonly onChangeReferenceHotkey?: (combo: string) => void;
  readonly referenceAutoSwitch: boolean;
  readonly onChangeReferenceAutoSwitch?: (enabled: boolean) => void;
}

const TOTAL_STEPS = 4;

export function OnboardingModal({
  open,
  onClose,
  themePrefs,
  onChangeVariant,
  onChangeScheme,
  deviceSettings,
  onChangeDeviceSettings,
  dataDir,
  isPortable,
  canChooseDataDir,
  onChooseDataDir,
  onOpenStore,
  referenceHotkey,
  referenceHotkeyError,
  onChangeReferenceHotkey,
  referenceAutoSwitch,
  onChangeReferenceAutoSwitch,
}: OnboardingModalProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [step, setStep] = useState(0);
  const [hotkeyDraft, setHotkeyDraft] = useState(referenceHotkey);

  useEffect(() => {
    setHotkeyDraft(referenceHotkey);
  }, [referenceHotkey]);

  useEffect(() => {
    if (open) {
      setStep(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        markOnboardingCompleted();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const finish = () => {
    if (onChangeReferenceHotkey && hotkeyDraft.trim() !== referenceHotkey) {
      onChangeReferenceHotkey(hotkeyDraft.trim());
    }
    markOnboardingCompleted();
    onClose();
  };

  const stepMeta = [
    {
      icon: <Palette size={15} aria-hidden="true" />,
      title: t("语言与外观", "Language & Appearance"),
      desc: t(
        "选择界面语言、浅色/深色模式与主题配色，即时生效。",
        "Choose your language, appearance mode, and accent palette with live preview.",
      ),
    },
    {
      icon: <FolderOpen size={15} aria-hidden="true" />,
      title: t("数据保存目录", "Data Directory"),
      desc: t(
        "所有键位表均以纯 JSON 保存在本地目录，随时可备份或指向 Obsidian 仓库。",
        "All keymaps are saved as plain JSON on disk—easy to back up or point to an Obsidian vault.",
      ),
    },
    {
      icon: <Keyboard size={15} aria-hidden="true" />,
      title: t("数组起步与官方商店", "Layouts & Official Store"),
      desc: t(
        "内置 100 款常用软件双语键位，支持自定义 KLE / VIA / QMK 多层键盘。",
        "100 official bilingual app keymaps built into the Store, plus custom KLE / VIA / QMK layouts.",
      ),
    },
    {
      icon: <ShieldCheck size={15} aria-hidden="true" />,
      title: t("查阅模式与隐私选择", "Reference Mode & Privacy"),
      desc: t(
        "边用其他软件边置顶查快捷键；所有涉及系统感知的功能均透明可控。",
        "Keep a compact always-on-top reference board while working; every system feature is transparent.",
      ),
    },
  ][step]!;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.48)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) finish();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(`欢迎使用 ${APP_BRAND_NAME}`, `Welcome to ${APP_BRAND_NAME}`)}
        data-testid="onboarding-modal"
        className="qp-panel flex w-full max-w-xl cursor-default select-none flex-col overflow-hidden"
        style={{ boxShadow: "var(--qp-shadow-overlay)" }}
      >
        {/* Header */}
        <div
          className="flex items-start justify-between gap-3 px-5 py-4"
          style={{ borderBottom: "1px solid var(--qp-border-subtle)" }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              style={{
                backgroundColor: "var(--qp-accent-muted)",
                color: "var(--qp-accent-default)",
              }}
            >
              {stepMeta.icon}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="qp-section-title m-0">{stepMeta.title}</h2>
                <QuietBadge tone="neutral">
                  {step + 1} / {TOTAL_STEPS}
                </QuietBadge>
              </div>
              <p className="qp-caption m-0 mt-0.5">{stepMeta.desc}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label={t("跳过引导", "Skip onboarding")}
            onClick={finish}
            className="qp-btn qp-btn-ghost qp-btn-sm shrink-0 px-1.5"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex min-h-[220px] flex-col gap-4 px-5 py-4">
          {step === 0 ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium">
                  {t("界面语言", "Interface language")}
                </span>
                <QuietSegmented<DeviceSettings["locale"]>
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

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium">
                  {t("外观模式", "Appearance")}
                </span>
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
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium">
                  {t("主题配色", "Theme color")}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_SCHEMES.map((scheme) => {
                    const active = themePrefs.scheme === scheme;
                    return (
                      <QuietButton
                        key={scheme}
                        size="sm"
                        variant={active ? "primary" : "secondary"}
                        icon={active ? <Check size={12} /> : undefined}
                        onClick={() => onChangeScheme(scheme)}
                      >
                        {scheme === "default"
                          ? t(SCHEME_LABELS[scheme], "Default")
                          : SCHEME_LABELS[scheme]}
                      </QuietButton>
                    );
                  })}
                </div>
              </div>
            </>
          ) : step === 1 ? (
            <div className="flex flex-col gap-3">
              <div className="qp-subpanel-inset flex flex-col gap-1.5 p-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold">
                    {t("当前数据目录", "Current data directory")}
                  </span>
                  {isPortable ? (
                    <QuietBadge tone="ready">
                      {t("便携模式", "Portable Mode")}
                    </QuietBadge>
                  ) : null}
                </div>
                <code className="qp-mono qp-caption break-all">
                  {dataDir || t("默认本地存储", "Default local storage")}
                </code>
              </div>
              {canChooseDataDir && onChooseDataDir && !isPortable ? (
                <div>
                  <QuietButton
                    size="sm"
                    variant="secondary"
                    icon={<FolderOpen size={13} />}
                    onClick={onChooseDataDir}
                  >
                    {t("更换数据目录…", "Choose Data Folder…")}
                  </QuietButton>
                </div>
              ) : null}
              <p className="qp-caption m-0 leading-relaxed">
                {t(
                  "提示：如需绿色免安装随身带走，可在 exe 同级目录新建一个 Data 文件夹，重启即可自动切换便携模式。",
                  "Tip: Create a Data folder next to the executable for portable mode across machines.",
                )}
              </p>
            </div>
          ) : step === 2 ? (
            <div className="flex flex-col gap-3">
              <div className="qp-subpanel-inset flex flex-col gap-2 p-3.5">
                <span className="text-xs font-semibold">
                  {t("100 款官方常用软件键位开箱即用", "100 Official App Keymaps Ready to Import")}
                </span>
                <p className="qp-caption m-0 leading-relaxed">
                  {t(
                    "涵盖 Blender、Premiere Pro、Photoshop、VS Code、Figma、Obsidian、CAD 与音频宿主，支持中英双语与 Win/Mac 切换。",
                    "Covers Blender, Premiere Pro, Photoshop, VS Code, Figma, Obsidian, CAD, and DAWs with bilingual Win/Mac support.",
                  )}
                </p>
                <div className="pt-1">
                  <QuietButton
                    size="sm"
                    variant="primary"
                    icon={<Store size={13} />}
                    onClick={() => {
                      finish();
                      onOpenStore();
                    }}
                  >
                    {t("完成引导并前往商店导入", "Finish & Open Store")}
                  </QuietButton>
                </div>
              </div>
              <p className="qp-caption m-0 leading-relaxed">
                {t(
                  "客制化键盘用户可在工作台右上角配列下拉菜单中导入 KLE / VIA / QMK 多层配列。",
                  "Custom keyboard users can import KLE / VIA / QMK multi-layer layouts from the layout dropdown in Workbench.",
                )}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-xs font-semibold">
                    {t("按前台软件自动切换键位表", "Auto-switch keymap by active app")}
                  </span>
                  <span className="qp-caption">
                    {t(
                      "仅读取当前前台程序文件名（如 blender.exe），绝不读取窗口标题、不存储、不联网。",
                      "Only reads the active executable name (e.g. blender.exe)—never window titles, never stored.",
                    )}
                  </span>
                </div>
                <QuietSwitch
                  checked={referenceAutoSwitch}
                  label={t("按前台软件自动切换键位表", "Auto-switch keymap by active app")}
                  onChange={(checked) => onChangeReferenceAutoSwitch?.(checked)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <QuietInput
                  label={t("全局唤起查阅搜索快捷键", "Global Reference Mode / Search Hotkey")}
                  value={hotkeyDraft}
                  onChange={(e) => setHotkeyDraft(e.target.value)}
                  onBlur={() => {
                    if (onChangeReferenceHotkey && hotkeyDraft.trim() !== referenceHotkey) {
                      onChangeReferenceHotkey(hotkeyDraft.trim());
                    }
                  }}
                  placeholder="Alt+Shift+K"
                />
                {referenceHotkeyError ? (
                  <span
                    role="alert"
                    className="text-xs"
                    style={{ color: "var(--qp-status-danger)" }}
                  >
                    {referenceHotkeyError}
                  </span>
                ) : (
                  <span className="qp-caption">
                    {t(
                      "在查阅模式下按下此快捷键即可聚焦搜索框，按 Esc 立即将焦点交还原软件。",
                      "Press in Reference Mode to focus search; press Esc to return focus to your previous app.",
                    )}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between gap-2 px-5 py-3"
          style={{ borderTop: "1px solid var(--qp-border-subtle)" }}
        >
          <QuietButton size="sm" variant="ghost" onClick={finish}>
            {t("跳过", "Skip")}
          </QuietButton>
          <div className="flex items-center gap-2">
            {step > 0 ? (
              <QuietButton
                size="sm"
                variant="secondary"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
              >
                {t("上一步", "Back")}
              </QuietButton>
            ) : null}
            {step < TOTAL_STEPS - 1 ? (
              <QuietButton
                size="sm"
                variant="primary"
                onClick={() => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1))}
              >
                {t("下一步", "Next")}
              </QuietButton>
            ) : (
              <QuietButton size="sm" variant="primary" onClick={finish}>
                {t("开始使用", "Get Started")}
              </QuietButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
