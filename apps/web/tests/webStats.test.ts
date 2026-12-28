import { describe, expect, it } from "vitest";
import {
  APP_CLICK_PRIORITY_WEIGHT,
  computeAppRankScore,
  getInitialAppPriority,
  mergeWebUsageStats,
  rankAppsByPopularity,
} from "../src/lib/webStats.js";

describe("webStats initial priority & click-boosted ranking", () => {
  it("ranks mainstream apps higher by initial popularity before any clicks", () => {
    const apps = [
      { id: "obscure-tool", entryCount: 40 },
      { id: "photoshop", entryCount: 60 },
      { id: "vscode", entryCount: 70 },
      { id: "excel", entryCount: 55 },
    ];
    const ranked = rankAppsByPopularity(apps, {});
    expect(ranked.map((a) => a.id)).toEqual([
      "vscode",
      "photoshop",
      "excel",
      "obscure-tool",
    ]);
    expect(getInitialAppPriority("vscode")).toBeGreaterThan(
      getInitialAppPriority("photoshop"),
    );
  });

  it("promotes frequently clicked apps above higher initial-priority apps", () => {
    const apps = [
      { id: "vscode", entryCount: 70 },
      { id: "kicad", entryCount: 45 },
    ];
    // kicad starts at 420, vscode at 1000; 70 clicks * 10 = +700 => 1120 > 1000
    const ranked = rankAppsByPopularity(apps, { kicad: 70, vscode: 0 });
    expect(ranked[0]?.id).toBe("kicad");
    expect(computeAppRankScore("kicad", 70, 45)).toBeGreaterThan(
      computeAppRankScore("vscode", 0, 70),
    );
    expect(APP_CLICK_PRIORITY_WEIGHT).toBe(10);
  });

  it("merges server aggregate stats and local increments cleanly", () => {
    const merged = mergeWebUsageStats(
      { totalSearches: 120, appClicks: { vscode: 30, figma: 10 } },
      { totalSearches: 3, appClicks: { vscode: 2, obsidian: 4 } },
    );
    expect(merged.totalSearches).toBe(123);
    expect(merged.appClicks).toEqual({
      vscode: 32,
      figma: 10,
      obsidian: 4,
    });
  });
});
