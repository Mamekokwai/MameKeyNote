import { describe, expect, it } from "vitest";
import {
  buildAppMatchRulesFromLocalAndStore,
  matchForegroundApp,
  type AppMatchRule,
  type StoreMatchCandidate,
} from "../src/index.js";

const ADOBE_RULES: readonly AppMatchRule[] = [
  {
    appId: "adobe.photoshop",
    name: "Adobe Photoshop",
    source: "store",
    processNames: ["Photoshop.exe"],
    windowTitleAliases: ["Adobe Photoshop"],
    productAliases: ["Photoshop"],
    vendorAliases: ["Adobe"],
    negativeKeywords: ["Premiere", "After Effects", "Creative Cloud"],
  },
  {
    appId: "adobe.premiere",
    name: "Adobe Premiere Pro",
    source: "store",
    processNames: ["Adobe Premiere Pro.exe", "Premiere Pro.exe"],
    windowTitleAliases: ["Adobe Premiere Pro", "Premiere Pro"],
    productAliases: ["Premiere"],
    vendorAliases: ["Adobe"],
    negativeKeywords: ["Photoshop", "After Effects", "Creative Cloud"],
  },
  {
    appId: "adobe.aftereffects",
    name: "Adobe After Effects",
    source: "store",
    processNames: ["AfterFX.exe"],
    windowTitleAliases: ["Adobe After Effects", "After Effects"],
    productAliases: ["After Effects"],
    vendorAliases: ["Adobe"],
    negativeKeywords: ["Photoshop", "Premiere", "Creative Cloud"],
  },
];

