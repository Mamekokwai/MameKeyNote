import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  normalizeShortcutQuery,
  searchPlatformIndex,
  type PlatformSearchIndex,
} from "../src/lib/shortcutSearch.js";
import { resolveLocalizedText } from "../src/lib/keymapsData.js";

const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const MOCK_INDEX: PlatformSearchIndex = {
  schemaVersion: "1.0",
  generatedAt: "2026-12-27T00:00:00.000Z",
  appCount: 2,
  actionCount: 3,
  apps: [
    {
      id: "photoshop",
      app: "Photoshop",
      appId: "photoshop",
      appVersion: "2024",
      name: "Photoshop 2024",
      nameEn: "Adobe Photoshop 2024",
      category: "design",
      categoryTags: ["design", "video"],
      aliases: ["ps", "adobe photoshop"],
      tags: ["修图", "设计"],
      tagsEn: ["photo", "design"],
      platforms: ["win", "mac"],
      basePlatform: "win",
      entryCount: 66,
      homepage: "https://www.adobe.com/products/photoshop.html",
    },
    {
      id: "blender-4",
      app: "Blender",
      appId: "blender",
      appVersion: "4.x",
      name: "Blender 4",
      nameEn: "Blender 4",
      category: "3d-cad",
      categoryTags: ["3d-cad", "video", "design"],
      aliases: ["bl"],
      tags: ["建模", "三维"],
      tagsEn: ["3d", "modeling"],
      platforms: ["win", "mac", "linux"],
      basePlatform: "win",
      entryCount: 61,
      homepage: "https://www.blender.org/",
    },
  ],
  actions: [
    {
      a: "photoshop",
      m: ["Ctrl", "Shift"],
      c: "KeyI",
      az: "反选",
      ae: "Select Inverse",
      sz: "反选",
      se: "Invert",
      nz: "反转当前选区",
      ne: "Invert current selection",
      cz: "选择",
      ce: "Select",
      me: 1,
    },
    {
      a: "photoshop",
      m: ["Ctrl", "Shift"],
      c: "KeyS",
      az: "另存为",
      ae: "Save As",
      sz: "另存",
      se: "Save As",
      nz: "保存为新文件",
      ne: "Save as a new file",
      cz: "文件",
      ce: "File",
      me: 1,
    },
    {
      a: "blender-4",
      m: ["Shift"],
      c: "KeyA",
      az: "添加物体",
      ae: "Add Object",
      sz: "添加",
      se: "Add",
      nz: "打开添加菜单",
      ne: "Open Add menu",
      cz: "建模",
      ce: "Modeling",
      me: 0,
    },
  ],
  combos: {
    "ctrl+shift+i": [0],
    "shift+meta+i": [0],
    "ctrl+shift+s": [1],
    "shift+meta+s": [1],
    "shift+a": [2],
  },
};

describe("apps/web shortcut knowledge platform search & i18n fallback", () => {
  it("normalizes varied shortcut queries into canonical combo keys", () => {
    expect(normalizeShortcutQuery("Ctrl + C")).toBe("ctrl+c");
    expect(normalizeShortcutQuery("ctrl c")).toBe("ctrl+c");
    expect(normalizeShortcutQuery("CONTROL+Shift+S")).toBe("ctrl+shift+s");
    expect(normalizeShortcutQuery("⌘ + Shift + S")).toBe("shift+meta+s");
    expect(normalizeShortcutQuery("⌘C")).toBe("meta+c");
    expect(normalizeShortcutQuery("Alt Tab")).toBe("alt+tab");
    expect(normalizeShortcutQuery("Photoshop 反选")).toBeNull();
  });

  it("searches across app index, combo index, and multi-word action index (including pinyin)", () => {
    const comboRes = searchPlatformIndex(MOCK_INDEX, "Ctrl + Shift + S", "zh");
    expect(comboRes.normalizedCombo).toBe("ctrl+shift+s");
    expect(comboRes.comboMatches).toHaveLength(1);
    expect(comboRes.comboMatches[0]?.action.az).toBe("另存为");

    const multiWordRes = searchPlatformIndex(MOCK_INDEX, "Photoshop 反选", "zh");
    expect(multiWordRes.actionMatches).toHaveLength(1);
    expect(multiWordRes.actionMatches[0]?.app.id).toBe("photoshop");
    expect(multiWordRes.actionMatches[0]?.action.c).toBe("KeyI");

    const pinyinRes = searchPlatformIndex(MOCK_INDEX, "fanxuan", "zh");
    expect(pinyinRes.actionMatches.some((m) => m.action.az === "反选")).toBe(true);

    const aliasRes = searchPlatformIndex(MOCK_INDEX, "ps", "zh");
    expect(aliasRes.apps[0]?.id).toBe("photoshop");
  });

  it("applies explicit bilingual fallback without dropping entries", () => {
    expect(resolveLocalizedText("反选", "Invert", "zh")).toEqual({
      text: "反选",
      isFallback: false,
    });
    expect(resolveLocalizedText("反选", "Invert", "en")).toEqual({
      text: "Invert",
      isFallback: false,
    });
    expect(resolveLocalizedText("反选", "", "en")).toEqual({
      text: "反选",
      isFallback: true,
    });
    expect(resolveLocalizedText("", "Invert", "zh")).toEqual({
      text: "Invert",
      isFallback: true,
    });
  });

  it("keeps /keymaps/ strictly isolated and builds static SEO HTML when dist exists", () => {
    const distDir = path.join(WEB_ROOT, "dist");
    if (!fs.existsSync(distDir)) return;

    // 1. /keymaps/ 绝不能被 Astro 路由占用
    expect(fs.existsSync(path.join(distDir, "keymaps"))).toBe(false);

    // 2. 详情页仅生成活跃索引中的软件（不存在未收录目录）
    expect(fs.existsSync(path.join(distDir, "apps/__nonexistent-archived-app__"))).toBe(false);

    // 3. 详情页在无 JS 状态下必须直接包含静态快捷键表与 SEO 元信息
    const blenderHtml = fs.readFileSync(
      path.join(distDir, "apps/blender-4/index.html"),
      "utf8",
    );
    expect(blenderHtml).toContain("<table");
    expect(blenderHtml).toContain('hreflang="zh-CN"');
    expect(blenderHtml).toContain('hreflang="en"');
    expect(blenderHtml).toContain("application/ld+json");

    // 4. 编辑器、文档、桌面端、Obsidian 插件页、社群弹窗与赞赏区块回归存在，sitemap-index.xml 存在
    expect(fs.existsSync(path.join(distDir, "editor/index.html"))).toBe(true);
    expect(fs.existsSync(path.join(distDir, "docs/01-getting-started/index.html"))).toBe(true);
    expect(fs.existsSync(path.join(distDir, "desktop/index.html"))).toBe(true);
    expect(fs.existsSync(path.join(distDir, "obsidian/index.html"))).toBe(true);
    expect(fs.existsSync(path.join(distDir, "en/desktop/index.html"))).toBe(true);
    expect(fs.existsSync(path.join(distDir, "en/obsidian/index.html"))).toBe(true);
    expect(fs.existsSync(path.join(distDir, "sitemap-index.xml"))).toBe(true);

    const homeHtml = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
    expect(homeHtml).toContain("wechat-reward.png");
    expect(homeHtml).toContain("mkn-community-modal");
    expect(homeHtml).toContain('href="/desktop/"');
    expect(homeHtml).toContain('href="/obsidian/"');
  });
});
