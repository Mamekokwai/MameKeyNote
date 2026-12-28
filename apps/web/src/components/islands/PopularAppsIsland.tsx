import { useEffect, useMemo, useState } from "react";
import type { ResolvedLocale } from "@mamekeynote/core";
import { Flame } from "lucide-react";
import {
  fetchServerWebUsageStats,
  getLocalWebUsageStats,
  mergeWebUsageStats,
  rankAppsByPopularity,
  recordWebAppClick,
  WEB_STATS_UPDATED_EVENT,
  type WebUsageStats,
} from "../../lib/webStats.js";

export interface PopularAppCardItem {
  readonly id: string;
  readonly name: string;
  readonly nameEn: string;
  readonly appVersion: string;
  readonly platforms: readonly string[];
  readonly entryCount: number;
}

export interface PopularAppsIslandProps {
  readonly locale: ResolvedLocale;
  readonly apps: readonly PopularAppCardItem[];
  readonly limit?: number;
}

export function PopularAppsIsland({
  locale,
  apps,
  limit = 12,
}: PopularAppsIslandProps) {
  const isEn = locale === "en";
  const [serverUsage, setServerUsage] = useState<WebUsageStats | null>(null);
  const [localUsage, setLocalUsage] = useState<WebUsageStats>(() => ({
    totalSearches: 0,
    appClicks: {},
  }));

  useEffect(() => {
    setLocalUsage(getLocalWebUsageStats());
    const controller = new AbortController();
    void fetchServerWebUsageStats(controller.signal).then((u) => {
      if (u) setServerUsage(u);
    });
    const onUpdated = () => setLocalUsage(getLocalWebUsageStats());
    window.addEventListener(WEB_STATS_UPDATED_EVENT, onUpdated);
    return () => {
      controller.abort();
      window.removeEventListener(WEB_STATS_UPDATED_EVENT, onUpdated);
    };
  }, []);

  const merged = useMemo(
    () => mergeWebUsageStats(serverUsage, localUsage),
    [serverUsage, localUsage],
  );

  const rankedTop = useMemo(
    () => rankAppsByPopularity(apps, merged.appClicks).slice(0, limit),
    [apps, merged.appClicks, limit],
  );

  const appHref = (id: string) => (isEn ? `/en/apps/${id}/` : `/apps/${id}/`);

  return (
    <div
      className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
      data-testid="popular-apps-grid"
    >
      {rankedTop.map((app) => {
        const clicks = merged.appClicks[app.id] ?? 0;
        return (
          <a
            key={app.id}
            href={appHref(app.id)}
            onClick={() => recordWebAppClick(app.id)}
            className="mkn-web-card flex min-w-0 flex-col justify-between gap-2 rounded-lg border p-4 no-underline"
            style={{
              borderColor: "var(--qp-border-subtle)",
              backgroundColor: "var(--qp-bg-panel)",
              color: "var(--qp-text-primary)",
            }}
          >
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-sm font-semibold">
                  {isEn ? app.nameEn : app.name}
                </span>
                <span
                  className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px]"
                  style={{
                    backgroundColor: "var(--qp-bg-subpanel)",
                    color: "var(--qp-text-secondary)",
                  }}
                >
                  {app.entryCount}
                </span>
              </div>
              <div
                className="mt-1 flex items-center justify-between gap-2 text-xs"
                style={{ color: "var(--qp-text-secondary)" }}
              >
                <span className="truncate">
                  {app.appVersion} ·{" "}
                  {app.platforms.map((p) => p.toUpperCase()).join(" / ")}
                </span>
                {clicks > 0 ? (
                  <span
                    className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[10.5px]"
                    style={{ color: "var(--qp-accent-default)" }}
                    title={
                      isEn ? `${clicks} clicks` : `点击热度 ${clicks}`
                    }
                  >
                    <Flame className="h-3 w-3" aria-hidden="true" />
                    <span>{clicks}</span>
                  </span>
                ) : null}
              </div>
            </div>
          </a>
        );
      })}
    </div>
  );
}
