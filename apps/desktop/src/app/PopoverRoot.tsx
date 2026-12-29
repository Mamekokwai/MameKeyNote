import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  findBinding,
  type KeyboardScalePreset,
  type KeyDef,
  type Keymap,
  type ResolvedLocale,
} from "@mamekeynote/core";
import {
  applyThemePreferences,
  DEFAULT_HEADER_GLASS,
  DEFAULT_KEYCAP_GLASS,
  KeyBindingPopover,
  loadThemePreferences,
  ReferenceAppearancePanel,
  type ColorScheme,
  type PopoverSavePayload,
  type PopoverSaveResult,
  type ReferenceAppearancePatch,
  type ReferenceLayerGlass,
  type ThemeVariant,
} from "@mamekeynote/ui";
import {
  closePopoverWindowDesktop,
  emitPopoverAppearanceDesktop,
  emitPopoverCategoryColorDesktop,
  emitPopoverCategoryLabelDesktop,
  emitPopoverDeleteDesktop,
  emitPopoverSaveDesktop,
  emitPopoverSelectCandidateDesktop,
  getPopoverPayloadDesktop,
  notifyPopoverReadyDesktop,
  resizePopoverWindowDesktop,
  subscribePopoverUpdateDesktop,
  type AppearancePopoverWindowPayload,
  type BindingPopoverWindowPayload,
  type CandidatePopoverItem,
  type CandidatesPopoverWindowPayload,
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
  const [scope, setScope] = useState<"global" | "app">(
    initial.isPerAppOverride ? "app" : "global",
  );
  const [globalOpacity, setGlobalOpacity] = useState(initial.globalOpacity);
  const [headerOpacity, setHeaderOpacity] = useState(initial.headerOpacity);
  const [containerOpacity, setContainerOpacity] = useState(initial.containerOpacity);
  const [keycapOpacity, setKeycapOpacity] = useState(initial.keycapOpacity);
  const [unboundKeycapMinOpacity, setUnboundKeycapMinOpacity] = useState(
    initial.unboundKeycapMinOpacity ?? 15,
  );
  const [boundKeycapMinOpacity, setBoundKeycapMinOpacity] = useState(
    initial.boundKeycapMinOpacity ?? 60,
  );
  const [windowScale, setWindowScale] = useState(initial.windowScale);
  const [keyboardScale, setKeyboardScale] = useState<KeyboardScalePreset>(
    initial.keyboardScale ?? "medium",
  );
  const [windowEffect, setWindowEffect] = useState<"none" | "acrylic">(
    initial.windowEffect,
  );
  const [blurRadius, setBlurRadius] = useState(initial.blurRadius ?? 14);
  const [frostOpacity, setFrostOpacity] = useState(initial.frostOpacity ?? 100);
  const [frostTint, setFrostTint] = useState<"auto" | "light" | "dark">(
    initial.frostTint ?? "auto",
  );
  const [frostCorner, setFrostCorner] = useState<"round" | "small" | "square">(
    initial.frostCorner ?? "round",
  );
  const [headerGlass, setHeaderGlass] = useState<ReferenceLayerGlass>(
    initial.headerGlass ?? DEFAULT_HEADER_GLASS,
  );
  const [keycapGlass, setKeycapGlass] = useState<ReferenceLayerGlass>(
    initial.keycapGlass ?? DEFAULT_KEYCAP_GLASS,
  );
  const [liveKeyPress, setLiveKeyPress] = useState<boolean>(
    Boolean(initial.liveKeyPress),
  );
  const [variant, setVariant] = useState<ThemeVariant>(initial.themeVariant);
  const [scheme, setScheme] = useState<ColorScheme>(initial.colorScheme);

  const emitScoped = (patch: Parameters<typeof emitPopoverAppearanceDesktop>[0]) => {
    emitPopoverAppearanceDesktop({
      scope,
      appName: initial.appName,
      ...patch,
    });
  };

  const handleChange = (patch: ReferenceAppearancePatch) => {
    if (patch.scope !== undefined) {
      setScope(patch.scope);
      emitPopoverAppearanceDesktop({
        scope: patch.scope,
        appName: initial.appName,
        globalOpacity,
        headerOpacity,
        containerOpacity,
        keycapOpacity,
        windowScale,
        showFrame: false,
      });
      return;
    }
    if (patch.themeVariant !== undefined) {
      setVariant(patch.themeVariant);
      onThemeApplied(patch.themeVariant, scheme);
      emitPopoverAppearanceDesktop({ themeVariant: patch.themeVariant });
    }
    if (patch.colorScheme !== undefined) {
      setScheme(patch.colorScheme);
      onThemeApplied(variant, patch.colorScheme);
      emitPopoverAppearanceDesktop({ colorScheme: patch.colorScheme });
    }
    if (patch.keyboardScale !== undefined) {
      setKeyboardScale(patch.keyboardScale);
      emitPopoverAppearanceDesktop({ keyboardScale: patch.keyboardScale });
    }
    if (patch.globalOpacity !== undefined) {
      setGlobalOpacity(patch.globalOpacity);
      emitScoped({ globalOpacity: patch.globalOpacity });
    }
    if (patch.headerOpacity !== undefined) {
      setHeaderOpacity(patch.headerOpacity);
      emitScoped({ headerOpacity: patch.headerOpacity });
    }
    if (patch.containerOpacity !== undefined) {
      setContainerOpacity(patch.containerOpacity);
      emitScoped({ containerOpacity: patch.containerOpacity });
    }
    if (patch.keycapOpacity !== undefined) {
      setKeycapOpacity(patch.keycapOpacity);
      emitScoped({ keycapOpacity: patch.keycapOpacity });
    }
    if (patch.unboundKeycapMinOpacity !== undefined) {
      setUnboundKeycapMinOpacity(patch.unboundKeycapMinOpacity);
      emitScoped({ unboundKeycapMinOpacity: patch.unboundKeycapMinOpacity });
    }
    if (patch.boundKeycapMinOpacity !== undefined) {
      setBoundKeycapMinOpacity(patch.boundKeycapMinOpacity);
      emitScoped({ boundKeycapMinOpacity: patch.boundKeycapMinOpacity });
    }
    if (patch.windowScale !== undefined) {
      setWindowScale(patch.windowScale);
      emitScoped({ windowScale: patch.windowScale });
    }
    if (patch.windowEffect !== undefined) {
      setWindowEffect(patch.windowEffect);
      emitScoped({ windowEffect: patch.windowEffect });
    }
    if (patch.blurRadius !== undefined) {
      setBlurRadius(patch.blurRadius);
      emitScoped({ blurRadius: patch.blurRadius });
    }
    if (patch.frostOpacity !== undefined) {
      setFrostOpacity(patch.frostOpacity);
      emitScoped({ frostOpacity: patch.frostOpacity });
    }
    if (patch.frostTint !== undefined) {
      setFrostTint(patch.frostTint);
      emitScoped({ frostTint: patch.frostTint });
    }
    if (patch.frostCorner !== undefined) {
      setFrostCorner(patch.frostCorner);
      emitScoped({ frostCorner: patch.frostCorner });
    }
    if (patch.headerGlass !== undefined) {
      setHeaderGlass(patch.headerGlass);
      emitScoped({ headerGlass: patch.headerGlass });
    }
    if (patch.keycapGlass !== undefined) {
      setKeycapGlass(patch.keycapGlass);
      emitScoped({ keycapGlass: patch.keycapGlass });
    }
    if (patch.liveKeyPress !== undefined) {
      setLiveKeyPress(patch.liveKeyPress);
      emitPopoverAppearanceDesktop({ liveKeyPress: patch.liveKeyPress });
    }
  };

  const handleReset = () => {
    setGlobalOpacity(94);
    setHeaderOpacity(100);
    setContainerOpacity(100);
    setKeycapOpacity(100);
    setUnboundKeycapMinOpacity(15);
    setBoundKeycapMinOpacity(60);
    setWindowScale(100);
    setKeyboardScale("medium");
    setWindowEffect("none");
    setBlurRadius(14);
    setFrostOpacity(100);
    setFrostTint("auto");
    setFrostCorner("round");
    setHeaderGlass(DEFAULT_HEADER_GLASS);
    setKeycapGlass(DEFAULT_KEYCAP_GLASS);
    emitScoped({
      globalOpacity: 94,
      headerOpacity: 100,
      containerOpacity: 100,
      keycapOpacity: 100,
      unboundKeycapMinOpacity: 15,
      boundKeycapMinOpacity: 60,
      windowScale: 100,
      keyboardScale: "medium",
      showFrame: false,
      windowEffect: "none",
      frostStrength: 35,
      blurRadius: 14,
      frostOpacity: 100,
      frostStyle: "acrylic",
      frostTint: "auto",
      frostCorner: "round",
      headerGlass: DEFAULT_HEADER_GLASS,
      keycapGlass: DEFAULT_KEYCAP_GLASS,
      liveKeyPress: false,
    });
  };

  return (
    <ReferenceAppearancePanel
      mode="popover"
      locale={initial.locale}
      showHeader
      showScope
      value={{
        scope,
        appName: initial.appName,
        themeVariant: variant,
        colorScheme: scheme,
        globalOpacity,
        headerOpacity,
        containerOpacity,
        keycapOpacity,
        unboundKeycapMinOpacity,
        boundKeycapMinOpacity,
        windowScale,
        keyboardScale,
        baseActionFontPx: initial.baseActionFontPx,
        baseLabelFontPx: initial.baseLabelFontPx,
        windowEffect,
        blurRadius,
        frostOpacity,
        frostTint,
        frostCorner,
        headerGlass,
        keycapGlass,
        liveKeyPress,
      }}
      onChange={handleChange}
      onReset={handleReset}
    />
  );
}

