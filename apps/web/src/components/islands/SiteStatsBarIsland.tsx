import { useEffect, useState } from "react";
import type { ResolvedLocale } from "@mamekeynote/core";
import { Download, Search } from "lucide-react";
import {
  fetchDownloadStats,
  fetchServerWebUsageStats,
  getLocalWebUsageStats,
  mergeWebUsageStats,
  WEB_STATS_UPDATED_EVENT,
  type DownloadStatsSummary,
  type WebUsageStats,
} from "../../lib/webStats.js";

export interface SiteStatsBarIslandProps {
  readonly locale: ResolvedLocale;
}

export function SiteStatsBarIsland({ locale }: SiteStatsBarIslandProps) {
  const isEn = locale === "en";
  const [downloads, setDownloads] = useState<DownloadStatsSummary | null>(null);
  const [serverUsage, setServerUsage] = useState<WebUsageStats | null>(null);
  const [localUsage, setLocalUsage] = useState<WebUsageStats>(() => ({
    totalSearches: 0,
    appClicks: {},
  }));

  useEffect(() => {
    setLocalUsage(getLocalWebUsageStats());
    const controller = new AbortController();
    void fetchDownloadStats(controller.signal).then((d) => {
      if (d) setDownloads(d);
    });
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

  const merged = mergeWebUsageStats(serverUsage, localUsage);
  const fmt = (n: number) => n.toLocaleString(isEn ? "en-US" : "zh-CN");

  if (!downloads && merged.totalSearches <= 0) {
    return null;
  }

  return (
    <div
      className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs"
      style={{ color: "var(--qp-text-secondary)" }}
      data-testid="site-stats-bar"
    >
      {downloads ? (
        <span
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5"
          style={{
            borderColor: "var(--qp-border-subtle)",
            backgroundColor: "var(--qp-bg-panel)",
          }}
          data-testid="site-stats-downloads"
        >
          <Download className="h-3 w-3" style={{ color: "var(--qp-accent-default)" }} />
          <span>
            {isEn
              ? `${fmt(downloads.total)} desktop downloads`
              : `桌面端累计下载 ${fmt(downloads.total)} 次`}
          </span>
        </span>
      ) : null}

      {merged.totalSearches > 0 ? (
        <span
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5"
          style={{
            borderColor: "var(--qp-border-subtle)",
            backgroundColor: "var(--qp-bg-panel)",
          }}
          data-testid="site-stats-searches"
        >
          <Search className="h-3 w-3" style={{ color: "var(--qp-accent-default)" }} />
          <span>
            {isEn
              ? `${fmt(merged.totalSearches)} searches`
              : `累计搜索 ${fmt(merged.totalSearches)} 次`}
          </span>
        </span>
      ) : null}
    </div>
  );
}
