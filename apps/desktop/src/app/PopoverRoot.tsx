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

const MAX_PICKER_RENDER_ITEMS = 80;

function matchesCandidateQuery(
  item: CandidatePopoverItem,
  tokens: readonly string[],
): boolean {
  if (tokens.length === 0) return true;
  const hay = [
    item.name,
    item.nameEn ?? "",
    item.storeEntryId ?? "",
    item.fileName ?? "",
    ...(item.aliases ?? []),
  ]
    .join(" ")
    .toLowerCase();
  return tokens.every((tk) => hay.includes(tk));
}

function CandidatesPopoverContent({
  initial,
  onSelect,
}: {
  readonly initial: CandidatesPopoverWindowPayload;
  readonly onSelect: (candidate: CandidatePopoverItem) => void;
}) {
  const isEn = initial.locale === "en";
  const hasCandidates = initial.candidates.length > 0;
  const [mode, setMode] = useState<"candidates" | "all">(
    initial.initialMode === "all" || !hasCandidates ? "all" : "candidates",
  );
  const [sourceFilter, setSourceFilter] = useState<"all" | "local" | "store">(
    "all",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const allOptions = useMemo(() => {
    const raw =
      initial.allOptions && initial.allOptions.length > 0
        ? initial.allOptions
        : initial.candidates;
    return raw;
  }, [initial.allOptions, initial.candidates]);

  const counts = useMemo(() => {
    let local = 0;
    let store = 0;
    for (const item of allOptions) {
      if (item.source === "local") local += 1;
      else store += 1;
    }
    return { all: allOptions.length, local, store };
  }, [allOptions]);

  const filteredAll = useMemo(() => {
    const tokens = searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    const list: CandidatePopoverItem[] = [];
    for (const item of allOptions) {
      if (sourceFilter !== "all" && item.source !== sourceFilter) continue;
      if (!matchesCandidateQuery(item, tokens)) continue;
      list.push(item);
    }
    if (tokens.length > 0) {
      const q = tokens[0]!;
      list.sort((a, b) => {
        // 当前匹配置顶，其次本地优先，再按名称前缀命中
        if (initial.currentMatchedId) {
          const aCur = a.id === initial.currentMatchedId ? 0 : 1;
          const bCur = b.id === initial.currentMatchedId ? 0 : 1;
          if (aCur !== bCur) return aCur - bCur;
        }
        if (a.source !== b.source) return a.source === "local" ? -1 : 1;
        const aExact = a.name.toLowerCase().startsWith(q) ? 0 : 1;
        const bExact = b.name.toLowerCase().startsWith(q) ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
        return a.name.localeCompare(b.name);
      });
    } else if (initial.currentMatchedId) {
      const idx = list.findIndex((item) => item.id === initial.currentMatchedId);
      if (idx > 0) {
        const [cur] = list.splice(idx, 1);
        if (cur) list.unshift(cur);
      }
    }
    return list;
  }, [allOptions, initial.currentMatchedId, searchQuery, sourceFilter]);

  useEffect(() => {
    if (mode !== "all") return;
    const id = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => clearTimeout(id);
  }, [mode]);

  const visibleItems =
    mode === "candidates"
      ? initial.candidates
      : filteredAll.slice(0, MAX_PICKER_RENDER_ITEMS);
  const truncatedCount =
    mode === "all" && filteredAll.length > MAX_PICKER_RENDER_ITEMS
      ? filteredAll.length - MAX_PICKER_RENDER_ITEMS
      : 0;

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
        <div className="flex min-w-0 items-center gap-1.5">
          {mode === "all" && hasCandidates ? (
            <button
              type="button"
              onClick={() => {
                setMode("candidates");
                setSearchQuery("");
                setSourceFilter("all");
              }}
              className="qp-ref-appear-btn qp-ref-appear-btn-secondary shrink-0 px-1.5 py-0.5 text-[10px]"
            >
              {isEn ? "← Back" : "← 返回"}
            </button>
          ) : null}
          <span
            className="min-w-0 truncate text-[11px] font-semibold"
            data-tauri-drag-region=""
            title={initial.exeName}
          >
            {mode === "candidates"
              ? isEn
                ? `Match for ${initial.exeName}`
                : `为 ${initial.exeName} 选择匹配`
              : isEn
                ? `Assign ${initial.exeName}`
                : `为 ${initial.exeName} 指定键位表`}
          </span>
        </div>
        <span
          className="shrink-0 text-[10px]"
          style={{ color: "var(--qp-text-tertiary)" }}
        >
          {mode === "candidates"
            ? isEn
              ? `${initial.candidates.length} options`
              : `${initial.candidates.length} 项`
            : `${filteredAll.length}`}
        </span>
      </div>

      {initial.currentMatchedName ? (
        <div
          data-testid="reference-candidates-current"
          className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[10.5px]"
          style={{
            borderBottom: "1px solid var(--qp-border-subtle)",
            backgroundColor:
              "color-mix(in srgb, var(--qp-accent-muted) 42%, var(--qp-bg-panel))",
          }}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: "var(--qp-status-ready)" }}
              aria-hidden="true"
            />
            <span
              className="shrink-0"
              style={{ color: "var(--qp-text-secondary)" }}
            >
              {isEn ? "Current:" : "当前匹配："}
            </span>
            <span
              className="min-w-0 truncate font-semibold"
              title={initial.currentMatchedName}
            >
              {initial.currentMatchedName}
            </span>
          </div>
          {initial.currentMatchedSource ? (
            <span
              className="shrink-0 rounded px-1 py-0.5 text-[9.5px] font-medium"
              style={{
                backgroundColor:
                  initial.currentMatchedSource === "local"
                    ? "var(--qp-accent-muted)"
                    : "var(--qp-bg-control)",
                color:
                  initial.currentMatchedSource === "local"
                    ? "var(--qp-accent-default)"
                    : "var(--qp-text-secondary)",
              }}
            >
              {initial.currentMatchedSource === "local"
                ? isEn
                  ? "Local"
                  : "本地"
                : isEn
                  ? "Store"
                  : "商店"}
            </span>
          ) : null}
        </div>
      ) : null}

      {mode === "all" ? (
        <div
          className="flex flex-col gap-1.5 px-2 pt-2 pb-1.5"
          style={{ borderBottom: "1px solid var(--qp-border-subtle)" }}
        >
          <div className="relative flex items-center">
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn
                  ? "Search app name or alias..."
                  : "搜索软件名 / 英文名 / 别名..."
              }
              aria-label={isEn ? "Search keymaps" : "搜索键位表"}
              className="w-full rounded px-2 py-1 pr-6 text-[11px] outline-none"
              style={{
                backgroundColor: "var(--qp-bg-control)",
                border: "1px solid var(--qp-border-strong)",
                color: "var(--qp-text-primary)",
              }}
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label={isEn ? "Clear search" : "清空搜索"}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setSearchQuery("");
                  searchInputRef.current?.focus();
                }}
                className="absolute right-1.5 rounded px-1 text-[11px]"
                style={{ color: "var(--qp-text-tertiary)" }}
              >
                ×
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-1">
            {(
              [
                ["all", isEn ? `All (${counts.all})` : `全部 (${counts.all})`],
                [
                  "local",
                  isEn ? `Local (${counts.local})` : `本地 (${counts.local})`,
                ],
                [
                  "store",
                  isEn ? `Store (${counts.store})` : `商店 (${counts.store})`,
                ],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={sourceFilter === key}
                onClick={() => setSourceFilter(key)}
                className={`qp-ref-appear-btn flex-1 justify-center text-[10px] ${
                  sourceFilter === key
                    ? "qp-ref-appear-btn-active"
                    : "qp-ref-appear-btn-secondary"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div
        className="flex flex-col gap-0.5 overflow-y-auto p-1.5"
        style={{ maxHeight: mode === "all" ? 196 : 190 }}
      >
        {visibleItems.length > 0 ? (
          visibleItems.map((item) => {
            const isCurrent = Boolean(
              initial.currentMatchedId && item.id === initial.currentMatchedId,
            );
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isCurrent ? "true" : undefined}
                onClick={() => onSelect(item)}
                className={`qp-ref-candidate-item ${
                  isCurrent ? "qp-ref-candidate-item-active" : ""
                } flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-[11.5px]`}
              >
                <span className="min-w-0 flex-1 truncate font-medium">
                  {item.name}
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-[10px]">
                  {isCurrent ? (
                    <span
                      className="rounded px-1 py-0.5 text-[9.5px] font-semibold"
                      style={{
                        backgroundColor: "var(--qp-accent-default)",
                        color: "var(--qp-text-on-accent)",
                      }}
                    >
                      {isEn ? "Current" : "当前"}
                    </span>
                  ) : null}
                  {typeof item.shortcutCount === "number" &&
                  item.shortcutCount > 0 ? (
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
            );
          })
        ) : (
          <div
            className="px-2 py-4 text-center text-[11px]"
            style={{ color: "var(--qp-text-tertiary)" }}
          >
            {isEn ? "No matching keymaps" : "未找到匹配的键位表"}
          </div>
        )}
        {truncatedCount > 0 ? (
          <div
            className="px-2 py-1 text-center text-[10px]"
            style={{ color: "var(--qp-text-tertiary)" }}
          >
            {isEn
              ? `+${truncatedCount} more — type to filter`
              : `还有 ${truncatedCount} 项，请输入关键词缩小范围`}
          </div>
        ) : null}
      </div>

      {mode === "candidates" && allOptions.length > 0 ? (
        <div
          className="px-1.5 pb-1.5"
          style={{ borderTop: "1px solid var(--qp-border-subtle)", paddingTop: 6 }}
        >
          <button
            type="button"
            data-testid="reference-candidates-choose-other"
            onClick={() => setMode("all")}
            className="qp-ref-candidate-other-btn flex w-full items-center justify-center rounded px-2 py-1.5 text-[11px] font-medium"
          >
            {isEn
              ? `Choose other (Local / Store · ${counts.all})...`
              : `选择其他（本地 / 商店 · 共 ${counts.all} 项）...`}
          </button>
        </div>
      ) : null}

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
      if (payload.kind === "appearance") return;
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
      // +2 预留外层容器上下 1px 边框；外观弹层与全量选择列表不超过 362px
      const rawH = Math.ceil(maxBottom - rootRect.top) + 2;
      const nextH =
        payload.kind === "appearance" || payload.kind === "candidates"
          ? Math.min(362, rawH)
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
