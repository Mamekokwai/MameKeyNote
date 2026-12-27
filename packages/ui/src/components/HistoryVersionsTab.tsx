import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  compareStoreImportUpdate,
  diffKeymaps,
  type ActivityStatsFile,
  type KeyboardLayout,
  type Keymap,
  type KeymapDiffSummary,
  type KeymapSnapshotMeta,
  type SnapshotReason,
  type StoreIndex,
} from "@mamekeynote/core";
import { pickText, useLocale } from "../i18n/index.js";
import { QuietBadge, QuietButton, QuietSelect } from "../shared/index.js";

export interface HistoryVersionsTabProps {
  readonly existingApps: readonly string[];
  readonly stats: ActivityStatsFile;
  readonly cachedStoreIndex: StoreIndex | null;
  readonly canUseSnapshots: boolean;
  readonly listSnapshots?: (appFile: string) => Promise<KeymapSnapshotMeta[]>;
  readonly loadSnapshot?: (appFile: string, snapshotId: string) => Promise<Keymap>;
  readonly loadCurrentApp?: (appFile: string) => Promise<Keymap>;
  readonly getLayoutForKeymap?: (keymap: Keymap) => KeyboardLayout;
  readonly onRestoreSnapshotToApp?: (appFile: string, snapshotId: string) => Promise<void> | void;
  readonly onOpenStoreForUpdate?: (storeId: string) => void;
}

function formatReason(reason: SnapshotReason, locale: "zh" | "en"): string {
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  switch (reason) {
    case "before-clear-layer": return t("清空修饰层前", "Before clearing layer");
    case "before-delete": return t("删除快捷键前", "Before deleting shortcut");
    case "before-import": return t("导入/合并前", "Before import/merge");
    case "before-delete-app": return t("删除软件前", "Before deleting app");
    case "before-restore": return t("恢复版本前", "Before restoring version");
    case "before-switch": return t("切换软件前", "Before switching app");
    case "before-exit": return t("退出应用前", "Before app exit");
    case "periodic": default: return t("定时自动快照", "Periodic auto-snapshot");
  }
}

function formatTime(iso: string, locale: "zh" | "en"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleString(locale === "zh" ? "zh-CN" : "en-US", {
      month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
    });
  } catch { return iso; }
}

