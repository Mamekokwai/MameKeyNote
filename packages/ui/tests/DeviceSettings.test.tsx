// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyDeviceSettingsPatch,
  applyGlobalUiTypography,
  applyThemePreferences,
  clampUiFontSize,
  clampUiScale,
  DEFAULT_DEVICE_SETTINGS,
  DEFAULT_KEYCAP_SCALE_PROFILES,
  DEFAULT_THEME_PREFERENCES,
  deriveThemeTokens,
  exportPersonalizationJson,
  formatCssFontStack,
  loadDeviceSettings,
  loadThemePreferences,
  matchPersonalizationPreset,
  normalizeDeviceSettings,
  parsePersonalizationJson,
  PERSONALIZATION_PRESETS,
  resolveExportTheme,
  resolveReferenceAppearanceForApp,
  resolveThemeVariant,
  saveDeviceSettings,
} from "../src/index.js";

function installMemoryLocalStorage(): Map<string, string> {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(window, "localStorage", {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return store;
}

beforeEach(() => {
  installMemoryLocalStorage();
});

afterEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  document.body.className = "";
});

describe("DeviceSettings & Theme auto defaults", () => {
  it("uses v0.3.0 golden defaults (14/10/12 fonts, two-row, auto theme, omitModifierPrefix)", () => {
    expect(DEFAULT_THEME_PREFERENCES.variant).toBe("auto");
    expect(DEFAULT_DEVICE_SETTINGS.fourCharMode).toBe(true);
    expect(DEFAULT_DEVICE_SETTINGS.compactMode).toBe(true);
    expect(DEFAULT_DEVICE_SETTINGS.compactList).toBe(true);
    expect(DEFAULT_DEVICE_SETTINGS.showNotes).toBe(true);
    expect(DEFAULT_DEVICE_SETTINGS.exportScale).toBe(2);
    expect(DEFAULT_DEVICE_SETTINGS.exportTheme).toBe("auto");
    expect(DEFAULT_DEVICE_SETTINGS.keyLabelFont.sizePx).toBe(14);
    expect(DEFAULT_DEVICE_SETTINGS.keyActionFont.sizePx).toBe(10);
    expect(DEFAULT_DEVICE_SETTINGS.listFont.sizePx).toBe(12);
    expect(DEFAULT_DEVICE_SETTINGS.omitModifierPrefix).toBe(true);
    expect(DEFAULT_DEVICE_SETTINGS.keycapRadius).toBe(6);
    expect(DEFAULT_DEVICE_SETTINGS.keyGap).toBe(2);
  });

  it("preserves existing user settings on upgrade without overwriting customized fields", () => {
    // 模拟 0.2.8 老用户已保存的配置（无新字段，但已有旧个性化值）
    const legacySaved = {
      locale: "en",
      dataDir: "MyShortcuts",
      defaultView: "keyboard-only",
      compactMode: false,
      compactList: false,
      listColumns: 4,
      showNotes: false,
      fourCharMode: false,
      showSubLabels: true,
      exportScale: 3,
      exportTheme: "dark",
      keyLabelFont: { family: "Fira Code", sizePx: 11 },
      keyActionFont: { family: "Inter", sizePx: 12 },
      listFont: { family: "Inter", sizePx: 15 },
    };
    window.localStorage.setItem(
      "mamekeynote.device-settings.v1:legacy-vault",
      JSON.stringify(legacySaved),
    );

    const loaded = loadDeviceSettings("legacy-vault");
    // 老用户已保存值原样保留，绝不被新默认值覆盖
    expect(loaded.locale).toBe("en");
    expect(loaded.dataDir).toBe("MyShortcuts");
    expect(loaded.defaultView).toBe("keyboard-only");
    expect(loaded.compactMode).toBe(false);
    expect(loaded.compactList).toBe(false);
    expect(loaded.listColumns).toBe(4);
    expect(loaded.showNotes).toBe(false);
    expect(loaded.fourCharMode).toBe(false);
    expect(loaded.showSubLabels).toBe(true);
    expect(loaded.exportScale).toBe(3);
    expect(loaded.exportTheme).toBe("dark");
    expect(loaded.keyLabelFont).toEqual({ family: "Fira Code", sizePx: 11 });
    expect(loaded.keyActionFont).toEqual({ family: "Inter", sizePx: 12 });
    expect(loaded.listFont).toEqual({ family: "Inter", sizePx: 15 });

    // 仅新增字段回填 v0.3.0 默认值
    expect(loaded.omitModifierPrefix).toBe(true);
    expect(loaded.keycapStyle).toBe("flat");
    expect(loaded.boundKeyStyle).toBe("solid");
    expect(loaded.keycapRadius).toBe(6);
    expect(loaded.keyGap).toBe(2);
    expect(loaded.listItemStyle).toBe("card");
    expect(loaded.showCategoryDot).toBe(true);
    expect(loaded.showLayerCounts).toBe(true);
  });

  it("preserves legacy saved light/dark theme preferences without forcing auto", () => {
    window.localStorage.setItem(
      "mamekeynote.theme.v1",
      JSON.stringify({ variant: "dark", scheme: "catppuccin" }),
    );
    expect(loadThemePreferences()).toEqual({
      variant: "dark",
      scheme: "catppuccin",
    });
    expect(resolveThemeVariant("dark")).toBe("dark");
    expect(resolveThemeVariant("light")).toBe("light");
  });

  it("matches presets and round-trips portable personalization JSON", () => {
    const mechanical = PERSONALIZATION_PRESETS.find((p) => p.id === "mechanical")!;
    const merged = normalizeDeviceSettings({
      ...DEFAULT_DEVICE_SETTINGS,
      ...mechanical.patch,
      keyLabelFont: { family: "JetBrains Mono", sizePx: 13 },
    });
    expect(matchPersonalizationPreset(merged)).toBe("mechanical");

    const json = exportPersonalizationJson(merged);
    const parsed = parsePersonalizationJson(json);
    expect(parsed).not.toBeNull();
    expect(parsed?.keycapStyle).toBe("sculpted");
    expect(parsed?.keyLabelFont).toEqual({ family: "JetBrains Mono", sizePx: 13 });
    expect(parsePersonalizationJson("not-json")).toBeNull();
    expect(parsePersonalizationJson("{}")).toBeNull();

    saveDeviceSettings(merged, "roundtrip");
    expect(loadDeviceSettings("roundtrip").keycapStyle).toBe("sculpted");
  });

  it("resolves auto export theme from host variant or document theme classes", () => {
    expect(resolveExportTheme("dark", "light")).toBe("dark");
    expect(resolveExportTheme("light", "dark")).toBe("light");
    expect(resolveExportTheme("auto", "dark")).toBe("dark");
    document.body.classList.add("theme-dark");
    expect(resolveExportTheme("auto")).toBe("dark");
    document.body.classList.remove("theme-dark");
    document.body.classList.add("theme-light");
    expect(resolveExportTheme("auto")).toBe("light");
  });

  it("quotes Chinese and spaced font names safely in formatCssFontStack", () => {
    expect(formatCssFontStack("微软雅黑", "sans-serif")).toBe('"微软雅黑", sans-serif');
    expect(formatCssFontStack("Microsoft YaHei", "sans-serif")).toBe(
      '"Microsoft YaHei", sans-serif',
    );
    expect(formatCssFontStack("Inter", "sans-serif")).toBe('"Inter", sans-serif');
    expect(formatCssFontStack("思源黑体, sans-serif", "fallback")).toBe(
      '"思源黑体", sans-serif, fallback',
    );
    expect(formatCssFontStack("", "sans-serif")).toBe("sans-serif");
  });

  it("supports Argus Fluent theme tokens, global UI typography scaling, and legacy font migration into keycapGrid", () => {
    const argusLight = deriveThemeTokens("light", "argus");
    const argusDark = deriveThemeTokens("dark", "argus");
    expect(argusLight["--qp-accent-default"]).toBe("#0067c0");
    expect(argusDark["--qp-accent-default"]).toBe("#4cc2ff");

    expect(clampUiFontSize(9)).toBe(11);
    expect(clampUiFontSize(22)).toBe(18);
    expect(clampUiScale(50)).toBe(80);
    expect(clampUiScale(200)).toBe(150);

    const target = document.createElement("div");
    applyGlobalUiTypography(
      {
        uiFontFamily: "仓耳与墨",
        monoFontFamily: "Cascadia Code",
        uiFontSize: 15,
        uiScale: 120,
      },
      target,
    );
    expect(target.style.getPropertyValue("--qp-font-sans")).toContain('"仓耳与墨"');
    expect(target.style.getPropertyValue("--qp-font-mono")).toContain('"Cascadia Code"');
    expect(target.style.getPropertyValue("--qp-ui-scale")).toBe("1.2");

    // 老配置仅存了 keyLabelFont / keyActionFont 时自动迁移到 keycapGrid.elements
    const migrated = normalizeDeviceSettings({
      keyLabelFont: { family: "JetBrains Mono", sizePx: 13 },
      keyActionFont: { family: "微软雅黑", sizePx: 12 },
    });
    expect(migrated.keycapGrid.elements.label.family).toBe("JetBrains Mono");
    expect(migrated.keycapGrid.elements.label.sizePx).toBe(13);
    expect(migrated.keycapGrid.elements.action.family).toBe("微软雅黑");
    expect(migrated.keycapGrid.elements.action.sizePx).toBe(12);
    expect(migrated.keyboardScale).toBe("medium");
  });

  it("preserves custom global UI font and scale across theme and color scheme switches", () => {
    const target = document.createElement("div");
    applyGlobalUiTypography(
      {
        uiFontFamily: "仓耳与墨",
        monoFontFamily: "JetBrains Mono",
        uiFontSize: 16,
        uiScale: 120,
      },
      target,
    );
    const bodyBefore = target.style.getPropertyValue("--qp-font-size-body");

    applyThemePreferences({ variant: "dark", scheme: "catppuccin" }, target);
    expect(target.style.getPropertyValue("--qp-font-sans")).toContain('"仓耳与墨"');
    expect(target.style.getPropertyValue("--qp-font-mono")).toContain('"JetBrains Mono"');
    expect(target.style.getPropertyValue("--qp-font-size-body")).toBe(bodyBefore);
    expect(target.style.getPropertyValue("--qp-ui-scale")).toBe("1.2");

    applyThemePreferences({ variant: "light", scheme: "argus" }, target);
    expect(target.style.getPropertyValue("--qp-font-sans")).toContain('"仓耳与墨"');
    expect(target.style.getPropertyValue("--qp-font-mono")).toContain('"JetBrains Mono"');
    expect(target.style.getPropertyValue("--qp-font-size-body")).toBe(bodyBefore);
  });

  it("resolves global vs per-app Reference Mode appearance overrides cleanly", () => {
    const settings = normalizeDeviceSettings({
      referenceHeaderOpacity: 80,
      referenceContainerOpacity: 60,
      referenceKeycapOpacity: 90,
      referenceShowFrame: true,
      referencePerAppAppearance: {
        "VS Code": {
          globalOpacity: 75,
          headerOpacity: 0,
          containerOpacity: 0,
          keycapOpacity: 85,
          windowScale: 85,
          showFrame: false,
        },
      },
    });

    const vscode = resolveReferenceAppearanceForApp(settings, 94, 100, "VS Code");
    expect(vscode.isPerAppOverride).toBe(true);
    expect(vscode.globalOpacity).toBe(75);
    expect(vscode.headerOpacity).toBe(0);
    expect(vscode.containerOpacity).toBe(0);
    expect(vscode.keycapOpacity).toBe(85);
    expect(vscode.windowScale).toBe(85);
    expect(vscode.showFrame).toBe(false);

    const blender = resolveReferenceAppearanceForApp(settings, 94, 100, "Blender");
    expect(blender.isPerAppOverride).toBe(false);
    expect(blender.globalOpacity).toBe(94);
    expect(blender.headerOpacity).toBe(80);
    expect(blender.containerOpacity).toBe(60);
    expect(blender.windowScale).toBe(100);
  });

  it("maintains independent small/medium/large keycap profiles with non-overlapping defaults", () => {
    // 默认三档字号递增且适配各自 1u 尺寸（44 / 54 / 64px）
    expect(DEFAULT_KEYCAP_SCALE_PROFILES.small.keycapGrid.elements.action.sizePx).toBe(9);
    expect(DEFAULT_KEYCAP_SCALE_PROFILES.medium.keycapGrid.elements.action.sizePx).toBe(11);
    expect(DEFAULT_KEYCAP_SCALE_PROFILES.large.keycapGrid.elements.action.sizePx).toBe(13);

    // 1. 切到小键帽，自定义字体、字号与圆角
    let state = applyDeviceSettingsPatch(DEFAULT_DEVICE_SETTINGS, {
      keyboardScale: "small",
    });
    expect(state.keycapRadius).toBe(5);
    expect(state.keyActionFont.sizePx).toBe(9);

    state = applyDeviceSettingsPatch(state, {
      keyLabelFont: { family: "JetBrains Mono", sizePx: 11 },
      keyActionFont: { family: "微软雅黑", sizePx: 10 },
      keycapRadius: 4,
      keycapGrid: {
        ...state.keycapGrid,
        elements: {
          ...state.keycapGrid.elements,
          action: { family: "微软雅黑", weight: 600, sizePx: 10 },
        },
      },
    });

    // 2. 切到大键帽，自动加载大键帽默认配置（互不污染）
    state = applyDeviceSettingsPatch(state, { keyboardScale: "large" });
    expect(state.keycapRadius).toBe(8);
    expect(state.keyGap).toBe(3);
    expect(state.keyActionFont.sizePx).toBe(13);
    expect(state.keyLabelFont.family).toBe("");

    // 3. 在大键帽下单独改动间距，再切回小键帽，应完整恢复小键帽之前保存的配置
    state = applyDeviceSettingsPatch(state, { keyGap: 4 });
    state = applyDeviceSettingsPatch(state, { keyboardScale: "small" });
    expect(state.keyLabelFont).toEqual({ family: "JetBrains Mono", sizePx: 11 });
    expect(state.keyActionFont).toEqual({ family: "微软雅黑", sizePx: 10 });
    expect(state.keycapRadius).toBe(4);
    expect(state.keycapGrid.elements.action.sizePx).toBe(10);

    // 4. 持久化后重新加载仍完整保留三套档案
    saveDeviceSettings(state, "profiles-test");
    const reloaded = loadDeviceSettings("profiles-test");
    expect(reloaded.keycapProfiles.small.keycapRadius).toBe(4);
    expect(reloaded.keycapProfiles.large.keyGap).toBe(4);
    expect(reloaded.keycapProfiles.medium.keycapGrid.elements.action.sizePx).toBe(11);
    expect(reloaded.keycapProfiles.medium.keyActionFont.sizePx).toBe(10);
  });
});
