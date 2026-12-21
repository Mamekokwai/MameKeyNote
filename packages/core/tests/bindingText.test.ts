import { describe, expect, it } from "vitest";
import {
  applyBindingLocalePatch,
  createEmptyKeymap,
  formatShortLabelLines,
  GlobalSearchIndex,
  mergeStoreKeymap,
  resolveBaseFieldLocale,
  resolveBindingDisplayAction,
  resolveBindingFullAction,
  resolveBindingNote,
  resolveCategoryLabel,
  resolveKeycapActionLines,
  searchBindings,
  searchGlobalBindings,
  validateKeymap,
  validateShortLabelInput,
  type Binding,
  type Keymap,
  type Storage,
} from "../src/index.js";

describe("Binding.i18n fallback & resolution rules", () => {
  it("follows short -> i18n[locale].action -> base action fallback order", () => {
    const fullBilingual: Binding = {
      mods: [],
      code: "F5",
      action: "启动/继续调试",
      note: "基础说明",
      category: "调试",
      i18n: {
        zh: {
          action: "启动或继续调试",
          short: "启动调试",
          note: "中文调试说明",
        },
        en: {
          action: "Start or Continue Debugging",
          short: "Debug Run",
          note: "English debug note",
        },
      },
    };

    expect(resolveBindingDisplayAction(fullBilingual, "zh", true)).toBe("启动调试");
    expect(resolveBindingDisplayAction(fullBilingual, "zh", false)).toBe("启动或继续调试");
    expect(resolveBindingDisplayAction(fullBilingual, "en", true)).toBe("Debug Run");
    expect(resolveBindingDisplayAction(fullBilingual, "en", false)).toBe(
      "Start or Continue Debugging",
    );

    const onlyLocaleAction: Binding = {
      mods: [],
      code: "F2",
      action: "重命名符号",
      note: "",
      category: "重构",
      i18n: {
        en: { action: "Rename Symbol" },
      },
    };
    expect(resolveBindingDisplayAction(onlyLocaleAction, "en", true)).toBe("Rename Symbol");
    expect(resolveBindingDisplayAction(onlyLocaleAction, "zh", true)).toBe("重命名符号");

    // 旧数据无 i18n，零迁移直接回退基础字段
    const legacy: Binding = {
      mods: ["Ctrl"],
      code: "KeyS",
      action: "保存文件",
      note: "保存当前文档",
      category: "文件",
    };
    expect(resolveBindingDisplayAction(legacy, "zh", true)).toBe("保存文件");
    expect(resolveBindingDisplayAction(legacy, "en", true)).toBe("保存文件");
    expect(resolveBindingFullAction(legacy, "en")).toBe("保存文件");
  });

  it("resolves note field-by-field: short-only keeps note, explicit empty hides it", () => {
    const shortOnly: Binding = {
      mods: [],
      code: "F5",
      action: "启动/继续调试",
      note: "原有中文说明",
      category: "调试",
      i18n: {
        zh: { short: "启动调试" },
      },
    };
    // 只填了 zh.short，zh.note 为 undefined -> 继续显示同语言/未知语种的基础 note
    expect(resolveBindingNote(shortOnly, "zh", { defaultLocale: "zh" })).toBe("原有中文说明");
    expect(resolveBindingNote(shortOnly, "zh", {})).toBe("原有中文说明");

    // 显式写入 note: "" -> 留空不回退基础 note
    const explicitEmptyNote: Binding = {
      ...shortOnly,
      i18n: {
        zh: { short: "启动调试", note: "" },
      },
    };
    expect(resolveBindingNote(explicitEmptyNote, "zh", { defaultLocale: "zh" })).toBe("");

    // 基础字段确定为中文时，英文界面不泄漏中文说明；基础字段语种不明时继续显示
    expect(resolveBindingNote(shortOnly, "en", { defaultLocale: "zh" })).toBe("");
    expect(resolveBindingNote(shortOnly, "en", {})).toBe("原有中文说明");
  });

  it("resolves category labels from categoryLabels -> builtin dict -> raw key", () => {
    const customLabels = { 导航: { en: "Go To" }, 我的组: { en: "My Group" } };
    expect(resolveCategoryLabel("导航", "en", customLabels)).toBe("Go To");
    expect(resolveCategoryLabel("导航", "en")).toBe("Navigation");
    expect(resolveCategoryLabel("我的组", "en", customLabels)).toBe("My Group");
    expect(resolveCategoryLabel("未知分组", "en")).toBe("未知分组");
  });
});

