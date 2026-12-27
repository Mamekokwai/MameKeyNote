import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Download,
  History,
  Keyboard,
  Layers,
  Search,
  Settings2,
  Store,
  Target,
  Trash2,
} from "lucide-react";
import { pickText, useLocale } from "../i18n/index.js";
import { QuietBadge, QuietButton, QuietInput } from "../shared/index.js";
import {
  clearActivityHistory,
  computeActivityStats,
  exportActivityHistoryJson,
  loadActivityHistory,
  subscribeActivityHistory,
  type ActivityEvent,
  type ActivityEventKind,
} from "../utils/activityHistory.js";

export interface HistoryViewProps {
  readonly existingApps: readonly string[];
  readonly onOpenApp?: (appFile: string) => void;
}

type KindFilter = "all" | ActivityEventKind;

function formatDateHeading(iso: string, locale: "zh" | "en"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  const today = new Date();
  const ymd = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const targetStr = ymd(date);
  const todayStr = ymd(today);
  const yesterday = new Date(today.getTime() - 86_400_000);
  const yesterdayStr = ymd(yesterday);
  if (targetStr === todayStr) return locale === "en" ? "Today" : "今天";
  if (targetStr === yesterdayStr) return locale === "en" ? "Yesterday" : "昨天";
  return targetStr;
}