function CandidatesPopoverContent({
  initial,
  onSelect,
}: {
  readonly initial: CandidatesPopoverWindowPayload;
  readonly onSelect: (candidate: CandidatePopoverItem) => void;
}) {
  const isEn = initial.locale === "en";
  return (
    <div
      data-testid="reference-candidates-popover"
      className="flex flex-col"
      style={{ color: "var(--qp-text-primary)" }}
    >
      <div
        className="flex items-center justify-between gap-2 px-2.5 py-1.5"
        data-tauri-drag-region=""
        style={{
          borderBottom: "1px solid var(--qp-border-subtle)",
          backgroundColor: "var(--qp-bg-panel)",
        }}
      >
        <span
          className="min-w-0 truncate text-[11px] font-semibold"
          data-tauri-drag-region=""
          title={initial.exeName}
        >
          {isEn
            ? `Match for ${initial.exeName}`
            : `为 ${initial.exeName} 选择匹配`}
        </span>
        <span
          className="shrink-0 text-[10px]"
          style={{ color: "var(--qp-text-tertiary)" }}
        >
          {isEn
            ? `${initial.candidates.length} options`
            : `${initial.candidates.length} 项`}
        </span>
      </div>
      <div
        className="flex flex-col gap-0.5 overflow-y-auto p-1.5"
        style={{ maxHeight: 224 }}
      >
        {initial.candidates.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item)}
            className="qp-ref-candidate-item flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-[11.5px]"
          >
            <span className="min-w-0 flex-1 truncate font-medium">
              {item.name}
            </span>
            <span className="flex shrink-0 items-center gap-1.5 text-[10px]">
              {typeof item.shortcutCount === "number" && item.shortcutCount > 0 ? (
                <span style={{ color: "var(--qp-text-tertiary)" }}>
                  {item.shortcutCount}
                </span>
              ) : null}
              <span
                className="rounded px-1 py-0.5 text-[9.5px] font-medium"
                style={{
                  backgroundColor:
                    item.source === "local"
                      ? "var(--qp-accent-muted)"
                      : "var(--qp-bg-control)",
                  color:
                    item.source === "local"
                      ? "var(--qp-accent-default)"
                      : "var(--qp-text-secondary)",
                }}
              >
                {item.source === "local"
                  ? isEn
                    ? "Local"
                    : "本地"
                  : isEn
                    ? "Store"
                    : "商店"}
              </span>
            </span>
          </button>
        ))}
      </div>
      <div
        className="px-2.5 py-1 text-[10px]"
        style={{
          borderTop: "1px solid var(--qp-border-subtle)",
          color: "var(--qp-text-tertiary)",
        }}
      >
        {isEn
          ? "Selection will be remembered for future auto-switch."
          : "选择后将记住偏好，下次自动切换此键位表。"}
      </div>
    </div>
  );
}

