import { useMemo, useState } from "react";
import {
  computeMasteryByApp,
  computeStreakDays,
  computeTopMissedShortcuts,
  formatLayerLabel,
  formatLocalDateKey,
  formatShortcut,
  type ActivityStatsFile,
  type StoreIndex,
} from "@mamekeynote/core";
import { pickText, useLocale } from "../i18n/index.js";
import { QuietBadge, QuietButton } from "../shared/index.js";
import { StoreAppIcon } from "./StoreAppIcon.js";

export interface HistoryLearningTabProps {
  readonly stats: ActivityStatsFile;
  readonly cachedStoreIndex: StoreIndex | null;
  readonly suggestedSummary: {
    readonly appFile: string;
    readonly appName: string;
    readonly totalCount: number;
    readonly recentMissCount: number;
    readonly dueCount: number;
    readonly newCount: number;
    readonly isFirstTimeApp: boolean;
  } | null;
  readonly onStartSuggested?: (appFile: string) => void;
  readonly onPracticeMissedKey?: (appFile: string, layerKey: string, code: string) => void;
}

type RangeDays = 7 | 30 | 365;

function formatTrackingDate(iso: string, locale: "zh" | "en"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return locale === "en"
    ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

export function HistoryLearningTab({
  stats,
  cachedStoreIndex,
  suggestedSummary,
  onStartSuggested,
  onPracticeMissedKey,
}: HistoryLearningTabProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [range, setRange] = useState<RangeDays>(30);
  const [showRules, setShowRules] = useState(false);

  const todayKey = useMemo(() => formatLocalDateKey(Date.now()), []);
  const streak = useMemo(() => computeStreakDays(stats.dailyStats, todayKey), [stats.dailyStats, todayKey]);
  const mastery = useMemo(() => computeMasteryByApp(stats), [stats]);
  const topMissed = useMemo(() => computeTopMissedShortcuts(stats, 10), [stats]);
  const unresolvedCount = useMemo(
    () =>
      Object.values(stats.shortcutStats).filter((s) => {
        if (s.status !== "active" || s.wrongCount <= 0 || !s.lastWrongAt) return false;
        const rr = s.recentResults;
        return !(rr.length >= 2 && rr[rr.length - 1] === 1 && rr[rr.length - 2] === 1);
      }).length,
    [stats.shortcutStats],
  );

  const rangeSummary = useMemo(() => {
    let sessions = 0, answered = 0, correct = 0;
    const pts: { date: string; pct: number | null; answered: number }[] = [];
    const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
    const step = range === 365 ? 30 : 1;
    const buckets = range === 365 ? 12 : range;
    for (let i = buckets - 1; i >= 0; i -= 1) {
      let bAns = 0, bCor = 0, bSes = 0, labelDate = "";
      for (let d = 0; d < step; d += 1) {
        const dayKey = new Date(todayMs - (i * step + d) * 86_400_000).toISOString().slice(0, 10);
        if (d === 0) labelDate = dayKey;
        const entry = stats.dailyStats[dayKey];
        if (entry) { bSes += entry.practiceSessions; bAns += entry.questionsAnswered; bCor += entry.questionsCorrect; }
      }
      sessions += bSes; answered += bAns; correct += bCor;
      pts.push({ date: labelDate, answered: bAns, pct: bAns > 0 ? Math.round((bCor / bAns) * 100) : null });
    }
    return { sessions, answered, accuracyPct: answered > 0 ? Math.round((correct / answered) * 100) : null, pts };
  }, [range, stats.dailyStats, todayKey]);

  const heatmapCells = useMemo(() => {
    const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
    const cells: { date: string; count: number; level: 0 | 1 | 2 | 3 | 4 }[] = [];
    for (let i = 363; i >= 0; i -= 1) {
      const dk = new Date(todayMs - i * 86_400_000).toISOString().slice(0, 10);
      const count = stats.dailyStats[dk]?.questionsAnswered ?? 0;
      const level: 0 | 1 | 2 | 3 | 4 = count === 0 ? 0 : count <= 5 ? 1 : count <= 15 ? 2 : count <= 30 ? 3 : 4;
      cells.push({ date: dk, count, level });
    }
    return cells;
  }, [stats.dailyStats, todayKey]);

  const resolveIconCat = (storeId: string | undefined) => {
    if (!storeId || !cachedStoreIndex) return null;
    return cachedStoreIndex.keymaps.find((k) => k.id === storeId)?.category ?? null;
  };
  const renderTrendSvg = () => {
    const padL = 34, padR = 14, padT = 12, padB = 20, W = 480, H = 142;
    const iw = W - padL - padR, ih = H - padT - padB;
    const stepX = iw / Math.max(1, rangeSummary.pts.length - 1);
    const coords = rangeSummary.pts
      .map((pt, i) => (pt.pct === null ? null : { x: padL + i * stepX, y: padT + ih * (1 - pt.pct / 100), ...pt }))
      .filter((x): x is NonNullable<typeof x> => x !== null);
    return (
      <svg className="qp-history-trend-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("练习正确率趋势", "Accuracy trend")}>
        {[0, 50, 100].map((v) => {
          const y = padT + ih * (1 - v / 100);
          return (
            <g key={v}>
              <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="var(--qp-border-subtle)" strokeDasharray="3 3" strokeWidth="1" />
              <text x={padL - 6} y={y + 3} textAnchor="end" fill="var(--qp-text-tertiary)" fontSize="10" fontFamily="var(--qp-font-mono)">{v}%</text>
            </g>
          );
        })}
        {coords.map((c, idx) => {
          if (idx === 0) return null;
          const prev = coords[idx - 1]!;
          const gap = Math.abs(rangeSummary.pts.findIndex((p) => p.date === c.date) - rangeSummary.pts.findIndex((p) => p.date === prev.date)) > 1;
          return <line key={c.date} x1={prev.x} y1={prev.y} x2={c.x} y2={c.y} stroke="var(--qp-accent-default)" strokeWidth="2" strokeDasharray={gap ? "4 4" : undefined} strokeOpacity={gap ? 0.6 : 1} />;
        })}
        {coords.map((c) => (
          <circle key={`dot-${c.date}`} cx={c.x} cy={c.y} r="3.2" fill="var(--qp-bg-panel)" stroke="var(--qp-accent-default)" strokeWidth="2">
            <title>{`${c.date}: ${c.pct}% (${c.answered})`}</title>
          </circle>
        ))}
      </svg>
    );
  };

  const trackingLabel = formatTrackingDate(stats.trackingStartedAt, locale);
  const rangeLabel = range === 7 ? t("近 7 天正确率", "7-day accuracy") : range === 365 ? t("近 1 年正确率", "1-year accuracy") : t("近 30 天正确率", "30-day accuracy");
  const hasStats = Object.keys(stats.dailyStats).length > 0 || Object.keys(stats.shortcutStats).length > 0;

  if (!hasStats) {
    return (
      <div className="qp-panel qp-history-empty" data-testid="history-learning-empty">
        <h2 className="qp-section-title m-0">{t("还没有学习统计", "No learning stats yet")}</h2>
        <p className="qp-caption m-0 max-w-[460px]">
          {t("在工作台完成一次练习后，你的正确率趋势、热力图、掌握程度与易错按键榜会在这里积累。", "Finish a practice session in Workbench to start building your trend, heatmap, mastery bars, and missed keys list.")}
        </p>
        <span className="qp-badge qp-badge-neutral">
          {t(`从 ${trackingLabel} 起统计`, `Tracking since ${trackingLabel}`)}
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3" data-testid="history-learning-tab">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <QuietBadge tone="neutral">
            {t(`从 ${trackingLabel} 起统计`, `Tracking since ${trackingLabel}`)}
          </QuietBadge>
          {stats.backfilledFromLog ? (
            <span className="qp-caption">
              {t("早期整轮数据来自旧日志（单按键对错自上线日起积累）", "Earlier rounds came from legacy log; per-key tracking starts at rollout")}
            </span>
          ) : null}
        </div>
        <div className="qp-layer-seg" role="group" aria-label={t("时间范围", "Date range")}>
          {([7, 30, 365] as const).map((days) => (
            <button
              key={days}
              type="button"
              className={`qp-layer-seg-btn ${range === days ? "qp-layer-seg-btn-active" : ""}`}
              aria-pressed={range === days}
              onClick={() => setRange(days)}
            >
              {days === 7 ? t("近 7 天", "7 days") : days === 30 ? t("近 30 天", "30 days") : t("近 1 年", "1 year")}
            </button>
          ))}
        </div>
      </div>

      <section className="qp-history-stats-grid" aria-label={t("学习统计摘要", "Learning summary")}>
        <div className="qp-panel qp-history-stat-card">
          <span className="qp-caption">{rangeLabel}</span>
          <span className="qp-history-stat-val qp-mono">{rangeSummary.accuracyPct !== null ? `${rangeSummary.accuracyPct}%` : "—"}</span>
          <span className="qp-caption">{t(`已完成 ${rangeSummary.sessions} 轮 · ${rangeSummary.answered} 题`, `${rangeSummary.sessions} sessions · ${rangeSummary.answered} prompts`)}</span>
        </div>
        <div className="qp-panel qp-history-stat-card">
          <span className="qp-caption">{t("当前连续练习", "Current streak")}</span>
          <span className="qp-history-stat-val qp-mono">{streak.current}<span className="qp-history-stat-unit">{t("天", "d")}</span></span>
          <span className="qp-caption">{t(`最长连续 ${streak.best} 天`, `Best streak: ${streak.best} days`)}</span>
        </div>
        <div className="qp-panel qp-history-stat-card">
          <span className="qp-caption">{t("待巩固易错按键", "Keys to review")}</span>
          <span className="qp-history-stat-val qp-mono">{unresolvedCount}</span>
          <span className="qp-caption">{t("答错后尚未连对 2 次", "Not yet passed twice in a row")}</span>
        </div>
      </section>

      <div className="qp-history-grid-2">
        <div className="qp-panel flex flex-col gap-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="qp-group-title m-0">{t("练习正确率趋势", "Accuracy trend")}</h2>
            <span className="qp-caption">{t("无练习日虚线跨越，不画 0%", "Gaps dashed (no fake 0%)")}</span>
          </div>
          {renderTrendSvg()}
        </div>
        <div className="qp-panel qp-history-suggest-card flex flex-col justify-between gap-2.5 p-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="qp-group-title m-0">
                {suggestedSummary
                  ? t(`今日建议练习 · ${suggestedSummary.totalCount} 题`, `Suggested today · ${suggestedSummary.totalCount} keys`)
                  : t("今日建议练习", "Suggested today")}
              </h2>
              <button
                type="button"
                className="qp-btn qp-btn-ghost qp-btn-sm px-1.5"
                aria-expanded={showRules}
                onClick={() => setShowRules((v) => !v)}
              >
                {t("? 规则说明", "? Rules")}
              </button>
            </div>
            {suggestedSummary ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {suggestedSummary.isFirstTimeApp ? (
                  <QuietBadge tone="neutral">{t(`首次练习 · ${suggestedSummary.appName}`, `First session · ${suggestedSummary.appName}`)}</QuietBadge>
                ) : (
                  <>
                    <QuietBadge tone="danger">{t(`近期答错 ${suggestedSummary.recentMissCount}`, `Recent misses ${suggestedSummary.recentMissCount}`)}</QuietBadge>
                    <QuietBadge tone="warning">{t(`到期未练 ${suggestedSummary.dueCount}`, `Due review ${suggestedSummary.dueCount}`)}</QuietBadge>
                    <QuietBadge tone="neutral">{t(`新按键 ${suggestedSummary.newCount}（≤1/3）`, `New ${suggestedSummary.newCount} (≤1/3)`)}</QuietBadge>
                  </>
                )}
              </div>
            ) : (
              <p className="qp-caption m-0">{t("请先新建或从商店导入一个包含快捷键的软件。", "Create or import an app with shortcuts first.")}</p>
            )}
            {showRules ? (
              <div className="qp-subpanel-inset qp-caption text-xs leading-relaxed">
                {t(
                  "① 7 天内答错且未连对 2 次 → ② 到期未练（连对 0/1/2/3/≥4 次对应 1/3/7/14/30 天）→ ③ 从未练过的键最多占 1/3（15 题上限最多 5 题）→ ④ 当日已答对降权。新软件首次练习不受 1/3 限制，抽最多 15 题。",
                  "1) Missed in 7d without 2-streak → 2) Overdue (1/3/7/14/30d) → 3) Never-practiced capped at 1/3 (max 5 of 15) → 4) Passed today demoted. First session ignores the 1/3 cap (up to 15 keys).",
                )}
              </div>
            ) : null}
          </div>
          {suggestedSummary && suggestedSummary.totalCount > 0 && onStartSuggested ? (
            <div className="flex items-center justify-between gap-2">
              <span className="qp-caption">{suggestedSummary.appName}</span>
              <QuietButton size="sm" variant="primary" onClick={() => onStartSuggested(suggestedSummary.appFile)}>
                {t("开始今日建议", "Start suggested")}
              </QuietButton>
            </div>
          ) : null}
        </div>
      </div>

      <div className="qp-panel flex flex-col gap-2.5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="qp-group-title m-0">{t("练习活跃度", "Practice activity")}</h2>
            <span className="qp-caption">{t("宽屏近 1 年 / 窄屏近 12 周", "1 year wide / 12 weeks narrow")}</span>
          </div>
          <div className="flex items-center gap-1" aria-hidden="true">
            <span className="qp-caption">{t("少", "Less")}</span>
            {[0, 1, 2, 3, 4].map((lv) => (
              <span key={lv} className={`qp-history-heat-cell qp-history-h${lv} qp-history-heat-legend`} />
            ))}
            <span className="qp-caption">{t("多", "More")}</span>
          </div>
        </div>
        <div className="qp-history-heat-wrap">
          <div className="qp-history-heat-grid" role="img" aria-label={t("单色练习热力图", "Monochrome practice heatmap")}>
            {heatmapCells.map((cell, idx) => (
              <span
                key={cell.date}
                className={`qp-history-heat-cell qp-history-h${cell.level}${idx < heatmapCells.length - 84 ? " qp-history-heat-older" : ""}`}
                title={`${cell.date}: ${cell.count} ${t("题", "prompts")}`}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="qp-history-grid-2">
        <div className="qp-panel flex flex-col gap-3 p-4">
          <h2 className="qp-group-title m-0">{t("按软件的掌握程度", "Mastery by app")}</h2>
          {mastery.length === 0 ? (
            <p className="qp-caption m-0">{t("完成练习后显示各软件掌握进度。", "Mastery bars appear after practicing.")}</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {mastery.map((m) => (
                <div key={m.appId} className="flex items-center gap-2.5">
                  <StoreAppIcon id={m.storeId ?? m.appId} name={m.appName} category={resolveIconCat(m.storeId) ?? "other"} size="sm" />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="qp-body truncate font-medium">{m.appName}</span>
                      <span className="qp-caption qp-mono shrink-0">{m.mastered}/{m.practiced} · {m.accuracyPct}%</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="qp-history-bar-track"><div className="qp-history-bar-fill" style={{ width: `${m.masteryPct}%` }} /></div>
                      <span className="qp-caption qp-mono w-8 text-right">{m.masteryPct}%</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="qp-panel flex flex-col gap-2.5 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="qp-group-title m-0">{t("易错按键榜 Top 10", "Most missed Top 10")}</h2>
            <span className="qp-caption">{t("点击即可定向练习", "Click to practice")}</span>
          </div>
          {topMissed.length === 0 ? (
            <p className="qp-caption m-0">{t("暂无易错按键记录，保持好状态。", "No missed shortcuts recorded yet.")}</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {topMissed.map((it, idx) => {
                const mods = it.layerKey ? it.layerKey.split("+").filter(Boolean) : [];
                const comboText = formatShortcut(mods, it.code.replace(/^Key/, ""));
                const layerHint = it.layerKey ? formatLayerLabel(mods, locale) : "";
                const total = it.correctCount + it.wrongCount;
                return (
                  <button
                    key={it.key}
                    type="button"
                    className="qp-history-missed-row"
                    data-testid={`missed-key-row-${idx}`}
                    title={layerHint}
                    onClick={() => onPracticeMissedKey?.(it.appId, it.layerKey, it.code)}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <span className="qp-caption qp-mono w-4 shrink-0">{idx + 1}</span>
                      <span className="qp-kbd shrink-0">{comboText}</span>
                      <span className="qp-caption truncate">{it.appNameSnapshot} · {it.actionLabelSnapshot || it.code}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <QuietBadge tone="danger">{t(`错 ${it.wrongCount}/${total}`, `Miss ${it.wrongCount}/${total}`)}</QuietBadge>
                      <span className="qp-caption qp-mono">{formatTrackingDate(it.lastPracticedAt, locale)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