describe("defaultLocale & base field protection on edit", () => {
  it("writes defaultLocale on createEmptyKeymap and protects base fields strictly", () => {
    const km = createEmptyKeymap("Demo", "ansi-87", "zh");
    expect(km.defaultLocale).toBe("zh");
    expect(validateKeymap(km).defaultLocale).toBe("zh");

    // 场景 1：中文旧文件（明确 defaultLocale: "zh"）在中文界面改名 -> 基础字段同步更新
    const zhLegacy: Keymap = {
      version: 1,
      app: "Demo",
      layout: "ansi-87",
      defaultLocale: "zh",
      bindings: [
        { mods: [], code: "F2", action: "重命名符号", note: "重命名变量", category: "重构" },
      ],
    };
    const renamedInZh = applyBindingLocalePatch(
      zhLegacy,
      zhLegacy.bindings[0],
      [],
      "F2",
      { locale: "zh", action: "重命名", short: "重命名" },
    );
    expect(renamedInZh.action).toBe("重命名");
    expect(renamedInZh.note).toBe("重命名变量");
    expect(renamedInZh.i18n?.zh?.action).toBe("重命名");
    expect(renamedInZh.i18n?.zh?.short).toBe("重命名");
    expect(renamedInZh.i18n?.zh?.note).toBeUndefined();

    // 场景 2：在英文界面编辑该中文文件 -> 中文基础字段保持不变
    const editedInEn = applyBindingLocalePatch(
      zhLegacy,
      renamedInZh,
      [],
      "F2",
      { locale: "en", action: "Rename Symbol", short: "Rename", note: "Rename across workspace" },
    );
    expect(editedInEn.action).toBe("重命名");
    expect(editedInEn.note).toBe("重命名变量");
    expect(editedInEn.i18n?.en).toEqual({
      action: "Rename Symbol",
      short: "Rename",
      note: "Rename across workspace",
    });

    // 场景 3：无 defaultLocale 的旧文件（语言不明）在英文界面编辑 -> 中文基础字段必须保留原值
    const unknownLegacy: Keymap = {
      version: 1,
      app: "Legacy",
      layout: "ansi-87",
      bindings: [
        { mods: [], code: "KeyS", action: "保存工程", note: "保存", category: "文件" },
      ],
    };
    expect(resolveBaseFieldLocale(unknownLegacy, unknownLegacy.bindings[0]!)).toBeNull();
    const afterEnEdit = applyBindingLocalePatch(
      unknownLegacy,
      unknownLegacy.bindings[0],
      [],
      "KeyS",
      { locale: "en", action: "Save Project", short: "Save", note: "Save file" },
    );
    expect(afterEnEdit.action).toBe("保存工程");
    expect(afterEnEdit.note).toBe("保存");
    expect(afterEnEdit.i18n?.en?.action).toBe("Save Project");
  });

  it("validates short label limits softly without truncating", () => {
    expect(validateShortLabelInput("启动调试", "zh").ok).toBe(true);
    const zhLong = validateShortLabelInput("启动继续调试", "zh");
    expect(zhLong.ok).toBe(false);
    expect(zhLong.count).toBe(6);
    expect(validateShortLabelInput("启动/调试", "zh").hasPunctuation).toBe(true);

    expect(validateShortLabelInput("Rename Symbol", "en").ok).toBe(true);
    const enLong = validateShortLabelInput("Go Next Problem", "en");
    expect(enLong.ok).toBe(false);
    expect(enLong.count).toBe(3);
  });
});

