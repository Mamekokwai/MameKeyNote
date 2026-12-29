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

  it("auto-selects exact primary product over plugin/topic sub-entries on store tie (e.g. obsidian vs obsidian-dataview)", () => {
    const storeEntries: StoreMatchCandidate[] = [
      { id: "obsidian", name: "Obsidian 默认键位", app: "Obsidian" },
      { id: "obsidian-dataview", name: "Obsidian Dataview", app: "Obsidian Dataview" },
      { id: "obsidian-templater", name: "Obsidian Templater", app: "Obsidian Templater" },
    ];
    const rules = buildAppMatchRulesFromLocalAndStore([], storeEntries);
    const res = matchForegroundApp({ processName: "Obsidian.exe" }, rules);
    expect(res.autoSwitch).toBe(true);
    expect(res.status).toBe("matched");
    expect(res.rule?.storeEntryId).toBe("obsidian");
  });

  it("honors user-saved process preferences with highest priority over ambiguous candidates", () => {
    const storeEntries: StoreMatchCandidate[] = [
      { id: "obsidian-dataview", name: "Obsidian Dataview", app: "Obsidian Dataview" },
      { id: "obsidian-templater", name: "Obsidian Templater", app: "Obsidian Templater" },
    ];
    const rules = buildAppMatchRulesFromLocalAndStore([], storeEntries, {
      "obsidian.exe": { source: "store", targetId: "obsidian-templater" },
    });
    const res = matchForegroundApp({ processName: "Obsidian.exe" }, rules);
    expect(res.autoSwitch).toBe(true);
    expect(res.status).toBe("matched");
    expect(res.rule?.storeEntryId).toBe("obsidian-templater");
  });

  it("matches unified Affinity Studio (Affinity.exe) without colliding with legacy Affinity Photo/Designer/Publisher", () => {
    const storeEntries: StoreMatchCandidate[] = [
      { id: "affinity", name: "Affinity", app: "Affinity" },
      { id: "affinity-designer", name: "Affinity Designer 2", app: "Affinity Designer 2" },
      { id: "affinity-photo", name: "Affinity Photo 2", app: "Affinity Photo 2" },
    ];
    const rules = buildAppMatchRulesFromLocalAndStore([], storeEntries);
    const unified = matchForegroundApp({ processName: "Affinity.exe" }, rules);
    expect(unified.autoSwitch).toBe(true);
    expect(unified.rule?.storeEntryId).toBe("affinity");

    const designer = matchForegroundApp({ processName: "Designer.exe" }, rules);
    expect(designer.autoSwitch).toBe(true);
    expect(designer.rule?.storeEntryId).toBe("affinity-designer");
  });

  it("auto-matches SolidWorks for SLDWORKS.exe and solidwork.exe via prefix-root tie-breaking and hyphenated local names", () => {
    const storeEntries: StoreMatchCandidate[] = [
      { id: "solidworks", name: "SolidWorks", app: "SolidWorks" },
      { id: "solidworks-drawings", name: "SolidWorks Drawings", app: "SolidWorks Drawings" },
      { id: "solidworks-pdm", name: "SolidWorks PDM", app: "SolidWorks PDM" },
    ];
    const storeOnlyRules = buildAppMatchRulesFromLocalAndStore([], storeEntries);
    const sld = matchForegroundApp({ processName: "SLDWORKS.exe" }, storeOnlyRules);
    expect(sld.autoSwitch).toBe(true);
    expect(sld.rule?.storeEntryId).toBe("solidworks");

    const swExe = matchForegroundApp({ processName: "solidwork.exe" }, storeOnlyRules);
    expect(swExe.autoSwitch).toBe(true);
    expect(swExe.rule?.storeEntryId).toBe("solidworks");

    const localRules = buildAppMatchRulesFromLocalAndStore(
      [{ fileName: "Solid-Works.json", app: "Solid-Works" }],
      storeEntries,
    );
    const localHit = matchForegroundApp({ processName: "solidwork.exe" }, localRules);
    expect(localHit.autoSwitch).toBe(true);
    expect(localHit.source).toBe("local");
    expect(localHit.rule?.fileName).toBe("Solid-Works.json");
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

  it("matches WeChat 4.x (Weixin.exe) and 3.x (WeChat.exe) without colliding with WeCom (WXWork.exe)", () => {
    const storeEntries: StoreMatchCandidate[] = [
      {
        id: "wechat",
        name: "微信 4.2.1.11 默认键位",
        nameEn: "WeChat 4.2.1.11 Default",
        app: "微信",
        aliases: [],
      },
      {
        id: "wecom",
        name: "企业微信 默认键位",
        nameEn: "WeCom Desktop Default",
        app: "企业微信",
        aliases: ["WeCom", "企业微信"],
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

    const wecom = matchForegroundApp({ processName: "WXWork.exe" }, rules);
    expect(wecom.autoSwitch).toBe(true);
    expect(wecom.rule?.storeEntryId).toBe("wecom");
  });

  it("overrides builtin inference when store entry explicitly specifies matchProcesses", () => {
    const rules = buildAppMatchRulesFromLocalAndStore(
      [],
      [
        {
          id: "wecom",
          name: "企业微信 默认键位",
          nameEn: "WeCom Desktop Default",
          app: "企业微信",
          matchProcesses: ["WXWork.exe"],
        },
        {
          id: "wechat",
          name: "微信",
          nameEn: "WeChat",
          app: "微信",
        },
      ],
    );
    const wecomRule = rules.find((r) => r.storeEntryId === "wecom");
    expect(wecomRule?.processNames).toEqual(["wxwork.exe"]);
    const wx = matchForegroundApp({ processName: "Weixin.exe" }, rules);
    expect(wx.autoSwitch).toBe(true);
    expect(wx.rule?.storeEntryId).toBe("wechat");
  });

  it("prevents known derivative and short-token collisions across store entries", () => {
    const storeEntries: StoreMatchCandidate[] = [
      { id: "illustrator", name: "Illustrator 2024", nameEn: "Adobe Illustrator 2024", app: "Illustrator 2024", aliases: ["AI"] },
      { id: "cursor", name: "Cursor AI 编辑器默认键位", nameEn: "Cursor AI", app: "Cursor" },
      { id: "windsurf", name: "Windsurf AI 编辑器默认键位", nameEn: "Windsurf", app: "Windsurf" },
      { id: "mem-ai", name: "Mem", nameEn: "Mem", app: "Mem" },
      { id: "ableton-live", name: "Ableton Live 12", nameEn: "Ableton Live 12", app: "Ableton Live" },
      { id: "bilibili", name: "哔哩哔哩 Windows 客户端默认键位", nameEn: "Bilibili Windows App Defaults", app: "哔哩哔哩" },
      { id: "bilibili-live-studio", name: "哔哩哔哩直播姬 默认键位", nameEn: "Bilibili Live Studio Default", app: "哔哩哔哩直播姬" },
      { id: "visual-studio", name: "Visual Studio 默认键位", nameEn: "Visual Studio Default", app: "Visual Studio" },
      { id: "vscode", name: "VS Code", nameEn: "Visual Studio Code Default", app: "VS Code" },
      { id: "windows-terminal", name: "Windows Terminal 默认键位", nameEn: "Windows Terminal Default", app: "Windows Terminal" },
      { id: "warp", name: "Warp Terminal Default", nameEn: "Warp Terminal Default", app: "Warp" },
      { id: "tmux", name: "tmux", nameEn: "Terminal Multiplexer", app: "tmux" },
      { id: "photoshop", name: "Photoshop 2024 默认键位", nameEn: "Adobe Photoshop 2024 Default", app: "Photoshop 2024", aliases: ["PS"] },
      { id: "photopea", name: "Photopea", nameEn: "Photopea", app: "Photopea", aliases: ["网页版PS"] },
      { id: "figma", name: "Figma", nameEn: "Figma", app: "Figma" },
      { id: "figjam", name: "Figma FigJam", nameEn: "Figma FigJam", app: "FigJam" },
      { id: "notion", name: "Notion", nameEn: "Notion", app: "Notion" },
      { id: "notion-calendar", name: "Notion Calendar", nameEn: "Notion Calendar", app: "Notion Calendar" },
      { id: "obsidian", name: "Obsidian", nameEn: "Obsidian", app: "Obsidian" },
      { id: "obsidian-canvas", name: "Obsidian Canvas", nameEn: "Obsidian Canvas", app: "Obsidian Canvas" },
      { id: "excel", name: "Microsoft Excel", nameEn: "Microsoft Excel", app: "Microsoft Excel", aliases: ["WPS表格"] },
      { id: "wps-office", name: "WPS Office 默认键位", nameEn: "WPS Office Default", app: "WPS Office" },
      { id: "feishu", name: "飞书", nameEn: "Feishu", app: "飞书" },
      { id: "feishu-docs", name: "飞书文档", nameEn: "Feishu Docs", app: "飞书文档" },
    ];
    const rules = buildAppMatchRulesFromLocalAndStore([], storeEntries);
    expect(matchForegroundApp({ processName: "illustrator.exe" }, rules).rule?.storeEntryId).toBe("illustrator");
    expect(matchForegroundApp({ processName: "ableton live 12 suite.exe" }, rules).rule?.storeEntryId).toBe("ableton-live");
    expect(matchForegroundApp({ processName: "bilibili.exe" }, rules).rule?.storeEntryId).toBe("bilibili");
    expect(matchForegroundApp({ processName: "devenv.exe" }, rules).rule?.storeEntryId).toBe("visual-studio");
    expect(matchForegroundApp({ processName: "windowsterminal.exe" }, rules).rule?.storeEntryId).toBe("windows-terminal");
    expect(matchForegroundApp({ processName: "photoshop.exe" }, rules).rule?.storeEntryId).toBe("photoshop");
    expect(matchForegroundApp({ processName: "figma.exe" }, rules).rule?.storeEntryId).toBe("figma");
    expect(matchForegroundApp({ processName: "notion.exe" }, rules).rule?.storeEntryId).toBe("notion");
    expect(matchForegroundApp({ processName: "obsidian.exe" }, rules).rule?.storeEntryId).toBe("obsidian");
    expect(matchForegroundApp({ processName: "wps.exe" }, rules).rule?.storeEntryId).toBe("wps-office");
    expect(matchForegroundApp({ processName: "feishu.exe" }, rules).rule?.storeEntryId).toBe("feishu");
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

  it("auto-derives exe for user-created local keymaps and always prioritizes them over store entries", () => {
    const localCandidates = [
      { fileName: "SolidCraft.json", app: "SolidCraft" },
      { fileName: "测试.json", app: "测试" },
      { fileName: "Adobe.json", app: "Adobe" },
    ];
    const storeEntries: StoreMatchCandidate[] = [
      {
        id: "solidcraft",
        name: "SolidCraft 默认键位",
        nameEn: "SolidCraft Default",
        app: "SolidCraft",
        matchProcesses: ["SolidCraft.exe"],
      },
    ];

    const rules = buildAppMatchRulesFromLocalAndStore(
      localCandidates,
      storeEntries,
    );

    // User-created SolidCraft auto-matches SolidCraft.exe and beats store entry
    const hit = matchForegroundApp({ processName: "SolidCraft.exe" }, rules);
    expect(hit.autoSwitch).toBe(true);
    expect(hit.source).toBe("local");
    expect(hit.rule?.fileName).toBe("SolidCraft.json");

    // Chinese-only / vendor-only local names do not generate bogus exe rules
    expect(rules.some((r) => r.fileName === "测试.json")).toBe(false);
    expect(rules.some((r) => r.fileName === "Adobe.json")).toBe(false);
  });
});
