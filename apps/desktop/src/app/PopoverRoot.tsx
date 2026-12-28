import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  findBinding,
  type KeyDef,
  type Keymap,
  type ResolvedLocale,
} from "@mamekeynote/core";
import {
  applyThemePreferences,
  COLOR_SCHEMES,
  KeyBindingPopover,
  loadThemePreferences,
  pickText,
  SCHEME_LABELS,
  THEME_PRESETS,
  type ColorScheme,
  type PopoverSavePayload,
  type PopoverSaveResult,
  type ThemeVariant,
} from "@mamekeynote/ui";
import {
  closePopoverWindowDesktop,
  emitPopoverAppearanceDesktop,
  emitPopoverCategoryColorDesktop,
  emitPopoverCategoryLabelDesktop,
  emitPopoverDeleteDesktop,
  emitPopoverSaveDesktop,
  getPopoverPayloadDesktop,
  notifyPopoverReadyDesktop,
  resizePopoverWindowDesktop,
  subscribePopoverUpdateDesktop,
  type AppearancePopoverWindowPayload,
  type BindingPopoverWindowPayload,
  type PopoverWindowPayload,
} from "../platform/popoverService.js";

const LEAVE_CLOSE_DELAY_MS = 180;

function AppearancePopoverContent({
  initial,
  onThemeApplied,
}: {
  readonly initial: AppearancePopoverWindowPayload;
  readonly onThemeApplied: (variant: ThemeVariant, scheme: ColorScheme) => void;
}) {
  const t = (zh: string, en: string) => pickText(initial.locale, zh, en);
  const [headerOpacity, setHeaderOpacity] = useState(initial.headerOpacity);
  const [containerOpacity, setContainerOpacity] = useState(initial.containerOpacity);
  const [keycapOpacity, setKeycapOpacity] = useState(initial.keycapOpacity);
  const [showFrame, setShowFrame] = useState(initial.showFrame);
  const [variant, setVariant] = useState<ThemeVariant>(initial.themeVariant);
  const [scheme, setScheme] = useState<ColorScheme>(initial.colorScheme);

  const handleHeader = (v: number) => {
    setHeaderOpacity(v);
    emitPopoverAppearanceDesktop({ headerOpacity: v });
  };
  const handleContainer = (v: number) => {
    setContainerOpacity(v);
    emitPopoverAppearanceDesktop({ containerOpacity: v });
  };
  const handleKeycap = (v: number) => {
    setKeycapOpacity(v);
    emitPopoverAppearanceDesktop({ keycapOpacity: v });
  };
  const handleToggleFrame = () => {
    const next = !showFrame;
    setShowFrame(next);
    emitPopoverAppearanceDesktop({ showFrame: next });
  };
  const handleVariant = (next: ThemeVariant) => {
    setVariant(next);
    onThemeApplied(next, scheme);
    emitPopoverAppearanceDesktop({ themeVariant: next });
  };
  const handleScheme = (next: ColorScheme) => {
    setScheme(next);
    onThemeApplied(variant, next);
    emitPopoverAppearanceDesktop({ colorScheme: next });
  };
  const handleReset = () => {
    setHeaderOpacity(100);
    setContainerOpacity(100);
    setKeycapOpacity(100);
    setShowFrame(true);
    emitPopoverAppearanceDesktop({
      headerOpacity: 100,
      containerOpacity: 100,
      keycapOpacity: 100,
      globalOpacity: 94,
      showFrame: true,
    });
  };

  return (
    <div className="mkn-popover mkn-popover-standalone mkn-popover-compact">
      <div className="mkn-popover-header" data-tauri-drag-region="">
        <span className="mkn-popover-title" data-tauri-drag-region="">
          {t("查阅外观", "Appearance")}
        </span>
        <button
          type="button"
          className="mkn-embed-btn"
          title={t("恢复默认透明度", "Reset opacity defaults")}
          onClick={handleReset}
        >
          <RotateCcw size={11} aria-hidden="true" />
          <span>{t("重置", "Reset")}</span>
        </button>
      </div>

      {/* 三项细分透明度 */}
      <div className="flex flex-col gap-1.5 py-0.5">
        <label className="flex items-center justify-between gap-2 text-[11px]">
          <span className="shrink-0 text-[var(--qp-text-secondary)]">
            {t("顶部栏", "Header")}
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={headerOpacity}
              onChange={(e) => handleHeader(Number(e.target.value))}
              className="qp-range w-28"
            />
            <span className="w-8 text-right font-mono text-[10.5px] text-[var(--qp-text-secondary)]">
              {headerOpacity}%
            </span>
          </div>
        </label>

        <label className="flex items-center justify-between gap-2 text-[11px]">
          <span className="shrink-0 text-[var(--qp-text-secondary)]">
            {t("容器底板", "Backdrop")}
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={containerOpacity}
              onChange={(e) => handleContainer(Number(e.target.value))}
              className="qp-range w-28"
            />
            <span className="w-8 text-right font-mono text-[10.5px] text-[var(--qp-text-secondary)]">
              {containerOpacity}%
            </span>
          </div>
        </label>

        <label className="flex items-center justify-between gap-2 text-[11px]">
          <span className="shrink-0 text-[var(--qp-text-secondary)]">
            {t("键帽", "Keycaps")}
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="range"
              min={20}
              max={100}
              step={5}
              value={keycapOpacity}
              onChange={(e) => handleKeycap(Number(e.target.value))}
              className="qp-range w-28"
            />
            <span className="w-8 text-right font-mono text-[10.5px] text-[var(--qp-text-secondary)]">
              {keycapOpacity}%
            </span>
          </div>
        </label>

        <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
          <span className="text-[var(--qp-text-secondary)]">
            {t("外框与阴影", "Frame & shadow")}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={showFrame}
            onClick={handleToggleFrame}
            className={`mkn-embed-btn ${showFrame ? "mkn-embed-btn-primary" : ""}`}
          >
            {showFrame ? t("开启", "On") : t("关闭", "Off")}
          </button>
        </div>
      </div>

      {/* 快捷皮肤切换：浅色 / 深色 + 配色方案色块 */}
      <div
        className="flex flex-col gap-1.5 pt-1.5"
        style={{ borderTop: "1px solid var(--qp-border-subtle)" }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--qp-text-secondary)]">
            {t("软件皮肤", "Theme")}
          </span>
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              className={`mkn-embed-btn ${variant === "light" ? "mkn-embed-btn-primary" : ""}`}
              onClick={() => handleVariant("light")}
            >
              {t("浅色", "Light")}
            </button>
            <button
              type="button"
              className={`mkn-embed-btn ${variant === "dark" ? "mkn-embed-btn-primary" : ""}`}
              onClick={() => handleVariant("dark")}
            >
              {t("深色", "Dark")}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-6 gap-1.5 pt-0.5">
          {COLOR_SCHEMES.map((sc) => {
            const preset = THEME_PRESETS[variant][sc];
            const active = sc === scheme;
            return (
              <button
                key={sc}
                type="button"
                title={SCHEME_LABELS[sc]}
                aria-label={SCHEME_LABELS[sc]}
                aria-pressed={active}
                onClick={() => handleScheme(sc)}
                className="flex h-6 items-center justify-center rounded-md border transition-transform"
                style={{
                  backgroundColor: preset.surface,
                  borderColor: active
                    ? "var(--qp-accent-default)"
                    : "var(--qp-border-default)",
                  boxShadow: active
                    ? "0 0 0 1px var(--qp-accent-default)"
                    : undefined,
                }}
              >
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: preset.accent }}
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function PopoverRoot() {
  const [payload, setPayload] = useState<PopoverWindowPayload | null>(null);
  const [revision, setRevision] = useState(0);

  // 记录「鼠标曾进入过编辑窗口」，只有先进入再移出时才自动关闭
  const hasMouseEnteredRef = useRef(false);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contentWrapRef = useRef<HTMLDivElement | null>(null);
  const lastReportedHeightRef = useRef<number>(0);

  const clearLeaveTimer = useCallback(() => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, []);

  // 启动及每次切换按键时同步主窗口的主题偏好（配色方案 + 明暗变体 + 全量 --qp-* 变量）
  const syncMainTheme = useCallback(
    (fallbackVariant?: ThemeVariant, overrideScheme?: ColorScheme) => {
      const prefs = loadThemePreferences();
      const nextVariant =
        fallbackVariant && prefs.variant === "auto"
          ? fallbackVariant
          : fallbackVariant ?? prefs.variant;
      applyThemePreferences({
        variant: nextVariant,
        scheme: overrideScheme ?? prefs.scheme,
      });
    },
    [],
  );

  useEffect(() => {
    document.documentElement.classList.add("qp-popover-host");
    document.body.classList.add("qp-popover-host");
    syncMainTheme();
    const onStorage = () => syncMainTheme();
    window.addEventListener("storage", onStorage);
    return () => {
      document.documentElement.classList.remove("qp-popover-host");
      document.body.classList.remove("qp-popover-host");
      window.removeEventListener("storage", onStorage);
    };
  }, [syncMainTheme]);

  useEffect(() => {
    let active = true;
    void getPopoverPayloadDesktop()
      .then((initial) => {
        if (active && initial) {
          hasMouseEnteredRef.current = false;
          clearLeaveTimer();
          setPayload(initial);
          setRevision((r) => r + 1);
        }
      })
      .catch(() => {});

    const unlisten = subscribePopoverUpdateDesktop((next) => {
      if (active) {
        hasMouseEnteredRef.current = false;
        clearLeaveTimer();
        setPayload(next);
        setRevision((r) => r + 1);
      }
    });

    return () => {
      active = false;
      clearLeaveTimer();
      unlisten();
    };
  }, [clearLeaveTimer]);

  // 同步主题并通知 Rust show()（隐藏 WebView2 会暂停 rAF，必须用 setTimeout）
  useEffect(() => {
    if (!payload) return;
    syncMainTheme(
      payload.themeVariant,
      payload.kind === "appearance" ? payload.colorScheme : undefined,
    );
    const timer = setTimeout(() => {
      notifyPopoverReadyDesktop();
    }, 16);
    return () => clearTimeout(timer);
  }, [payload, revision, syncMainTheme]);

  // 内容高度变化时（含说明框垂直缩放、分类下拉展开/收起、切换外观面板）实时同步外层子窗高度
  useEffect(() => {
    const el = contentWrapRef.current;
    if (!el || !payload) return;
    const syncHeight = () => {
      const rootRect = el.getBoundingClientRect();
      let maxBottom = rootRect.bottom;
      const overlays = el.querySelectorAll<HTMLElement>(
        '[data-testid="category-suggestions-popover"], [role="listbox"]',
      );
      overlays.forEach((ov) => {
        const r = ov.getBoundingClientRect();
        if (r.height > 0) {
          maxBottom = Math.max(maxBottom, r.bottom + 8);
        }
      });
      // +2 预留外层容器上下 1px 边框
      const nextH = Math.ceil(maxBottom - rootRect.top) + 2;
      if (nextH > 0 && nextH !== lastReportedHeightRef.current) {
        lastReportedHeightRef.current = nextH;
        resizePopoverWindowDesktop(nextH);
      }
    };
    syncHeight();
    const ro = new ResizeObserver(() => {
      syncHeight();
    });
    ro.observe(el);
    const mo = new MutationObserver(() => {
      syncHeight();
    });
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [payload, revision]);

  // Esc 关闭外观面板
  useEffect(() => {
    if (payload?.kind !== "appearance") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closePopoverWindowDesktop();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [payload?.kind]);

  const bindingPayload: BindingPopoverWindowPayload | null =
    payload && payload.kind !== "appearance" ? payload : null;

  const parsedKeymap = useMemo<Keymap | null>(() => {
    if (!bindingPayload?.keymapJson) return null;
    try {
      return JSON.parse(bindingPayload.keymapJson) as Keymap;
    } catch {
      return null;
    }
  }, [bindingPayload?.keymapJson]);

  const keyDef = useMemo<KeyDef | null>(() => {
    if (!bindingPayload) return null;
    return {
      code: bindingPayload.code,
      label: bindingPayload.label,
      x: 0,
      y: 0,
      w: 1,
      h: 1,
    };
  }, [bindingPayload]);

  const initialBinding = useMemo(() => {
    if (!parsedKeymap || !bindingPayload) return undefined;
    return findBinding(parsedKeymap, bindingPayload.layer, bindingPayload.code);
  }, [parsedKeymap, bindingPayload]);

  const handleClose = useCallback(() => {
    clearLeaveTimer();
    hasMouseEnteredRef.current = false;
    closePopoverWindowDesktop();
  }, [clearLeaveTimer]);

  const handleRootMouseEnter = useCallback(() => {
    hasMouseEnteredRef.current = true;
    clearLeaveTimer();
  }, [clearLeaveTimer]);

  const handleRootMouseLeave = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!hasMouseEnteredRef.current || e.buttons !== 0) return;
      clearLeaveTimer();
      leaveTimerRef.current = setTimeout(() => {
        leaveTimerRef.current = null;
        if (hasMouseEnteredRef.current) {
          handleClose();
        }
      }, LEAVE_CLOSE_DELAY_MS);
    },
    [clearLeaveTimer, handleClose],
  );

  const handleSave = useCallback(
    async (savePayload: PopoverSavePayload): Promise<PopoverSaveResult> => {
      if (!bindingPayload)
        return { ok: false, kind: "error", message: "缺少键位上下文" };
      await emitPopoverSaveDesktop(
        bindingPayload.layer,
        bindingPayload.code,
        savePayload,
      );
      return { ok: true };
    },
    [bindingPayload],
  );

  const handleDelete = useCallback(async (): Promise<PopoverSaveResult> => {
    if (!bindingPayload)
      return { ok: false, kind: "error", message: "缺少键位上下文" };
    await emitPopoverDeleteDesktop(bindingPayload.layer, bindingPayload.code);
    return { ok: true };
  }, [bindingPayload]);

  const handleChangeCategoryColor = useCallback(
    (category: string, hexColor: string | null) => {
      emitPopoverCategoryColorDesktop(category, hexColor);
    },
    [],
  );

  const handleChangeCategoryLabel = useCallback(
    (category: string, targetLocale: ResolvedLocale, label: string) => {
      emitPopoverCategoryLabelDesktop(category, targetLocale, label);
    },
    [],
  );

  if (!payload) {
    return null;
  }

  return (
    <div
      className="mkn-root min-h-screen w-full overflow-hidden box-border"
      data-theme={payload.themeVariant}
      style={{
        backgroundColor: "var(--qp-bg-app)",
        border: "1px solid var(--qp-border-strong)",
        borderRadius: 8,
      }}
      onMouseEnter={handleRootMouseEnter}
      onMouseLeave={handleRootMouseLeave}
    >
      <div ref={contentWrapRef}>
        {payload.kind === "appearance" ? (
          <AppearancePopoverContent
            key={`appearance:${revision}`}
            initial={payload}
            onThemeApplied={(v, s) => syncMainTheme(v, s)}
          />
        ) : bindingPayload && parsedKeymap && keyDef ? (
          <KeyBindingPopover
            key={`${revision}:${bindingPayload.layer.join("+")}:${bindingPayload.code}`}
            standalone
            compact
            anchorEl={null}
            layer={bindingPayload.layer}
            keyDef={keyDef}
            initialBinding={initialBinding}
            defaultLocale={parsedKeymap.defaultLocale}
            categoryLabels={parsedKeymap.categoryLabels}
            existingCategories={bindingPayload.existingCategories}
            locale={bindingPayload.locale}
            categoryColors={parsedKeymap.categoryColors}
            categorySlots={bindingPayload.categorySlots}
            onChangeCategoryColor={handleChangeCategoryColor}
            onChangeCategoryLabel={handleChangeCategoryLabel}
            onSave={handleSave}
            onDelete={handleDelete}
            onClose={handleClose}
            onDiscardAndRefresh={handleClose}
          />
        ) : null}
      </div>
    </div>
  );
}