describe("mergeStoreKeymap non-destructive i18n rules", () => {
  const storeKeymap: Keymap = {
    version: 1,
    app: "VSCode",
    layout: "ansi-87",
    defaultLocale: "zh",
    categoryLabels: {
      调试: { zh: "调试", en: "Debug" },
      重构: { zh: "重构", en: "Refactor" },
    },
    bindings: [
      {
        mods: [],
        code: "F2",
        action: "重命名符号",
        note: "跨文件重命名",
        category: "重构",
        i18n: {
          zh: { action: "重命名符号", short: "重命名", note: "跨文件重命名" },
          en: { action: "Rename Symbol", short: "Rename", note: "Rename across files" },
        },
      },
      {
        mods: [],
        code: "F5",
        action: "启动或继续调试",
        note: "开始调试会话",
        category: "调试",
        i18n: {
          zh: { action: "启动或继续调试", short: "启动调试", note: "开始调试会话" },
          en: { action: "Start or Continue Debugging", short: "Debug", note: "Start debugging" },
        },
      },
      {
        mods: [],
        code: "F8",
        action: "转到下一个错误或警告",
        note: "",
        category: "导航",
        i18n: {
          zh: { action: "转到下一个错误或警告", short: "下个错误", note: "跳转诊断项" },
          en: { action: "Go to Next Problem", short: "Next Issue", note: "Jump diagnostics" },
        },
      },
    ],
  };

  it("never overwrites store defaultLocale onto local file, keeps custom names in short mode, and supplements only confirmed matching ops", () => {
    const localKeymap: Keymap = {
      version: 1,
      app: "VSCode",
      layout: "ansi-87",
      // 故意不设置 defaultLocale，验证不会被商店的 defaultLocale 覆盖
      bindings: [
        // F2：本地仅中文旧数据且与商店同操作 -> 应补齐 zh.short 与 en.{action,short,note}
        { mods: [], code: "F2", action: "重命名符号", note: "", category: "重构" },
        // F5：本地自定义动作名 -> 冲突！不得补 zh.short、不得补 en，简化模式下仍显示用户自定义名
        { mods: [], code: "F5", action: "我的运行脚本", note: "自定义备注", category: "调试" },
      ],
    };

    const result = mergeStoreKeymap(localKeymap, storeKeymap);
    expect(result.merged.defaultLocale).toBeUndefined();
    expect(result.addedCount).toBe(1); // F8 新增
    expect(result.conflicts.map((c) => c.id)).toEqual(["::F5"]);

    const f2 = result.merged.bindings.find((b) => b.code === "F2")!;
    expect(f2.action).toBe("重命名符号");
    expect(f2.i18n?.zh?.short).toBe("重命名");
    expect(f2.i18n?.en?.action).toBe("Rename Symbol");
    expect(f2.i18n?.en?.short).toBe("Rename");

    const f5 = result.merged.bindings.find((b) => b.code === "F5")!;
    expect(f5.action).toBe("我的运行脚本");
    expect(f5.i18n).toBeUndefined();
    // 简化模式下用户自定义名称绝不被替换
    expect(resolveBindingDisplayAction(f5, "zh", true)).toBe("我的运行脚本");
    expect(resolveBindingDisplayAction(f5, "en", true)).toBe("我的运行脚本");

    // 显式保留本地 defaultLocale="en"，也不得被商店 "zh" 覆盖
    const localEn: Keymap = {
      ...localKeymap,
      defaultLocale: "en",
      bindings: [{ mods: [], code: "F2", action: "Rename Symbol", note: "", category: "Refactor" }],
    };
    const mergedEn = mergeStoreKeymap(localEn, storeKeymap);
    expect(mergedEn.merged.defaultLocale).toBe("en");
  });

  it("does not supplement when local zh action differs from store zh action even if en matches", () => {
    const localMixed: Keymap = {
      version: 1,
      app: "VSCode",
      layout: "ansi-87",
      defaultLocale: "zh",
      bindings: [
        {
          mods: [],
          code: "F2",
          action: "自定义改名",
          note: "",
          category: "重构",
          i18n: {
            zh: { action: "自定义改名" },
            en: { action: "Rename Symbol" },
          },
        },
      ],
    };
    const res = mergeStoreKeymap(localMixed, storeKeymap);
    expect(res.conflicts).toHaveLength(1);
    const f2 = res.merged.bindings.find((b) => b.code === "F2")!;
    expect(f2.i18n?.zh?.short).toBeUndefined();
    expect(f2.i18n?.en?.short).toBeUndefined();
  });
});

describe("bilingual & short label search", () => {
  it("matches both languages, short labels, and translated categories in local and global search", async () => {
    const keymap: Keymap = {
      version: 1,
      app: "VSCode",
      layout: "ansi-87",
      defaultLocale: "zh",
      categoryLabels: { 导航: { zh: "导航", en: "Navigation" } },
      bindings: [
        {
          mods: [],
          code: "F8",
          action: "转到下一个错误或警告",
          note: "诊断跳转",
          category: "导航",
          i18n: {
            zh: { action: "转到下一个错误或警告", short: "下个错误", note: "诊断跳转" },
            en: { action: "Go to Next Problem", short: "Next Issue", note: "Jump diagnostics" },
          },
        },
      ],
    };

    expect(searchBindings(keymap, "下个错误")).toHaveLength(1);
    expect(searchBindings(keymap, "Next Issue")).toHaveLength(1);
    expect(searchBindings(keymap, "Go to Next")).toHaveLength(1);
    expect(searchBindings(keymap, "Navigation")).toHaveLength(1);

    const memStorage: Storage = {
      list: async () => ["VSCode"],
      load: async () => keymap,
      save: async () => {},
    };
    const idx = new GlobalSearchIndex(memStorage);
    const enRes = await searchGlobalBindings(idx, "下个错误", undefined, "en");
    expect(enRes).toHaveLength(1);
    expect(enRes[0]!.action).toBe("Go to Next Problem");
    expect(enRes[0]!.category).toBe("Navigation");
  });
});