export function PopoverRoot() {
  const [payload, setPayload] = useState<PopoverWindowPayload | null>(null);
  const [revision, setRevision] = useState(0);

  // 记录「鼠标曾进入过编辑窗口」，只有先进入再移出时才自动关闭
  const hasMouseEnteredRef = useRef(false);
  const isComposingRef = useRef(false);
  const lastKeyDownAtRef = useRef(0);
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
    const onCompositionStart = () => {
      isComposingRef.current = true;
      clearLeaveTimer();
    };
    const onCompositionEnd = () => {
      isComposingRef.current = false;
      lastKeyDownAtRef.current = Date.now();
    };
    const onKeyDown = () => {
      lastKeyDownAtRef.current = Date.now();
      clearLeaveTimer();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("compositionstart", onCompositionStart, true);
    window.addEventListener("compositionend", onCompositionEnd, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.documentElement.classList.remove("qp-popover-host");
      document.body.classList.remove("qp-popover-host");
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("compositionstart", onCompositionStart, true);
      window.removeEventListener("compositionend", onCompositionEnd, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [clearLeaveTimer, syncMainTheme]);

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
      payload.kind === "appearance" || payload.kind === "candidates"
        ? payload.colorScheme
        : undefined,
    );
    const focusPrimaryInput = () => {
      if (payload.kind === "appearance" || payload.kind === "candidates") return;
      const root = contentWrapRef.current;
      if (!root) return;
      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        root.contains(active) &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.tagName === "SELECT" ||
          active.isContentEditable)
      ) {
        return;
      }
      const input = root.querySelector<HTMLInputElement>("input:not([type='hidden']):not(:disabled)");
      input?.focus();
    };
    const timer = setTimeout(() => {
      notifyPopoverReadyDesktop();
      setTimeout(focusPrimaryInput, 40);
    }, 16);
    const onWinFocus = () => focusPrimaryInput();
    window.addEventListener("focus", onWinFocus);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", onWinFocus);
    };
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
      // +2 预留外层容器上下 1px 边框；外观弹层不超过 362px，多候选列表不超过 286px
      const rawH = Math.ceil(maxBottom - rootRect.top) + 2;
      const nextH =
        payload.kind === "appearance"
          ? Math.min(362, rawH)
          : payload.kind === "candidates"
            ? Math.min(286, rawH)
            : rawH;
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

  // Esc 关闭外观面板或多候选列表
  useEffect(() => {
    if (payload?.kind !== "appearance" && payload?.kind !== "candidates") return;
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
    payload && payload.kind !== "appearance" && payload.kind !== "candidates"
      ? payload
      : null;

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
      // 仅在中文输入法组合态或刚按键 350ms 内（规避 Windows 打字隐藏指针触发的假 mouseleave）忽略移出关闭；
      // 其余情况（包含皮肤面板滑块/开关、键位编辑框移出鼠标）均正常自动关闭
      if (isComposingRef.current || Date.now() - lastKeyDownAtRef.current < 350) {
        return;
      }
      clearLeaveTimer();
      leaveTimerRef.current = setTimeout(() => {
        leaveTimerRef.current = null;
        if (
          hasMouseEnteredRef.current &&
          !isComposingRef.current &&
          Date.now() - lastKeyDownAtRef.current >= 350
        ) {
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
        ) : payload.kind === "candidates" ? (
          <CandidatesPopoverContent
            key={`candidates:${revision}:${payload.exeName}`}
            initial={payload}
            onSelect={(candidate) => {
              emitPopoverSelectCandidateDesktop(payload.exeName, candidate);
              handleClose();
            }}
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
