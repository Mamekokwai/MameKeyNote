import { useEffect, useMemo, useRef, useState } from "react";
import { Download, History, Keyboard, Layers, Lock, Settings2, Store, Target, Trash2 } from "lucide-react";
import {
  canUndoActivityEvent,
  clearKeypressStatsInStats,
  formatLocalDateKey,
  serializeActivityStatsJson,
  setKeypressTrackingEnabledInStats,
  type ActivityStatsFile,
  type KeyboardLayout,
  type Keymap,
  type KeymapSnapshotMeta,
  type StoreIndex,
} from "@mamekeynote/core";
import { pickText, useLocale } from "../i18n/index.js";
import { QuietButton, QuietSelect } from "../shared/index.js";
import {
  clearActivityHistory,
  exportActivityHistoryJson,
  loadActivityHistory,
  subscribeActivityHistory,
  type ActivityEvent,
  type ActivityEventKind,
} from "../utils/activityHistory.js";
import {
  clearActivityStatsData,
  getActivityStatsSnapshot,
  loadCachedStoreIndex,
  subscribeActivityStats,
  switchShardsBackToSingleFile,
  updateActivityStats,
} from "../utils/activityStatsStore.js";
import { HistoryKeypressTab } from "./HistoryKeypressTab.js";
import { HistoryLearningTab } from "./HistoryLearningTab.js";
import { HistoryVersionsTab } from "./HistoryVersionsTab.js";

export type HistoryViewTab = "activity" | "learning" | "versions" | "keys";
type ActFilter = "all" | ActivityEventKind | "layout_snap";

export interface HistoryViewProps {
  readonly existingApps: readonly string[];
  readonly corruptedApps?: readonly string[];
  readonly canUseSnapshots?: boolean;
  readonly suggestedSummary?: {
    readonly appFile: string;
    readonly appName: string;
    readonly totalCount: number;
    readonly recentMissCount: number;
    readonly dueCount: number;
    readonly newCount: number;
    readonly isFirstTimeApp: boolean;
  } | null;
  readonly onOpenApp?: (appFile: string) => void;
  readonly onStartPractice?: () => void;
  readonly onOpenStore?: (storeId?: string) => void;
  readonly onStartSuggested?: (appFile: string) => void;
  readonly onPracticeMissedKey?: (appFile: string, layerKey: string, code: string) => void;
  readonly onRetryPractice?: (appFile: string) => void;
  readonly onUndoEvent?: (event: ActivityEvent) => Promise<boolean> | boolean;
  readonly listSnapshots?: (appFile: string) => Promise<KeymapSnapshotMeta[]>;
  readonly loadSnapshot?: (appFile: string, snapshotId: string) => Promise<Keymap>;
  readonly loadCurrentApp?: (appFile: string) => Promise<Keymap>;
  readonly getLayoutForKeymap?: (keymap: Keymap) => KeyboardLayout;
  readonly onRestoreSnapshotToApp?: (appFile: string, snapshotId: string) => Promise<void> | void;
  readonly keypressTrackingScope?: "global" | "window";
  readonly onToggleKeypressTracking?: (enabled: boolean) => void;
  readonly onClearKeypressStats?: () => Promise<void> | void;
  readonly initialTab?: HistoryViewTab;
}

function formatDateHeading(dateKey: string, todayKey: string, locale: "zh" | "en"): string {
  if (dateKey === todayKey) return locale === "en" ? `Today · ${dateKey}` : `今天 · ${dateKey}`;
  const yMs = Date.parse(`${todayKey}T00:00:00Z`) - 86_400_000;
  const yesterdayKey = new Date(yMs).toISOString().slice(0, 10);
  if (dateKey === yesterdayKey) return locale === "en" ? `Yesterday · ${dateKey}` : `昨天 · ${dateKey}`;
  return dateKey;
}
function formatTimeOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function kindIcon(kind: ActivityEventKind) {
  switch (kind) {
    case "keymap_edit": return { Icon: Keyboard, cls: "qp-history-ev-icon-edit" };
    case "practice": return { Icon: Target, cls: "qp-history-ev-icon-practice" };
    case "store_import": return { Icon: Store, cls: "qp-history-ev-icon-store" };
    case "layout_change": return { Icon: Layers, cls: "qp-history-ev-icon-snap" };
    case "system": default: return { Icon: Settings2, cls: "qp-history-ev-icon-snap" };
  }
}