describe("formatShortLabelLines smart line-breaking", () => {
  it("splits two-segment labels on connector punctuation", () => {
    expect(formatShortLabelLines("显示/隐藏")).toEqual({
      lines: ["显示", "隐藏"],
      twoLine: true,
    });
    expect(formatShortLabelLines("Show/Hide")).toEqual({
      lines: ["Show", "Hide"],
      twoLine: true,
    });
    expect(formatShortLabelLines("显示·隐藏")).toEqual({
      lines: ["显示", "隐藏"],
      twoLine: true,
    });
  });

  it("collapses unbalanced CJK two-segment or 3+ segment labels into one line", () => {
    expect(formatShortLabelLines("显/隐面板")).toEqual({
      lines: ["显隐面板"],
      twoLine: false,
    });
    expect(formatShortLabelLines("显/隐/面板")).toEqual({
      lines: ["显隐面板"],
      twoLine: false,
    });
  });

  it("collapses very short joined labels (<= 2 chars) into one line", () => {
    expect(formatShortLabelLines("显/隐")).toEqual({
      lines: ["显隐"],
      twoLine: false,
    });
  });

  it("preserves functional symbols and digits (never deletes + - % # & * )", () => {
    // 无分隔标点：含 CJK 走前 2 字 + 剩余，符号保留
    const zoom = formatShortLabelLines("缩放 100%");
    expect(zoom.lines.join("")).toContain("100%");
    expect(zoom.lines[0]).toBe("缩放");

    const plus = formatShortLabelLines("放大 +");
    expect(plus.lines.join("")).toContain("+");

    // 纯拉丁含功能符号不删除
    const hash = formatShortLabelLines("Size #");
    expect(hash.lines.join("")).toContain("#");
  });

  it("falls back to CJK 2+rest and Latin word split when no separator", () => {
    expect(formatShortLabelLines("重命名")).toEqual({
      lines: ["重命", "名"],
      twoLine: true,
    });
    expect(formatShortLabelLines("保存")).toEqual({
      lines: ["保存"],
      twoLine: false,
    });
    expect(formatShortLabelLines("Center Rect")).toEqual({
      lines: ["Center", "Rect"],
      twoLine: true,
    });
    expect(formatShortLabelLines("Circle")).toEqual({
      lines: ["Circle"],
      twoLine: false,
    });
    expect(formatShortLabelLines("  ")).toEqual({ lines: [], twoLine: false });
  });
});

describe("resolveKeycapActionLines (short vs full action)", () => {
  it("prefers i18n short and marks fromShort", () => {
    const binding: Binding = {
      mods: [],
      code: "F5",
      action: "启动或继续调试",
      note: "",
      category: "调试",
      i18n: { zh: { short: "显示/隐藏" } },
    };
    expect(resolveKeycapActionLines(binding, "zh")).toEqual({
      text: "显示/隐藏",
      lines: ["显示", "隐藏"],
      twoLine: true,
      fromShort: true,
    });
  });

  it("falls back to full action with 2+2 CJK split (<= 4 chars)", () => {
    const binding: Binding = {
      mods: [],
      code: "F2",
      action: "启动调试",
      note: "",
      category: "调试",
    };
    expect(resolveKeycapActionLines(binding, "zh")).toEqual({
      text: "启动调试",
      lines: ["启动", "调试"],
      twoLine: true,
      fromShort: false,
    });
  });

  it("keeps long CJK full action on one line for grid auto-wrap", () => {
    const binding: Binding = {
      mods: [],
      code: "KeyF",
      action: "整屏显示全部实体模型",
      note: "",
      category: "视图",
    };
    expect(resolveKeycapActionLines(binding, "zh")).toEqual({
      text: "整屏显示全部实体模型",
      lines: ["整屏显示全部实体模型"],
      twoLine: false,
      fromShort: false,
    });
  });

  it("keeps Latin full action on one line", () => {
    const binding: Binding = {
      mods: [],
      code: "KeyR",
      action: "Rotate View",
      note: "",
      category: "",
    };
    expect(resolveKeycapActionLines(binding, "en")).toEqual({
      text: "Rotate View",
      lines: ["Rotate View"],
      twoLine: false,
      fromShort: false,
    });
  });
});