describe("Foreground App Matcher (appMatcher)", () => {
  it("auto-switches on exact processName match with confidence 100", () => {
    const res = matchForegroundApp(
      { processName: "C:\\Program Files\\Adobe\\Photoshop.exe" },
      ADOBE_RULES,
    );
    expect(res.matched).toBe(true);
    expect(res.autoSwitch).toBe(true);
    expect(res.status).toBe("matched");
    expect(res.rule?.appId).toBe("adobe.photoshop");
    expect(res.confidence).toBe(100);
    expect(res.evidence[0]?.kind).toBe("process_name");
  });

  it("never matches vendor-only titles like Adobe OKOK, Adobe Creative Cloud, or Adobe", () => {
    for (const title of ["Adobe OKOK", "Adobe Creative Cloud", "Adobe"]) {
      const res = matchForegroundApp(
        { processName: "okok.exe", windowTitle: title },
        ADOBE_RULES,
      );
      expect(res.matched, title).toBe(false);
      expect(res.autoSwitch, title).toBe(false);
      expect(res.status, title).toBe("unmatched");
      expect(res.rule, title).toBeNull();
    }
  });

  it("returns candidate (not autoSwitch) for title-only matches below 85 threshold", () => {
    const ps = matchForegroundApp(
      { windowTitle: "未命名-1 @ 66.7% - Adobe Photoshop 2025" },
      ADOBE_RULES,
    );
    expect(ps.autoSwitch).toBe(false);
    expect(ps.status).toBe("candidate");
    expect(ps.rule?.appId).toBe("adobe.photoshop");
    expect(ps.confidence).toBe(80);

    const pr = matchForegroundApp(
      { windowTitle: "Premiere Pro - Adobe" },
      ADOBE_RULES,
    );
    expect(pr.status).toBe("candidate");
    expect(pr.rule?.appId).toBe("adobe.premiere");

    const ae = matchForegroundApp(
      { windowTitle: "Adobe After Effects" },
      ADOBE_RULES,
    );
    expect(ae.status).toBe("candidate");
    expect(ae.rule?.appId).toBe("adobe.aftereffects");
  });

  it("enforces negative keyword veto even if another signal matches", () => {
    const res = matchForegroundApp(
      {
        processName: "Photoshop.exe",
        windowTitle: "Adobe Premiere Pro - import from Photoshop",
      },
      [ADOBE_RULES[0]!],
    );
    expect(res.matched).toBe(false);
    expect(res.autoSwitch).toBe(false);
    expect(res.status).toBe("unmatched");
  });

  it("refuses auto-switch on ambiguous tie at the same priority", () => {
    const tiedRules: AppMatchRule[] = [
      {
        appId: "local:a",
        name: "App A",
        source: "local",
        processNames: ["shared.exe"],
      },
      {
        appId: "local:b",
        name: "App B",
        source: "local",
        processNames: ["shared.exe"],
      },
    ];
    const res = matchForegroundApp({ processName: "shared.exe" }, tiedRules);
    expect(res.matched).toBe(false);
    expect(res.autoSwitch).toBe(false);
    expect(res.status).toBe("ambiguous");
    expect(res.candidates).toHaveLength(2);
  });

  it("prioritizes local keymap over store entry, and falls back to store when local is absent", () => {
    const storeEntries: StoreMatchCandidate[] = [
      {
        id: "photoshop",
        name: "Photoshop",
        app: "Adobe Photoshop",
      },
      {
        id: "blender",
        name: "Blender",
        app: "Blender 4.x",
      },
    ];

    const rules = buildAppMatchRulesFromLocalAndStore(
      [
        {
          fileName: "MyPhotoshop.json",
          app: "Adobe Photoshop",
        },
      ],
      storeEntries,
    );

    // Local beats store for Photoshop
    const localHit = matchForegroundApp({ processName: "Photoshop.exe" }, rules);
    expect(localHit.autoSwitch).toBe(true);
    expect(localHit.source).toBe("local");
    expect(localHit.rule?.fileName).toBe("MyPhotoshop.json");

    // Store fallback for Blender (not present locally)
    const storeHit = matchForegroundApp({ processName: "blender.exe" }, rules);
    expect(storeHit.autoSwitch).toBe(true);
    expect(storeHit.source).toBe("store");
    expect(storeHit.rule?.storeEntryId).toBe("blender");
  });

  it("matches WeChat 4.x (Weixin.exe) and 3.x (WeChat.exe) from remote store entries", () => {
    const storeEntries: StoreMatchCandidate[] = [
      {
        id: "wechat",
        name: "微信",
        nameEn: "WeChat",
        app: "微信",
        aliases: ["WeChat", "微信"],
      },
    ];
    const rules = buildAppMatchRulesFromLocalAndStore([], storeEntries);

    const v4 = matchForegroundApp({ processName: "Weixin.exe" }, rules);
    expect(v4.autoSwitch).toBe(true);
    expect(v4.source).toBe("store");
    expect(v4.rule?.storeEntryId).toBe("wechat");

    const v3 = matchForegroundApp({ processName: "WeChat.exe" }, rules);
    expect(v3.autoSwitch).toBe(true);
    expect(v3.rule?.storeEntryId).toBe("wechat");
  });

  it("supports dynamic remote store matchProcesses and safe fallback derivation without desktop rebuild", () => {
    const storeEntries: StoreMatchCandidate[] = [
      {
        id: "custom-remote-app",
        name: "远端新软件",
        app: "远端新软件",
        matchProcesses: ["RemoteTool64.exe"],
      },
      {
        id: "alias-exe-app",
        name: "别名进程软件",
        app: "别名进程软件",
        aliases: ["AliasProc.exe"],
      },
      {
        id: "helix-editor",
        name: "Helix",
        nameEn: "Helix",
        app: "Helix",
      },
      {
        id: "adobe-generic",
        name: "Adobe",
        nameEn: "Adobe",
        app: "Adobe",
      },
    ];

    const rules = buildAppMatchRulesFromLocalAndStore([], storeEntries);

    const explicitHit = matchForegroundApp({ processName: "RemoteTool64.exe" }, rules);
    expect(explicitHit.autoSwitch).toBe(true);
    expect(explicitHit.rule?.storeEntryId).toBe("custom-remote-app");

    const aliasExeHit = matchForegroundApp({ processName: "AliasProc.exe" }, rules);
    expect(aliasExeHit.autoSwitch).toBe(true);
    expect(aliasExeHit.rule?.storeEntryId).toBe("alias-exe-app");

    const derivedHit = matchForegroundApp({ processName: "helix.exe" }, rules);
    expect(derivedHit.autoSwitch).toBe(true);
    expect(derivedHit.rule?.storeEntryId).toBe("helix-editor");

    // Vendor-only token must never derive adobe.exe
    const vendorMiss = matchForegroundApp({ processName: "adobe.exe" }, rules);
    expect(vendorMiss.autoSwitch).toBe(false);
  });
});