function formatTimeOnly(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function HistoryView({ existingApps, onOpenApp }: HistoryViewProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  const [events, setEvents] = useState<ActivityEvent[]>(() =>
    loadActivityHistory(),
  );
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [query, setQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedExport, setCopiedExport] = useState(false);

  useEffect(() => {
    setEvents(loadActivityHistory());
    return subscribeActivityHistory(() => {
      setEvents(loadActivityHistory());
    });
  }, []);

  const stats = useMemo(() => computeActivityStats(events), [events]);

  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((ev) => {
      if (kindFilter !== "all" && ev.kind !== kindFilter) return false;
      if (!q) return true;
      const haystacks = [
        ev.title,
        ev.titleEn ?? "",
        ev.detail ?? "",
        ev.detailEn ?? "",
        ev.appName ?? "",
        ev.appFile ?? "",
        ...(ev.practice?.missedShortcuts ?? []),
      ];
      return haystacks.some((s) => s.toLowerCase().includes(q));
    });
  }, [events, kindFilter, query]);

  const groupedByDay = useMemo(() => {
    const groups: Array<{ label: string; items: ActivityEvent[] }> = [];
    const map = new Map<string, ActivityEvent[]>();
    for (const ev of filteredEvents) {
      const label = formatDateHeading(ev.timestamp, locale);
      let list = map.get(label);
      if (!list) {
        list = [];
        map.set(label, list);
        groups.push({ label, items: list });
      }
      list.push(ev);
    }
    return groups;
  }, [filteredEvents, locale]);

  const kindMeta: Readonly<
    Record<
      ActivityEventKind,
      {
        readonly labelZh: string;
        readonly labelEn: string;
        readonly icon: typeof Keyboard;
        readonly tone: "neutral" | "ready" | "warning";
      }
    >
  > = {
    keymap_edit: {
      labelZh: "键位变更",
      labelEn: "Keymap",
      icon: Keyboard,
      tone: "neutral",
    },
    practice: {
      labelZh: "练习记录",
      labelEn: "Practice",
      icon: Target,
      tone: "ready",
    },
    store_import: {
      labelZh: "商店导入",
      labelEn: "Store",
      icon: Store,
      tone: "neutral",
    },
    layout_change: {
      labelZh: "配列调整",
      labelEn: "Layout",
      icon: Layers,
      tone: "neutral",
    },
    system: {
      labelZh: "数据与系统",
      labelEn: "System",
      icon: Settings2,
      tone: "warning",
    },
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(exportActivityHistoryJson(events));
      setCopiedExport(true);
      window.setTimeout(() => setCopiedExport(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const existingAppSet = useMemo(() => new Set(existingApps), [existingApps]);

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4"
      data-testid="history-view"
    >
      <div className="mx-auto flex w-full max-w-[920px] flex-col gap-3">
        {/* 顶部标题栏 */}
        <header className="qp-panel flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <History size={16} aria-hidden="true" className="shrink-0" />
            <h1 className="qp-page-title m-0 truncate">
              {t("活动历史", "Activity History")}
            </h1>
            <QuietBadge tone="neutral">
              {t(`共 ${events.length} 条`, `${events.length} items`)}
            </QuietBadge>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <QuietButton
              size="sm"
              variant="secondary"
              disabled={events.length === 0}
              icon={<Download size={13} aria-hidden="true" />}
              onClick={() => void handleCopyJson()}
            >
              {copiedExport
                ? t("已复制 JSON", "JSON Copied")
                : t("导出记录", "Export JSON")}
            </QuietButton>
            {confirmClear ? (
              <div className="flex items-center gap-1">
                <QuietButton
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    clearActivityHistory();
                    setConfirmClear(false);
                  }}
                >
                  {t("确认清空", "Confirm Clear")}
                </QuietButton>
                <QuietButton
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmClear(false)}
                >
                  {t("取消", "Cancel")}
                </QuietButton>
              </div>
            ) : (
              <QuietButton
                size="sm"
                variant="ghost"
                disabled={events.length === 0}
                icon={<Trash2 size={13} aria-hidden="true" />}
                onClick={() => setConfirmClear(true)}
              >
                {t("清空", "Clear")}
              </QuietButton>
            )}
          </div>
        </header>

        {/* 统计摘要卡片 */}
        <section
          aria-label={t("历史统计摘要", "Activity summary")}
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
        >
          <div className="qp-panel flex min-w-0 flex-col gap-1 px-4 py-3">
            <span className="qp-caption">{t("累计关键记录", "Recorded Events")}</span>
            <span className="text-xl font-bold">{stats.totalCount}</span>
            <span className="qp-caption truncate">
              {t(
                "仅保存在本机，上限 500 条自动滚动",
                "Local-only, rolling 500-item cap",
              )}
            </span>
          </div>

          <div className="qp-panel flex min-w-0 flex-col gap-1 px-4 py-3">
            <span className="qp-caption">{t("练习平均正确率", "Practice Accuracy")}</span>
            <span className="text-xl font-bold">
              {stats.averageAccuracyPct !== null
                ? `${stats.averageAccuracyPct}%`
                : "—"}
            </span>
            <span className="qp-caption truncate">
              {stats.practiceCount > 0
                ? t(
                    `已完成 ${stats.practiceCount} 轮练习`,
                    `${stats.practiceCount} sessions completed`,
                  )
                : t("在工作台点「练习」开始积累成绩", "Use Practice mode to track mastery")}
            </span>
          </div>

          <div className="qp-panel flex min-w-0 flex-col gap-1 px-4 py-3">
            <span className="qp-caption">{t("涉及软件", "Active Apps")}</span>
            <span className="text-xl font-bold">{stats.activeAppCount}</span>
            <span className="qp-caption truncate">
              {stats.topMissedShortcuts.length > 0
                ? t(
                    `高频错题：${stats.topMissedShortcuts
                      .slice(0, 2)
                      .map((m) => m.label)
                      .join("、")}`,
                    `Most missed: ${stats.topMissedShortcuts
                      .slice(0, 2)
                      .map((m) => m.label)
                      .join(", ")}`,
                  )
                : t("涵盖变更、导入与练习记录", "Edits, imports & practice")}
            </span>
          </div>
        </section>

        {/* 筛选条 */}
        <div className="qp-panel flex flex-wrap items-center gap-2 px-3 py-2.5">
          <div className="flex min-w-[200px] flex-1 items-center gap-1.5">
            <Search size={14} aria-hidden="true" className="shrink-0 opacity-70" />
            <QuietInput
              aria-label={t("筛选历史记录", "Filter activity history")}
              className="min-w-0 flex-1"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("搜索软件名、操作或错题…", "Search apps, events, or missed keys…")}
            />
          </div>

          <div
            className="flex flex-wrap items-center gap-1"
            role="group"
            aria-label={t("事件类型筛选", "Event type filter")}
          >
            {(
              [
                ["all", t("全部", "All")],
                ["keymap_edit", t("键位变更", "Keymap")],
                ["practice", t("练习记录", "Practice")],
                ["store_import", t("商店导入", "Store")],
                ["layout_change", t("配列调整", "Layout")],
                ["system", t("系统", "System")],
              ] as const
            ).map(([val, label]) => (
              <QuietButton
                key={val}
                size="sm"
                variant={kindFilter === val ? "primary" : "ghost"}
                aria-pressed={kindFilter === val}
                onClick={() => setKindFilter(val)}
              >
                {label}
              </QuietButton>
            ))}
          </div>
        </div>

        {/* 时间线列表 */}
        {groupedByDay.length === 0 ? (
          <div className="qp-panel flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <History size={24} aria-hidden="true" className="opacity-50" />
            <p className="qp-body m-0 font-medium">
              {events.length === 0
                ? t("暂无活动历史", "No activity yet")
                : t("没有符合筛选条件的记录", "No matching history entries")}
            </p>
            <p className="qp-caption m-0 max-w-md">
              {t(
                "当你导入商店快捷键、完成练习、修改自定义配列或恢复快照时，关键里程碑会自动记录在这里。",
                "Key milestones—store imports, practice sessions, custom layout edits, and snapshot restores—appear here automatically.",
              )}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {groupedByDay.map((group) => (
              <section key={group.label} className="flex flex-col gap-1.5">
                <h2 className="qp-caption m-0 px-1 font-semibold">
                  {group.label}
                </h2>
                <div className="qp-panel flex flex-col divide-y divide-[var(--qp-border-subtle)] overflow-hidden">
                  {group.items.map((ev) => {
                    const meta = kindMeta[ev.kind];
                    const Icon = meta.icon;
                    const title =
                      locale === "en" && ev.titleEn ? ev.titleEn : ev.title;
                    const detail =
                      locale === "en" && ev.detailEn ? ev.detailEn : ev.detail;
                    const canJump =
                      Boolean(onOpenApp && ev.appFile && existingAppSet.has(ev.appFile));
                    return (
                      <div
                        key={ev.id}
                        className="flex items-start justify-between gap-3 px-4 py-2.5"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <span
                            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                            style={{
                              backgroundColor: "var(--qp-bg-control)",
                              border: "1px solid var(--qp-border-subtle)",
                            }}
                          >
                            <Icon size={13} aria-hidden="true" />
                          </span>
                          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="qp-body font-medium">
                                {title}
                              </span>
                              <QuietBadge tone={meta.tone}>
                                {locale === "en" ? meta.labelEn : meta.labelZh}
                              </QuietBadge>
                              {ev.appName ? (
                                <QuietBadge tone="neutral">
                                  {ev.appName}
                                </QuietBadge>
                              ) : null}
                              {ev.practice ? (
                                <QuietBadge
                                  tone={
                                    ev.practice.accuracyPct >= 85
                                      ? "ready"
                                      : "warning"
                                  }
                                >
                                  {ev.practice.correct}/{ev.practice.total} (
                                  {ev.practice.accuracyPct}%)
                                </QuietBadge>
                              ) : null}
                            </div>
                            {detail ? (
                              <p className="qp-caption m-0">{detail}</p>
                            ) : null}
                            {ev.practice?.missedShortcuts &&
                            ev.practice.missedShortcuts.length > 0 ? (
                              <div className="mt-1 flex flex-wrap items-center gap-1">
                                <span className="qp-caption text-[11px]">
                                  {t("需加强：", "Review:")}
                                </span>
                                {ev.practice.missedShortcuts
                                  .slice(0, 6)
                                  .map((item) => (
                                    <span
                                      key={item}
                                      className="qp-kbd text-[10px]"
                                    >
                                      {item}
                                    </span>
                                  ))}
                              </div>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span className="qp-caption qp-mono text-[11px]">
                            {formatTimeOnly(ev.timestamp)}
                          </span>
                          {canJump && ev.appFile ? (
                            <QuietButton
                              size="sm"
                              variant="ghost"
                              className="h-6 px-1.5 text-[11px]"
                              onClick={() => onOpenApp?.(ev.appFile!)}
                            >
                              <span>{t("前往", "Open")}</span>
                              <ArrowUpRight size={11} aria-hidden="true" />
                            </QuietButton>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
