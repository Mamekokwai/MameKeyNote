import { useMemo, useState } from "react";
import { Keyboard, Lock, Search, Trash2 } from "lucide-react";
import {
  aggregateKeypresses,
  formatKeypressDisplayLabel,
  formatLocalDateKey,
  getLayoutOrDefault,
  getSingleKeyDailySeries,
  type ActivityStatsFile,
} from "@mamekeynote/core";
import { pickText, useLocale } from "../i18n/index.js";
import { QuietBadge, QuietButton, QuietSwitch } from "../shared/index.js";

export interface HistoryKeypressTabProps {
  readonly stats: ActivityStatsFile;
  readonly trackingEnabled: boolean;
  readonly trackingScope: "global" | "window";
  readonly onToggleTracking: (enabled: boolean) => void;
  readonly onClearKeypresses: () => void;
}

type KeyRange = "today" | "7d" | "30d" | "all";
type SortMode = "count" | "alpha";

const BOARD_LAYOUT = getLayoutOrDefault("ansi-87");

function formatShortCount(n: number): string {
  if (n >= 10000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

function heatLevel(count: number, maxCount: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0 || maxCount <= 0) return 0;
  const ratio = count / maxCount;
  if (ratio <= 0.2) return 1;
  if (ratio <= 0.45) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

export function HistoryKeypressTab({
  stats,
  trackingEnabled,
  trackingScope,
  onToggleTracking,
  onClearKeypresses,
}: HistoryKeypressTabProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [range, setRange] = useState<KeyRange>("7d");
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("count");
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const todayKey = useMemo(() => formatLocalDateKey(Date.now()), []);
  const rangeDays: 1 | 7 | 30 | null =
    range === "today" ? 1 : range === "7d" ? 7 : range === "30d" ? 30 : null;

  const agg = useMemo(
    () =>
      aggregateKeypresses(stats.dailyKeypresses, {
        rangeDays,
        todayKey,
        chartDays: range === "30d" ? 30 : range === "7d" ? 7 : 14,
      }),
    [range, rangeDays, stats.dailyKeypresses, todayKey],
  );

  const hasAnyStoredKeypresses = useMemo(
    () => Object.keys(stats.dailyKeypresses ?? {}).length > 0,
    [stats.dailyKeypresses],
  );

  const maxKeyCount = agg.topKey?.count ?? 0;

  const activeSelectedCode = useMemo(() => {
    if (selectedCode && selectedCode.length > 0) return selectedCode;
    return agg.topKey?.code ?? null;
  }, [agg.topKey, selectedCode]);

  const selectedSeries = useMemo(
    () =>
      activeSelectedCode
        ? getSingleKeyDailySeries(stats.dailyKeypresses, activeSelectedCode, 7, todayKey)
        : [],
    [activeSelectedCode, stats.dailyKeypresses, todayKey],
  );

  const filteredRanked = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? agg.ranked.filter((item) => {
          const label = formatKeypressDisplayLabel(item.code).toLowerCase();
          return label.includes(q) || item.code.toLowerCase().includes(q);
        })
      : agg.ranked;
    if (sortMode === "alpha") {
      return [...list].sort((a, b) =>
        formatKeypressDisplayLabel(a.code).localeCompare(
          formatKeypressDisplayLabel(b.code),
        ),
      );
    }
    return list;
  }, [agg.ranked, search, sortMode]);

  const rangeLabel =
    range === "today"
      ? t("今天", "Today")
      : range === "7d"
        ? t("近 7 天", "7 days")
        : range === "30d"
          ? t("近 30 天", "30 days")
          : t("全部累计", "All time");

  const activeDaysInSeries = useMemo(
    () => agg.dailySeries.filter((p) => p.count > 0).length,
    [agg.dailySeries],
  );

  const renderDailyBarSvg = () => {
    const pts = agg.dailySeries;
    const W = 420;
    const H = 154;
    const padL = 36;
    const padR = 10;
    const padT = 14;
    const padB = 24;
    const iw = W - padL - padR;
    const ih = H - padT - padB;
    const maxVal = Math.max(1, ...pts.map((p) => p.count));
    const slotW = iw / Math.max(1, pts.length);
    const barW = Math.max(4, Math.min(20, slotW * 0.66));
    const labelStep = pts.length > 16 ? 5 : pts.length > 8 ? 3 : 1;

    return (
      <svg
        className="qp-kp-bar-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={t("每日按键按压趋势", "Daily keypress counts")}
      >
        {[0, 0.5, 1].map((f) => {
          const y = padT + ih * (1 - f);
          const v = Math.round(maxVal * f);
          return (
            <g key={f}>
              <line
                x1={padL}
                x2={W - padR}
                y1={y}
                y2={y}
                stroke="var(--qp-border-subtle)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={padL - 5}
                y={y + 3}
                textAnchor="end"
                fill="var(--qp-text-tertiary)"
                fontSize="10"
                fontFamily="var(--qp-font-mono)"
              >
                {formatShortCount(v)}
              </text>
            </g>
          );
        })}
        {pts.map((pt, idx) => {
          const bh = pt.count > 0 ? Math.max(3, (pt.count / maxVal) * ih) : 2;
          const x = padL + idx * slotW + (slotW - barW) / 2;
          const y = padT + ih - bh;
          return (
            <g key={pt.date}>
              <rect
                x={x}
                y={y}
                width={barW}
                height={bh}
                rx={2}
                fill={
                  pt.count > 0
                    ? "var(--qp-accent-default)"
                    : "var(--qp-bg-subpanel)"
                }
                opacity={pt.count > 0 ? 0.88 : 1}
              >
                <title>{`${pt.date}: ${pt.count.toLocaleString()} ${t("次", "presses")}`}</title>
              </rect>
              {idx % labelStep === 0 || idx === pts.length - 1 ? (
                <text
                  x={x + barW / 2}
                  y={H - 6}
                  textAnchor="middle"
                  fill="var(--qp-text-tertiary)"
                  fontSize="9"
                  fontFamily="var(--qp-font-mono)"
                >
                  {pt.date.slice(5)}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    );
  };

  const renderMiniKeySvg = (series: readonly { date: string; count: number }[]) => {
    const W = 126;
    const H = 30;
    const maxV = Math.max(1, ...series.map((p) => p.count));
    const slot = W / Math.max(1, series.length);
    const bw = Math.max(8, slot - 4);
    return (
      <svg
        className="qp-kp-mini-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={t("近 7 天按压分布", "Last 7 days")}
      >
        {series.map((pt, i) => {
          const h = pt.count > 0 ? Math.max(4, (pt.count / maxV) * (H - 4)) : 2;
          return (
            <rect
              key={pt.date}
              x={i * slot + (slot - bw) / 2}
              y={H - h}
              width={bw}
              height={h}
              rx={2}
              fill={
                pt.count > 0
                  ? "var(--qp-accent-default)"
                  : "var(--qp-bg-subpanel)"
              }
            >
              <title>{`${pt.date}: ${pt.count} ${t("次", "presses")}`}</title>
            </rect>
          );
        })}
      </svg>
    );
  };

  const selectedCount = activeSelectedCode ? (agg.byCode[activeSelectedCode] ?? 0) : 0;
  const selectedShare =
    agg.total > 0 ? Math.round((selectedCount / agg.total) * 1000) / 10 : 0;
  const selectedWeekTotal = selectedSeries.reduce((sum, p) => sum + p.count, 0);

  return (
    <div className="flex flex-col gap-3" data-testid="history-keypress-tab">
      <div className="qp-panel qp-kp-control-bar">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <QuietSwitch
              checked={trackingEnabled}
              onChange={onToggleTracking}
              label={t("记录按键按压次数", "Count key presses")}
              id="qp-keypress-tracking-switch"
            />
            <label
              htmlFor="qp-keypress-tracking-switch"
              className="qp-body cursor-pointer font-semibold"
            >
              {t("记录按键按压次数", "Count key presses")}
            </label>
            <QuietBadge tone={trackingEnabled ? "ready" : "neutral"}>
              {trackingEnabled
                ? trackingScope === "global"
                  ? t("采集中 · 全局", "Tracking · Global")
                  : t("采集中 · 窗口内", "Tracking · Window")
                : t("已暂停", "Paused")}
            </QuietBadge>
          </div>
          <p className="qp-caption m-0 inline-flex items-center gap-1.5">
            <Lock size={11} aria-hidden="true" className="shrink-0" />
            <span>
              {trackingScope === "global"
                ? t(
                    "仅按天累加标准键码次数（如 A、Space），不记录输入顺序、文本内容或窗口标题，也不联网上传。",
                    "Aggregates daily counts by standard key code only. No keystroke order, text, window titles, or network sync.",
                  )
                : t(
                    "当前运行环境仅统计本窗口内按键次数（非全局）；不记录输入顺序或文本内容。",
                    "Counts key presses inside this window only (no global capture, order, or text).",
                  )}
            </span>
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div
            className="qp-layer-seg"
            role="group"
            aria-label={t("按键统计时间范围", "Keypress date range")}
          >
            {(
              [
                ["today", t("今天", "Today")],
                ["7d", t("近 7 天", "7 days")],
                ["30d", t("近 30 天", "30 days")],
                ["all", t("全部", "All")],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={range === id}
                className={`qp-layer-seg-btn ${range === id ? "qp-layer-seg-btn-active" : ""}`}
                onClick={() => setRange(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {confirmClear ? (
            <div className="flex items-center gap-1">
              <QuietButton
                size="sm"
                variant="danger"
                onClick={() => {
                  onClearKeypresses();
                  setSelectedCode(null);
                  setConfirmClear(false);
                }}
              >
                {t("确认清空", "Confirm")}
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
              disabled={!hasAnyStoredKeypresses}
              icon={<Trash2 size={13} aria-hidden="true" />}
              onClick={() => setConfirmClear(true)}
            >
              {t("清空按键统计", "Clear key stats")}
            </QuietButton>
          )}
        </div>
      </div>

      {agg.total === 0 ? (
        <section
          className="qp-panel qp-history-empty"
          data-testid="history-keypress-empty"
        >
          <div className="qp-history-empty-icon" aria-hidden="true">
            <Keyboard size={22} />
          </div>
          <h2 className="qp-section-title m-0">
            {trackingEnabled
              ? t("等待按键数据…", "Waiting for key presses…")
              : t("尚未开启按键按压统计", "Key press counting is off")}
          </h2>
          <p className="qp-caption m-0 max-w-[480px]">
            {trackingEnabled
              ? t(
                  "采集已开启，正常敲击键盘后统计结果会每隔数秒自动刷新在这里（包括热力图与按键排行）。",
                  "Tracking is active. Type normally and aggregated counts appear here every few seconds.",
                )
              : t(
                  "开启后可查看每个键（例如 A、Space、Ctrl）按压了多少次、键盘频次热力图及每日趋势。所有数据仅保存在本机。",
                  "Enable to see per-key press counts (like A, Space, Ctrl), a keyboard heatmap, and daily trends. Stored locally only.",
                )}
          </p>
          {!trackingEnabled ? (
            <QuietButton
              size="sm"
              variant="primary"
              onClick={() => onToggleTracking(true)}
            >
              {t("开启按键统计", "Enable counting")}
            </QuietButton>
          ) : null}
        </section>
      ) : (
        <>
          <section
            className="qp-history-stats-grid"
            aria-label={t("按键统计摘要", "Keypress summary")}
          >
            <div className="qp-panel qp-history-stat-card">
              <span className="qp-caption">{t(`${rangeLabel}总按压`, `${rangeLabel} presses`)}</span>
              <span
                className="qp-history-stat-val qp-mono"
                data-testid="kp-total-count"
              >
                {agg.total.toLocaleString()}
                <span className="qp-history-stat-unit">{t("次", "")}</span>
              </span>
              <span className="qp-caption">
                {activeDaysInSeries > 0
                  ? t(
                      `活跃 ${activeDaysInSeries} 天 · 日均 ${Math.round(agg.total / Math.max(1, rangeDays ?? activeDaysInSeries)).toLocaleString()} 次`,
                      `${activeDaysInSeries} active day(s)`,
                    )
                  : t("仅本机聚合统计", "Local aggregate only")}
              </span>
            </div>

            <div className="qp-panel qp-history-stat-card">
              <span className="qp-caption">{t("最常按按键", "Most pressed key")}</span>
              <span
                className="qp-history-stat-val qp-mono truncate"
                data-testid="kp-top-key"
              >
                {agg.topKey ? formatKeypressDisplayLabel(agg.topKey.code) : "—"}
              </span>
              <span className="qp-caption">
                {agg.topKey
                  ? t(
                      `${agg.topKey.count.toLocaleString()} 次 · 占 ${agg.topKey.sharePct}%`,
                      `${agg.topKey.count.toLocaleString()} presses · ${agg.topKey.sharePct}%`,
                    )
                  : "—"}
              </span>
            </div>

            <div className="qp-panel qp-history-stat-card">
              <span className="qp-caption">{t("活跃键位数", "Active keys")}</span>
              <span className="qp-history-stat-val qp-mono">
                {agg.activeKeys}
                <span className="qp-history-stat-unit">{t("键", "keys")}</span>
              </span>
              <span className="qp-caption">
                {agg.peakDay
                  ? t(
                      `峰值 ${agg.peakDay.date.slice(5)} · ${agg.peakDay.count.toLocaleString()} 次`,
                      `Peak ${agg.peakDay.date.slice(5)} · ${agg.peakDay.count.toLocaleString()}`,
                    )
                  : "—"}
              </span>
            </div>
          </section>

          <section className="qp-panel flex flex-col gap-2.5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="qp-group-title m-0">
                  {t("键盘按压热力图", "Keyboard press heatmap")}
                </h2>
                <span className="qp-caption">
                  {t("点击任意键帽查看详情", "Click any key for details")}
                </span>
              </div>
              <div className="flex items-center gap-1" aria-hidden="true">
                <span className="qp-caption">{t("少", "Less")}</span>
                {[0, 1, 2, 3, 4].map((lv) => (
                  <span
                    key={lv}
                    className={`qp-history-heat-cell qp-history-h${lv} qp-history-heat-legend`}
                  />
                ))}
                <span className="qp-caption">{t("多", "More")}</span>
              </div>
            </div>

            <div className="qp-kp-board-wrap">
              <div
                className="qp-kp-board"
                style={{ aspectRatio: `${BOARD_LAYOUT.width} / ${BOARD_LAYOUT.height}` }}
                role="group"
                aria-label={t("ANSI 87 键按压频次热力图", "ANSI 87 keypress heatmap")}
              >
                {BOARD_LAYOUT.keys.map((keyDef) => {
                  const count = agg.byCode[keyDef.code] ?? 0;
                  const lv = heatLevel(count, maxKeyCount);
                  const isSelected = activeSelectedCode === keyDef.code;
                  const sharePct =
                    agg.total > 0 ? Math.round((count / agg.total) * 1000) / 10 : 0;
                  return (
                    <button
                      key={keyDef.code}
                      type="button"
                      data-testid={`kp-key-${keyDef.code}`}
                      aria-pressed={isSelected}
                      title={`${formatKeypressDisplayLabel(keyDef.code)} (${keyDef.code}): ${count.toLocaleString()} ${t("次", "presses")} (${sharePct}%)`}
                      onClick={() => setSelectedCode(keyDef.code)}
                      className={`qp-kp-key qp-history-h${lv}${isSelected ? " qp-kp-key-selected" : ""}${lv >= 3 ? " qp-kp-key-strong" : ""}`}
                      style={{
                        left: `${(keyDef.x / BOARD_LAYOUT.width) * 100}%`,
                        top: `${(keyDef.y / BOARD_LAYOUT.height) * 100}%`,
                        width: `${(keyDef.w / BOARD_LAYOUT.width) * 100}%`,
                        height: `${(keyDef.h / BOARD_LAYOUT.height) * 100}%`,
                      }}
                    >
                      <span className="qp-kp-key-label">{keyDef.label}</span>
                      {count > 0 ? (
                        <span className="qp-kp-key-count qp-mono">
                          {formatShortCount(count)}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {activeSelectedCode ? (
              <div
                className="qp-subpanel-inset qp-kp-inspector"
                data-testid="kp-key-inspector"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                  <span className="qp-kbd qp-kp-inspector-kbd">
                    {formatKeypressDisplayLabel(activeSelectedCode)}
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="qp-body font-semibold">
                      {t(
                        `${rangeLabel}按压 ${selectedCount.toLocaleString()} 次（占比 ${selectedShare}%）`,
                        `${selectedCount.toLocaleString()} presses in ${rangeLabel} (${selectedShare}%)`,
                      )}
                    </span>
                    <span className="qp-caption qp-mono">
                      {activeSelectedCode} ·{" "}
                      {t(
                        `近 7 天共 ${selectedWeekTotal.toLocaleString()} 次`,
                        `7d total: ${selectedWeekTotal.toLocaleString()}`,
                      )}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="qp-caption">{t("近 7 天", "7d")}</span>
                  {renderMiniKeySvg(selectedSeries)}
                </div>
              </div>
            ) : null}
          </section>

          <div className="qp-history-grid-2">
            <section className="qp-panel flex min-w-0 flex-col gap-2.5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="qp-group-title m-0">
                  {t("按键按压排行", "Key press ranking")}
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className={`qp-btn qp-btn-sm px-2 ${sortMode === "count" ? "qp-btn-secondary" : "qp-btn-ghost"}`}
                    onClick={() => setSortMode("count")}
                  >
                    {t("按次数", "By count")}
                  </button>
                  <button
                    type="button"
                    className={`qp-btn qp-btn-sm px-2 ${sortMode === "alpha" ? "qp-btn-secondary" : "qp-btn-ghost"}`}
                    onClick={() => setSortMode("alpha")}
                  >
                    {t("按字母", "A–Z")}
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search
                  size={13}
                  className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 opacity-60"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("搜索按键，如 A、Space、Ctrl...", "Search key (e.g. A, Space, Ctrl)...")}
                  aria-label={t("搜索按键统计", "Search key press stats")}
                  data-testid="kp-search-input"
                  className="qp-input qp-input-sm qp-input-with-icon w-full"
                />
              </div>

              {filteredRanked.length === 0 ? (
                <p className="qp-caption m-0 py-4 text-center">
                  {t("没有匹配的按键记录", "No matching keys")}
                </p>
              ) : (
                <div className="qp-kp-rank-list">
                  {filteredRanked.slice(0, 50).map((item, idx) => {
                    const widthPct = maxKeyCount > 0 ? Math.max(2, (item.count / maxKeyCount) * 100) : 0;
                    const isSelected = activeSelectedCode === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        data-testid={`kp-rank-${item.code}`}
                        className={`qp-kp-rank-row${isSelected ? " qp-kp-rank-row-selected" : ""}`}
                        onClick={() => setSelectedCode(item.code)}
                      >
                        <span className="qp-caption qp-mono w-5 shrink-0 text-right">
                          {idx + 1}
                        </span>
                        <span className="qp-kbd shrink-0 min-w-[36px] text-center">
                          {formatKeypressDisplayLabel(item.code)}
                        </span>
                        <div className="qp-history-bar-track">
                          <div
                            className="qp-history-bar-fill"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                        <span className="qp-caption qp-mono shrink-0 text-right min-w-[78px]">
                          {item.count.toLocaleString()} · {item.sharePct}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="qp-panel flex min-w-0 flex-col gap-2.5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="qp-group-title m-0">
                  {t("每日按压趋势", "Daily press trend")}
                </h2>
                <span className="qp-caption">
                  {t(
                    `近 ${agg.dailySeries.length} 天`,
                    `Last ${agg.dailySeries.length}d`,
                  )}
                </span>
              </div>
              {renderDailyBarSvg()}
              <p className="qp-caption m-0">
                {t(
                  "小提示：搜索框可直接查单个键（如 A、KeyA、Enter、Space），点击热力图键帽或排行行可查看该键近 7 天分布。",
                  "Tip: Search by key name (e.g. A, KeyA, Enter, Space). Click any keycap or rank row to inspect its 7-day bar chart.",
                )}
              </p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