export function HistoryView({
  existingApps, corruptedApps, canUseSnapshots = false, suggestedSummary = null,
  onOpenApp, onStartPractice, onOpenStore, onStartSuggested, onPracticeMissedKey,
  onRetryPractice, onUndoEvent, listSnapshots, loadSnapshot, loadCurrentApp,
  getLayoutForKeymap, onRestoreSnapshotToApp, keypressTrackingScope = "window",
  onToggleKeypressTracking, onClearKeypressStats, initialTab = "activity",
}: HistoryViewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [tab, setTab] = useState<HistoryViewTab>(initialTab);
  const [events, setEvents] = useState<ActivityEvent[]>(() => loadActivityHistory());
  const [statsSnap, setStatsSnap] = useState(() => getActivityStatsSnapshot());
  const [cachedIndex, setCachedIndex] = useState<StoreIndex | null>(() => loadCachedStoreIndex());
  const [filter, setFilter] = useState<ActFilter>("all");
  const todayKey = useMemo(() => formatLocalDateKey(Date.now()), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [dateScoped, setDateScoped] = useState(false);
  const [expandedEvId, setExpandedEvId] = useState<string | null>(null);
  const [actionsRowId, setActionsRowId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedExport, setCopiedExport] = useState(false);
  const lpTimerRef = useRef<number | null>(null);
  const lpFiredRef = useRef(false);
  const lpStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setEvents(loadActivityHistory());
    setStatsSnap(getActivityStatsSnapshot());
    setCachedIndex(loadCachedStoreIndex());
    const u1 = subscribeActivityHistory(() => setEvents(loadActivityHistory()));
    const u2 = subscribeActivityStats(() => setStatsSnap(getActivityStatsSnapshot()));
    return () => { u1(); u2(); };
  }, []);

  const clearLp = () => { if (lpTimerRef.current !== null) { window.clearTimeout(lpTimerRef.current); lpTimerRef.current = null; } };
  useEffect(() => clearLp, []);

  const stats: ActivityStatsFile = statsSnap.stats;
  const hasAnyData =
    events.length > 0 ||
    Object.keys(stats.dailyStats).length > 0 ||
    Object.keys(stats.shortcutStats).length > 0 ||
    Object.keys(stats.storeImports).length > 0 ||
    Object.keys(stats.dailyKeypresses ?? {}).length > 0;

  const existingAppSet = useMemo(() => new Set(existingApps), [existingApps]);
  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (dateScoped && formatLocalDateKey(ev.timestamp) !== selectedDate) return false;
      if (filter === "layout_snap") return ev.kind === "layout_change" || ev.kind === "system";
      if (filter !== "all" && ev.kind !== filter) return false;
      return true;
    });
  }, [dateScoped, events, filter, selectedDate]);

  const groupedByDay = useMemo(() => {
    const groups: { dateKey: string; items: ActivityEvent[] }[] = [];
    const map = new Map<string, ActivityEvent[]>();
    for (const ev of filteredEvents) {
      const dk = formatLocalDateKey(ev.timestamp);
      let list = map.get(dk);
      if (!list) { list = []; map.set(dk, list); groups.push({ dateKey: dk, items: list }); }
      list.push(ev);
    }
    return groups;
  }, [filteredEvents]);

  const daySummaryText = useMemo(() => {
    const entry = stats.dailyStats[selectedDate];
    const edits = entry ? (entry.editsAdded + entry.editsRemoved + entry.editsUpdated) : events.filter((e) => formatLocalDateKey(e.timestamp) === selectedDate && e.kind === "keymap_edit").length;
    const practices = entry ? entry.practiceSessions : events.filter((e) => formatLocalDateKey(e.timestamp) === selectedDate && e.kind === "practice").length;
    const snaps = entry ? entry.snapshotsCreated : events.filter((e) => formatLocalDateKey(e.timestamp) === selectedDate && e.kind === "system").length;
    const label = selectedDate === todayKey ? t("今天", "Today") : selectedDate;
    return t(`${label} · ${edits} 次编辑 · ${practices} 次练习 · ${snaps} 次快照`, `${label} · ${edits} edits · ${practices} practice · ${snaps} snapshots`);
  }, [events, selectedDate, stats.dailyStats, todayKey]);

  const stepSelectedDate = (deltaDays: number) => {
    const ms = Date.parse(`${selectedDate}T00:00:00Z`) + deltaDays * 86_400_000;
    const next = new Date(ms).toISOString().slice(0, 10);
    setSelectedDate(next > todayKey ? todayKey : next);
    setDateScoped(true);
  };
  const handleExport = async () => {
    const payload = JSON.stringify({ stats: JSON.parse(serializeActivityStatsJson(stats)), activityLog: JSON.parse(exportActivityHistoryJson(events)) }, null, 2);
    try { await navigator.clipboard.writeText(payload); setCopiedExport(true); window.setTimeout(() => setCopiedExport(false), 2000); } catch { /* ignore */ }
  };
  const handleClearAll = async () => { clearActivityHistory(); await clearActivityStatsData(); setConfirmClear(false); };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4" data-testid="history-view">
      <div className="qp-history-shell">
        <header className="qp-panel flex flex-wrap items-center justify-between gap-2.5 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <History size={16} aria-hidden="true" className="shrink-0" />
            <h1 className="qp-page-title m-0 truncate">{t("活动历史", "Activity History")}</h1>
          </div>
          <nav className="qp-layer-seg" role="tablist" aria-label={t("活动历史页签", "Activity history tabs")}>
            {([["activity", t("动态", "Activity")], ["learning", t("学习", "Learning")], ["keys", t("按键", "Keys")], ["versions", t("版本", "Versions")]] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                data-testid={`history-tab-${id}`}
                className={`qp-layer-seg-btn ${tab === id ? "qp-layer-seg-btn-active" : ""}`}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-1.5">
            <QuietButton size="sm" variant="secondary" disabled={!hasAnyData} icon={<Download size={13} aria-hidden="true" />} onClick={() => void handleExport()}>
              {copiedExport ? t("已复制 JSON", "JSON Copied") : t("导出 JSON 文件", "Export JSON file")}
            </QuietButton>
            {confirmClear ? (
              <div className="flex items-center gap-1">
                <QuietButton size="sm" variant="danger" onClick={() => void handleClearAll()}>{t("确认清除", "Confirm Clear")}</QuietButton>
                <QuietButton size="sm" variant="ghost" onClick={() => setConfirmClear(false)}>{t("取消", "Cancel")}</QuietButton>
              </div>
            ) : (
              <QuietButton size="sm" variant="ghost" disabled={!hasAnyData} icon={<Trash2 size={13} aria-hidden="true" />} onClick={() => setConfirmClear(true)}>
                {t("清除", "Clear")}
              </QuietButton>
            )}
          </div>
        </header>

        {statsSnap.mode === "sharded" && statsSnap.migratedToSharded ? (
          <div role="status" className="qp-alert qp-alert-warning flex flex-wrap items-center justify-between gap-2 text-xs" data-testid="history-shard-banner">
            <span>
              {t("检测到数据目录位于同步目录或存在冲突副本，已自动切换为按设备分片保存以避免覆盖（旧文件已备份 .bak）。",
                "Sync folder or conflict copy detected. Switched to per-device shard storage to prevent overwrites (legacy backed up as .bak).")}
            </span>
            <QuietButton size="sm" variant="ghost" onClick={() => void switchShardsBackToSingleFile()}>{t("切回单文件", "Switch to single file")}</QuietButton>
          </div>
        ) : null}

        {statsSnap.corruptedFiles.length > 0 ? (
          <div role="alert" className="qp-alert qp-alert-warning text-xs">
            {t(`发现损坏的统计文件并已备份为 .corrupt：${statsSnap.corruptedFiles.join("、")}`, `Corrupted stats file(s) backed up as .corrupt: ${statsSnap.corruptedFiles.join(", ")}`)}
          </div>
        ) : null}

        {!hasAnyData && tab === "activity" ? (
          <section className="qp-panel qp-history-empty" data-testid="history-empty-state">
            <div className="qp-history-empty-icon" aria-hidden="true"><History size={22} /></div>
            <h2 className="qp-section-title m-0">{t("这里还很安静", "It's quiet here")}</h2>
            <p className="qp-caption m-0 max-w-[500px]">
              {t("完成一次练习、导入快捷键包或调整快捷键后，你的动态、掌握趋势和历史版本会自动汇总在这里。",
                "After you finish a practice session, import a keymap pack, or edit shortcuts, your timeline, mastery trend, and version history appear here.")}
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              {onStartPractice ? <QuietButton size="sm" variant="primary" onClick={onStartPractice}>{t("开始一次练习", "Start a Practice")}</QuietButton> : null}
              {onOpenStore ? <QuietButton size="sm" variant="secondary" onClick={() => onOpenStore()}>{t("从商店导入软件", "Import from Store")}</QuietButton> : null}
            </div>
            <p className="qp-caption m-0 mt-1 inline-flex items-center gap-1.5 opacity-80">
              <Lock size={12} aria-hidden="true" />
              <span>{t("所有记录仅保存在本机数据目录，不联网、不记录键入内容与软件使用时长。", "Stored locally only. No network sync, no keystroke text logging, no app usage time tracking.")}</span>
            </p>
          </section>
        ) : tab === "learning" ? (
          <HistoryLearningTab stats={stats} cachedStoreIndex={cachedIndex} suggestedSummary={suggestedSummary} onStartSuggested={onStartSuggested} onPracticeMissedKey={onPracticeMissedKey} />
        ) : tab === "keys" ? (
          <HistoryKeypressTab
            stats={stats}
            trackingEnabled={Boolean(stats.keypressTrackingEnabled)}
            trackingScope={keypressTrackingScope}
            onToggleTracking={(enabled) => {
              if (onToggleKeypressTracking) {
                onToggleKeypressTracking(enabled);
              } else {
                updateActivityStats((prev) => setKeypressTrackingEnabledInStats(prev, enabled));
              }
            }}
            onClearKeypresses={() => {
              if (onClearKeypressStats) {
                void onClearKeypressStats();
              } else {
                updateActivityStats((prev) => clearKeypressStatsInStats(prev));
              }
            }}
          />
        ) : tab === "versions" ? (
          <HistoryVersionsTab existingApps={existingApps} stats={stats} cachedStoreIndex={cachedIndex} canUseSnapshots={canUseSnapshots} listSnapshots={listSnapshots} loadSnapshot={loadSnapshot} loadCurrentApp={loadCurrentApp} getLayoutForKeymap={getLayoutForKeymap} onRestoreSnapshotToApp={onRestoreSnapshotToApp} onOpenStoreForUpdate={onOpenStore} />
        ) : (
          <section className="flex flex-col gap-3" data-testid="history-activity-tab">
            <div className="qp-panel qp-history-toolbar">
              <div className="flex items-center gap-1">
                <button type="button" className="qp-btn qp-btn-ghost qp-btn-sm px-2" aria-label={t("上一天", "Previous day")} onClick={() => stepSelectedDate(-1)}>‹</button>
                <span className="qp-caption qp-mono font-semibold">{selectedDate}</span>
                <button type="button" className="qp-btn qp-btn-ghost qp-btn-sm px-2" aria-label={t("下一天", "Next day")} disabled={selectedDate >= todayKey} onClick={() => stepSelectedDate(1)}>›</button>
                <QuietButton size="sm" variant="secondary" onClick={() => { setSelectedDate(todayKey); setDateScoped(false); }}>{dateScoped ? t("全部日期", "All days") : t("今天", "Today")}</QuietButton>
              </div>
              <span className="qp-history-summary" data-testid="history-day-summary">{daySummaryText}</span>
              <div className="flex shrink-0 items-center gap-2">
                <span className="qp-caption shrink-0 whitespace-nowrap">{t("筛选", "Filter")}</span>
                <QuietSelect<ActFilter>
                  ariaLabel={t("事件类型筛选", "Filter event type")}
                  value={filter}
                  onChange={setFilter}
                  className="qp-history-filter-select"
                  options={[
                    { value: "all", label: t("全部动态", "All activity") },
                    { value: "keymap_edit", label: t("键位变更", "Keymap edits") },
                    { value: "practice", label: t("练习记录", "Practice sessions") },
                    { value: "store_import", label: t("商店导入", "Store imports") },
                    { value: "layout_snap", label: t("快照与配列", "Snapshots & layouts") },
                  ]}
                />
              </div>
            </div>
            {groupedByDay.length === 0 ? (
              <div className="qp-panel p-8 text-center"><p className="qp-caption m-0">{t("当前筛选下暂无记录", "No matching events")}</p></div>
            ) : groupedByDay.map((group) => (
              <section key={group.dateKey} className="flex flex-col gap-1.5">
                <h2 className="qp-history-group-title">{formatDateHeading(group.dateKey, todayKey, locale)}</h2>
                <div className="qp-panel overflow-hidden">
                  {group.items.map((ev) => {
                    const { Icon, cls } = kindIcon(ev.kind);
                    const title = locale === "en" && ev.titleEn ? ev.titleEn : ev.title;
                    const detail = locale === "en" && ev.detailEn ? ev.detailEn : ev.detail;
                    const canJump = Boolean(onOpenApp && ev.appFile && existingAppSet.has(ev.appFile));
                    const isEx = expandedEvId === ev.id;
                    const isOpenAct = actionsRowId === ev.id;
                    const undoCheck = onUndoEvent ? canUndoActivityEvent(ev, events, { existingApps, corruptedApps }) : { allowed: false as const };
                    const hasDetail = Boolean(detail || (ev.practice?.missedShortcuts?.length ?? 0) > 0 || (ev.kind === "keymap_edit" && !undoCheck.allowed));
                    return (
                      <div
                        key={ev.id}
                        tabIndex={0}
                        data-testid={`history-ev-${ev.id}`}
                        className={`qp-history-ev-row ${isOpenAct ? "actions-open" : ""}`}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest("button")) return;
                          if (lpFiredRef.current) { lpFiredRef.current = false; return; }
                          setActionsRowId((cur) => (cur === ev.id ? null : ev.id));
                        }}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setActionsRowId((cur) => (cur === ev.id ? null : ev.id)); }
                        }}
                        onPointerDown={(e) => {
                          if ((e.pointerType !== "touch" && e.pointerType !== "pen") || (e.target as HTMLElement).closest("button")) return;
                          lpFiredRef.current = false; lpStartRef.current = { x: e.clientX, y: e.clientY }; clearLp();
                          lpTimerRef.current = window.setTimeout(() => { lpFiredRef.current = true; setActionsRowId((cur) => (cur === ev.id ? null : ev.id)); }, 450);
                        }}
                        onPointerMove={(e) => { if (lpTimerRef.current && lpStartRef.current && Math.hypot(e.clientX - lpStartRef.current.x, e.clientY - lpStartRef.current.y) > 8) clearLp(); }}
                        onPointerUp={clearLp}
                        onPointerCancel={clearLp}
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <span className={`qp-history-ev-icon ${cls}`} aria-hidden="true"><Icon size={13} /></span>
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <div className="qp-body leading-snug">
                              {ev.appName ? (
                                <>
                                  {canJump && ev.appFile ? (
                                    <button type="button" className="qp-history-app-link" onClick={() => onOpenApp?.(ev.appFile!)}>{ev.appName}</button>
                                  ) : (<span className="font-semibold">{ev.appName}</span>)}
                                  <span className="qp-caption mx-1">·</span>
                                </>
                              ) : null}
                              <span>{title}</span>
                              {ev.practice ? <span className="qp-history-ev-acc qp-mono">{ev.practice.accuracyPct}%</span> : null}
                            </div>
                            {isEx && hasDetail ? (
                              <div className="qp-subpanel-inset qp-caption mt-1 flex flex-col gap-1 py-2 text-xs">
                                {detail ? <span>{detail}</span> : null}
                                {ev.practice?.missedShortcuts?.length ? (
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span>{t("待巩固：", "Review:")}</span>
                                    {ev.practice.missedShortcuts.slice(0, 6).map((m) => <span key={m} className="qp-kbd">{m}</span>)}
                                  </div>
                                ) : null}
                                {ev.kind === "keymap_edit" && !undoCheck.allowed ? (
                                  <span>{t("不可单独撤销：后续已有依赖改动或超出回退窗口，如需回退请前往「版本」页恢复快照。", "Undo unavailable: later dependent edits or outside window. Use Versions tab.")}</span>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        </div>
                        <div className="qp-history-ev-right">
                          <span className="qp-history-ev-time qp-caption qp-mono">{formatTimeOnly(ev.timestamp)}</span>
                          <div className="qp-history-ev-actions">
                            {hasDetail ? (
                              <button type="button" className="qp-btn qp-btn-ghost qp-btn-sm px-2" onClick={() => setExpandedEvId((cur) => (cur === ev.id ? null : ev.id))}>
                                {isEx ? t("收起", "Hide") : t("查看", "View")}
                              </button>
                            ) : null}
                            {undoCheck.allowed && onUndoEvent ? (
                              <button type="button" className="qp-btn qp-btn-ghost qp-btn-sm px-2" onClick={() => void onUndoEvent(ev)}>{t("撤销", "Undo")}</button>
                            ) : null}
                            {ev.kind === "practice" && ev.appFile && onRetryPractice && existingAppSet.has(ev.appFile) ? (
                              <button type="button" className="qp-btn qp-btn-ghost qp-btn-sm px-2" onClick={() => onRetryPractice(ev.appFile!)}>{t("再次练习", "Retry")}</button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