export function HistoryVersionsTab({
  existingApps,
  stats,
  cachedStoreIndex,
  canUseSnapshots,
  listSnapshots,
  loadSnapshot,
  loadCurrentApp,
  getLayoutForKeymap,
  onRestoreSnapshotToApp,
  onOpenStoreForUpdate,
}: HistoryVersionsTabProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  const [selectedApp, setSelectedApp] = useState<string>(() => existingApps[0] ?? Object.keys(stats.storeImports)[0] ?? "");
  const [snapshots, setSnapshots] = useState<KeymapSnapshotMeta[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [diffById, setDiffById] = useState<Record<string, KeymapDiffSummary | null>>({});
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedApp && existingApps.length > 0) setSelectedApp(existingApps[0]!);
  }, [existingApps, selectedApp]);

  useEffect(() => {
    let cancelled = false;
    setExpandedId(null); setConfirmId(null); setDiffById({}); setError(null);
    if (!canUseSnapshots || !listSnapshots || !selectedApp) { setSnapshots([]); return; }
    setLoading(true);
    listSnapshots(selectedApp)
      .then((list) => { if (!cancelled) setSnapshots(list); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : String(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [canUseSnapshots, listSnapshots, selectedApp]);

  const importRecord = selectedApp ? stats.storeImports[selectedApp] : undefined;
  const updateCheck = useMemo(
    () => (importRecord ? compareStoreImportUpdate(importRecord, cachedStoreIndex) : { status: "none" as const }),
    [cachedStoreIndex, importRecord],
  );
  const storeUpdatesTotal = useMemo(
    () => Object.values(stats.storeImports).filter((r) => compareStoreImportUpdate(r, cachedStoreIndex).status === "update-available").length,
    [cachedStoreIndex, stats.storeImports],
  );

  const handleToggleDiff = async (snapId: string) => {
    if (expandedId === snapId) { setExpandedId(null); return; }
    setExpandedId(snapId);
    if (diffById[snapId] !== undefined || !loadSnapshot || !loadCurrentApp || !selectedApp) return;
    try {
      const [snapKm, curKm] = await Promise.all([loadSnapshot(selectedApp, snapId), loadCurrentApp(selectedApp)]);
      const layout = getLayoutForKeymap?.(curKm);
      setDiffById((prev) => ({ ...prev, [snapId]: diffKeymaps(snapKm, curKm, layout, locale) }));
    } catch {
      setDiffById((prev) => ({ ...prev, [snapId]: null }));
    }
  };

  const handleRestore = async (snapId: string) => {
    if (!onRestoreSnapshotToApp || !selectedApp) return;
    setRestoringId(snapId); setError(null);
    try {
      await onRestoreSnapshotToApp(selectedApp, snapId);
      setConfirmId(null);
      if (canUseSnapshots && listSnapshots) {
        const refreshed = await listSnapshots(selectedApp);
        setSnapshots(refreshed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRestoringId(null);
    }
  };

  const appOptions = useMemo(() => {
    const names = Array.from(new Set([...existingApps, ...Object.keys(stats.storeImports)]));
    return names.map((name) => {
      const imp = stats.storeImports[name];
      const suffix = imp ? ` (${t("商店", "Store")} rev ${imp.revision})` : "";
      return { value: name, label: `${name}${suffix}` };
    });
  }, [existingApps, stats.storeImports]);

  const hasAnyVersionData = snapshots.length > 0 || Boolean(importRecord) || appOptions.length > 0;
  if (!hasAnyVersionData) {
    return (
      <div className="qp-panel qp-history-empty" data-testid="history-versions-empty">
        <h2 className="qp-section-title m-0">{t("暂无版本记录", "No version history yet")}</h2>
        <p className="qp-caption m-0 max-w-[460px]">
          {t("编辑、导入商店键位或触发自动快照后，按软件的时间线会出现在这里。", "Edits, Store imports, and auto-snapshots will form a per-app timeline here.")}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3" data-testid="history-versions-tab">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="qp-caption">{t("软件", "App")}</span>
          <QuietSelect
            ariaLabel={t("选择软件", "Select app")}
            value={selectedApp}
            options={appOptions}
            onChange={(val) => setSelectedApp(val)}
          />
        </div>
        <span className="qp-caption">
          {t("恢复仅影响所选软件，恢复前自动备份", "Restore affects selected app only; safety backup first")}
        </span>
      </div>

      <section className="qp-history-stats-grid" aria-label={t("版本统计摘要", "Version summary")}>
        <div className="qp-panel qp-history-stat-card">
          <span className="qp-caption">{t("当前软件快照", "App snapshots")}</span>
          <span className="qp-history-stat-val qp-mono">{canUseSnapshots ? snapshots.length : "—"}</span>
          <span className="qp-caption">{t("保存在 .mamekeynote-history", "Stored in .mamekeynote-history")}</span>
        </div>
        <div className="qp-panel qp-history-stat-card">
          <span className="qp-caption">{t("商店导入软件", "Store-imported apps")}</span>
          <span className="qp-history-stat-val qp-mono">{Object.keys(stats.storeImports).length}</span>
          <span className="qp-caption">{t("记录导入时版本与修订号", "Tracks version & revision")}</span>
        </div>
        <div className="qp-panel qp-history-stat-card">
          <span className="qp-caption">{t("可更新商店键位", "Store updates")}</span>
          <span className="qp-history-stat-val qp-mono">{storeUpdatesTotal}</span>
          <span className="qp-caption">{t("仅对比本地缓存索引，不自动联网", "Cached index only; no auto-fetch")}</span>
        </div>
      </section>

      {importRecord && updateCheck.status === "update-available" && updateCheck.latestEntry ? (
        <div role="status" className="qp-alert qp-alert-warning flex flex-wrap items-center justify-between gap-2" data-testid="version-store-update-banner">
          <span className="min-w-0 flex-1 text-xs">
            {t(`${selectedApp} 当前为商店 rev ${importRecord.revision}${importRecord.appVersion ? `（v${importRecord.appVersion}）` : ""}，缓存索引有新版本 rev ${updateCheck.latestEntry.revision}（v${updateCheck.latestEntry.appVersion}），不会自动覆盖本地修改。`,
              `${selectedApp} is on Store rev ${importRecord.revision}; cached index has rev ${updateCheck.latestEntry.revision} (v${updateCheck.latestEntry.appVersion}). Local edits are preserved.`)}
          </span>
          {onOpenStoreForUpdate ? (
            <QuietButton size="sm" variant="secondary" onClick={() => onOpenStoreForUpdate(importRecord.storeId)}>
              {t("查看并对比", "Compare")}
            </QuietButton>
          ) : null}
        </div>
      ) : null}

      {!canUseSnapshots ? (
        <div className="qp-subpanel-inset" data-testid="version-web-notice">
          <p className="qp-caption m-0">
            {t("当前环境不支持本地历史快照，仅展示商店导入版本记录；可在桌面端使用完整版本回溯与恢复。",
              "Local snapshots are unavailable here. Showing Store import records only; use Desktop for full version restore.")}
          </p>
        </div>
      ) : null}

      {error ? <div role="alert" className="qp-alert qp-alert-danger text-xs">{error}</div> : null}

      <div className="qp-history-tl-wrap">
        {loading ? (
          <div className="qp-panel p-6 text-center"><span className="qp-caption">{t("正在加载快照...", "Loading snapshots...")}</span></div>
        ) : null}
        {canUseSnapshots && !loading && snapshots.map((snap) => {
          const isOpen = expandedId === snap.id;
          const isConf = confirmId === snap.id;
          const diff = diffById[snap.id];
          return (
            <article key={snap.id} className="qp-panel qp-history-tl-item" data-testid={`version-snap-${snap.id}`}>
              <span className="qp-history-tl-dot" aria-hidden="true" />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="qp-body qp-mono font-semibold">{formatTime(snap.createdAt, locale)}</span>
                  <span className="qp-body font-medium">{formatReason(snap.reason, locale)}</span>
                  <span className="qp-caption qp-mono">{t(`${snap.bindingCount} 条`, `${snap.bindingCount} keys`)}</span>
                  {diff && diff.totalChanges > 0 ? (
                    <>
                      {diff.added.length > 0 ? <QuietBadge tone="ready">{t(`+${diff.added.length} 新增`, `+${diff.added.length} add`)}</QuietBadge> : null}
                      {diff.removed.length > 0 ? <QuietBadge tone="danger">{t(`-${diff.removed.length} 删除`, `-${diff.removed.length} del`)}</QuietBadge> : null}
                      {diff.updated.length > 0 ? <QuietBadge tone="warning">{t(`~${diff.updated.length} 修改`, `~${diff.updated.length} mod`)}</QuietBadge> : null}
                    </>
                  ) : diff && diff.totalChanges === 0 ? (
                    <QuietBadge tone="neutral">{t("与当前一致", "Matches current")}</QuietBadge>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <QuietButton size="sm" variant="ghost" onClick={() => void handleToggleDiff(snap.id)}>
                    {isOpen ? t("收起明细", "Hide diff") : t("展开明细", "Show diff")}
                  </QuietButton>
                  {isConf ? (
                    <>
                      <QuietButton size="sm" variant="primary" loading={restoringId === snap.id} disabled={Boolean(restoringId)} onClick={() => void handleRestore(snap.id)}>
                        {t("确认恢复（先备份）", "Confirm (backup first)")}
                      </QuietButton>
                      <QuietButton size="sm" variant="ghost" disabled={Boolean(restoringId)} onClick={() => setConfirmId(null)}>
                        {t("取消", "Cancel")}
                      </QuietButton>
                    </>
                  ) : onRestoreSnapshotToApp ? (
                    <QuietButton size="sm" variant="secondary" icon={<RotateCcw size={12} />} disabled={Boolean(restoringId)} onClick={() => setConfirmId(snap.id)}>
                      {t("恢复到此时", "Restore")}
                    </QuietButton>
                  ) : null}
                </div>
              </div>

              {isOpen ? (
                <div className="qp-subpanel-inset mt-2.5 flex flex-col gap-1.5 text-xs">
                  {diff === undefined ? (
                    <span className="qp-caption">{t("正在计算差异...", "Computing diff...")}</span>
                  ) : diff === null ? (
                    <span className="qp-caption">{t("无法计算该快照的差异明细", "Unable to compute diff for this snapshot")}</span>
                  ) : diff.totalChanges === 0 ? (
                    <span className="qp-caption">{t("快照内容与当前软件完全一致", "Snapshot matches the current app")}</span>
                  ) : (
                    <>
                      {[...diff.added, ...diff.updated, ...diff.removed].slice(0, 40).map((d) => (
                        <div key={`${d.kind}-${d.layerKey}-${d.code}`} className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[var(--qp-border-subtle)] pt-1 first:border-t-0 first:pt-0">
                          <div className="flex items-center gap-1.5">
                            <QuietBadge tone={d.kind === "added" ? "ready" : d.kind === "removed" ? "danger" : "warning"}>
                              {d.kind === "added" ? "+" : d.kind === "removed" ? "-" : "~"}
                            </QuietBadge>
                            <span className="qp-mono">{d.shortcutLabel}</span>
                          </div>
                          <span className="qp-caption">
                            {d.kind === "added" ? (d.afterAction ?? "") : d.kind === "removed" ? (d.beforeAction ?? "") : `${d.beforeAction ?? ""} → ${d.afterAction ?? ""}`}
                          </span>
                        </div>
                      ))}
                      {diff.totalChanges > 40 ? <span className="qp-caption">{t(`其余 ${diff.totalChanges - 40} 项已省略`, `${diff.totalChanges - 40} more omitted`)}</span> : null}
                    </>
                  )}
                </div>
              ) : null}
            </article>
          );
        })}

        {importRecord ? (
          <article className="qp-panel qp-history-tl-item" data-testid="version-store-baseline">
            <span className="qp-history-tl-dot qp-history-tl-dot-warn" aria-hidden="true" />
            <div className="flex flex-wrap items-center gap-2">
              <span className="qp-body qp-mono font-semibold">{formatTime(importRecord.importedAt, locale)}</span>
              <span className="qp-body font-medium">
                {t(`商店导入（rev ${importRecord.revision}${importRecord.appVersion ? ` · v${importRecord.appVersion}` : ""}）`,
                  `Store import (rev ${importRecord.revision}${importRecord.appVersion ? ` · v${importRecord.appVersion}` : ""})`)}
              </span>
              <QuietBadge tone="neutral">{t(`导入时 ${importRecord.bindingCount} 条`, `${importRecord.bindingCount} keys at import`)}</QuietBadge>
              {updateCheck.status === "up-to-date" ? <QuietBadge tone="ready">{t("与缓存索引一致", "Matches cached index")}</QuietBadge> : null}
            </div>
          </article>
        ) : null}
      </div>
    </div>
  );
}
