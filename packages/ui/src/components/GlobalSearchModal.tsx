import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  GLOBAL_SEARCH_GROUPS,
  searchGlobalApps,
  searchGlobalBindings,
  searchGlobalTextItems,
  type GlobalSearchAppResult,
  type GlobalSearchBindingResult,
  type GlobalSearchGroup,
  type GlobalSearchIndex,
  type GlobalSearchResult,
  type GlobalSearchTextItem,
  type KeyboardLayout,
} from "@mamekeynote/core";
import { X } from "lucide-react";
import { QuietBadge, QuietButton, QuietKbd } from "../shared/index.js";
import { pickText, useLocale } from "../i18n/index.js";
import { SETTINGS_CATALOG } from "../utils/settingsCatalog.js";

const RECENT_KEY = "mamekeynote.global-search-recent.v1";
const MAX_RECENT = 8;
const DEFAULT_LIMIT = 5;

const COMMANDS: readonly GlobalSearchTextItem[] = [
  {
    id: "command.newApp",
    group: "commands",
    title: "新建软件档案",
    titleEn: "New software profile",
    description: "创建一个新的快捷键软件",
    descriptionEn: "Create a new shortcut profile",
    keywords: ["new", "create", "app", "新建", "软件"],
  },
  {
    id: "command.exportImage",
    group: "commands",
    title: "导出图片",
    titleEn: "Export image",
    description: "将键盘图与列表导出为图片",
    descriptionEn: "Export the keyboard and list as an image",
    keywords: ["export", "png", "svg", "导出", "图片"],
  },
  {
    id: "command.copyInlineAll",
    group: "commands",
    title: "复制内嵌（全部层）",
    titleEn: "Copy Inline (All layers)",
    description: "复制全部层的内嵌代码块",
    descriptionEn: "Copy inline code for every layer",
    keywords: ["copy", "inline", "all", "复制", "内嵌", "全部层"],
  },
  {
    id: "command.copyInlineCurrent",
    group: "commands",
    title: "复制内嵌（仅当前层）",
    titleEn: "Copy Inline (Current layer)",
    description: "只复制当前修饰键层的内嵌代码块",
    descriptionEn: "Copy inline code for the current layer only",
    keywords: ["copy", "inline", "current", "复制", "内嵌", "当前层"],
  },
  {
    id: "command.toggleTheme",
    group: "commands",
    title: "切换浅色 / 深色外观",
    titleEn: "Toggle light / dark theme",
    description: "在浅色与深色主题之间切换",
    descriptionEn: "Switch between light and dark themes",
    keywords: ["theme", "dark", "light", "主题", "深色", "浅色"],
  },
  {
    id: "command.toggleLocale",
    group: "commands",
    title: "切换中 / 英文界面",
    titleEn: "Switch Chinese / English UI",
    description: "在中文与英文界面之间切换",
    descriptionEn: "Switch the interface language",
    keywords: ["language", "locale", "中英文", "语言"],
  },
  {
    id: "command.importKle",
    group: "commands",
    title: "导入 KLE 配列",
    titleEn: "Import KLE layout",
    description: "从 KLE JSON 导入自定义键盘配列",
    descriptionEn: "Import a custom layout from KLE JSON",
    keywords: ["kle", "import", "layout", "导入", "配列"],
  },
  {
    id: "command.checkUpdate",
    group: "commands",
    title: "检查更新",
    titleEn: "Check for updates",
    description: "跳转到关于页并检查最新版本",
    descriptionEn: "Open About and check for the latest version",
    keywords: ["update", "version", "更新", "版本"],
  },
];

const PAGES: readonly GlobalSearchTextItem[] = [
  {
    id: "page.workbench",
    group: "pages",
    title: "键盘工作台",
    titleEn: "Keyboard Workbench",
    description: "查看与编辑快捷键",
    descriptionEn: "View and edit shortcuts",
    keywords: ["workbench", "keyboard", "工作台", "键盘"],
  },
  {
    id: "page.settings.appearance",
    group: "pages",
    title: "设置 · 界面",
    titleEn: "Settings · Interface",
    keywords: ["settings", "appearance", "interface", "设置", "外观", "界面"],
  },
  {
    id: "page.settings.keycaps",
    group: "pages",
    title: "设置 · 键帽与布局",
    titleEn: "Settings · Keycaps & Layout",
    keywords: [
      "settings",
      "keycaps",
      "personalization",
      "fonts",
      "grid",
      "style",
      "设置",
      "键帽",
      "个性化",
      "字体",
      "网格",
    ],
  },
  {
    id: "page.settings.export",
    group: "pages",
    title: "设置 · 导出",
    titleEn: "Settings · Export",
    keywords: ["settings", "export", "png", "svg", "设置", "导出", "图片"],
  },
  {
    id: "page.settings.data",
    group: "pages",
    title: "设置 · 数据",
    titleEn: "Settings · Data",
    keywords: ["settings", "data", "设置", "数据"],
  },
  {
    id: "page.settings.shortcuts",
    group: "pages",
    title: "设置 · 快捷键",
    titleEn: "Settings · Shortcuts",
    keywords: ["settings", "shortcuts", "设置", "快捷键"],
  },
  {
    id: "page.about",
    group: "pages",
    title: "关于与更新",
    titleEn: "About & Updates",
    keywords: ["about", "update", "关于", "更新"],
  },
];

const GROUP_LABELS: Record<GlobalSearchGroup, [string, string]> = {
  bindings: ["快捷键绑定", "Shortcut bindings"],
  apps: ["软件", "Apps"],
  settings: ["设置项", "Settings"],
  commands: ["命令", "Commands"],
  pages: ["页面", "Pages"],
};

export interface GlobalSearchModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly index: GlobalSearchIndex;
  readonly layoutsById?: Readonly<Record<string, KeyboardLayout>>;
  readonly onOpenBinding: (result: GlobalSearchBindingResult) => void;
  readonly onOpenApp: (result: GlobalSearchAppResult) => void;
  readonly onOpenSetting: (settingId: string) => void;
  readonly onRunCommand: (commandId: string) => void;
  readonly onOpenPage: (pageId: string) => void;
}

function loadRecent(): GlobalSearchResult[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as GlobalSearchResult[];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

function saveRecent(results: readonly GlobalSearchResult[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(results.slice(0, MAX_RECENT)));
  } catch {
    // Ignore storage quota errors.
  }
}

function resultKey(result: GlobalSearchResult): string {
  if (result.type === "bindings") return result.id;
  if (result.type === "apps") return result.id;
  return `${result.type}::${result.id}`;
}

function resultGroup(result: GlobalSearchResult): GlobalSearchGroup {
  return result.type;
}

export function GlobalSearchModal({
  open,
  onClose,
  index,
  layoutsById,
  onOpenBinding,
  onOpenApp,
  onOpenSetting,
  onRunCommand,
  onOpenPage,
}: GlobalSearchModalProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [highlight, setHighlight] = useState(0);
  const [recent, setRecent] = useState<GlobalSearchResult[]>(() => loadRecent());
  const [corruptedCount, setCorruptedCount] = useState(0);

  useEffect(() => {
    if (!open) return;
    triggerRef.current = document.activeElement as HTMLElement | null;
    setQuery("");
    setExpanded({});
    setHighlight(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const run = async () => {
      await index.ensureBuilt();
      if (!active) return;
      setCorruptedCount(index.corruptedCount);
      if (!query.trim()) {
        if (active) setResults(recent);
        return;
      }
      const [bindings, apps] = await Promise.all([
        searchGlobalBindings(index, query, layoutsById, locale),
        searchGlobalApps(index, query),
      ]);
      const settings = searchGlobalTextItems(query, SETTINGS_CATALOG, locale);
      const commands = searchGlobalTextItems(query, COMMANDS, locale);
      const pages = searchGlobalTextItems(query, PAGES, locale);
      if (!active) return;
      const all: GlobalSearchResult[] = [...bindings, ...apps, ...settings, ...commands, ...pages];
      setResults(all.sort((a, b) => b.score - a.score));
    };
    void run();
    return () => {
      active = false;
    };
  }, [open, query, index, layoutsById, locale, recent]);

  const grouped = useMemo(() => {
    const map = new Map<GlobalSearchGroup, GlobalSearchResult[]>();
    for (const group of GLOBAL_SEARCH_GROUPS) map.set(group, []);
    for (const result of results) map.get(resultGroup(result))?.push(result);
    return map;
  }, [results]);

  const visibleResults = useMemo(() => {
    if (!query.trim()) return recent;
    const list: GlobalSearchResult[] = [];
    for (const group of GLOBAL_SEARCH_GROUPS) {
      const items = grouped.get(group) ?? [];
      list.push(...(expanded[group] ? items : items.slice(0, DEFAULT_LIMIT)));
    }
    return list;
  }, [query, recent, grouped, expanded]);

  useEffect(() => {
    setHighlight((prev) => Math.min(prev, Math.max(0, visibleResults.length - 1)));
  }, [visibleResults.length]);

  const close = useCallback(
    (restoreFocus = true) => {
      onClose();
      if (restoreFocus) {
        window.setTimeout(() => triggerRef.current?.focus(), 0);
      }
    },
    [onClose],
  );

  const execute = useCallback(
    (result: GlobalSearchResult | undefined) => {
      if (!result) return;
      const nextRecent = [result, ...recent.filter((r) => resultKey(r) !== resultKey(result))].slice(
        0,
        MAX_RECENT,
      );
      setRecent(nextRecent);
      saveRecent(nextRecent);
      if (result.type === "bindings") onOpenBinding(result);
      else if (result.type === "apps") onOpenApp(result);
      else if (result.type === "settings") onOpenSetting(result.id);
      else if (result.type === "commands") onRunCommand(result.id);
      else onOpenPage(result.id);
      close(false);
    },
    [recent, close, onOpenBinding, onOpenApp, onOpenSetting, onRunCommand, onOpenPage],
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (visibleResults.length === 0) return;
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setHighlight((prev) => (prev + delta + visibleResults.length) % visibleResults.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      execute(visibleResults[highlight]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  };

  if (!open) return null;

  return (
    <div
      className="qp-global-search-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("全局搜索", "Global search")}
        onKeyDown={handleKeyDown}
        className="qp-global-search-dialog"
      >
        <div className="qp-global-search-head">
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setHighlight(0);
            }}
            placeholder={t(
              "搜索软件、快捷键、设置、命令或页面...",
              "Search apps, shortcuts, settings, commands, or pages...",
            )}
            aria-label={t("全局搜索输入", "Global search input")}
            aria-controls="qp-global-search-listbox"
            className="qp-input qp-global-search-input"
          />
          <button
            type="button"
            aria-label={t("关闭弹窗", "Close dialog")}
            onClick={() => close(true)}
            className="qp-btn qp-btn-ghost qp-btn-sm px-1.5"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        {corruptedCount > 0 ? (
          <p className="qp-caption qp-global-search-warning m-0">
            {t(
              `已跳过 ${corruptedCount} 个损坏的快捷键文件`,
              `Skipped ${corruptedCount} corrupted shortcut file(s)`,
            )}
          </p>
        ) : null}

        <div
          id="qp-global-search-listbox"
          className="qp-global-search-body"
          role="listbox"
          aria-label={t("全局搜索结果", "Global search results")}
          aria-activedescendant={
            visibleResults[highlight]
              ? `qp-global-search-opt-${highlight}`
              : undefined
          }
        >
          {!query.trim() ? (
            <div className="qp-global-search-section">
              {recent.length > 0 ? (
                <div className="qp-global-search-section-title">
                  {t("最近使用", "Recent")}
                </div>
              ) : null}
              {recent.length === 0 ? (
                <div className="qp-global-search-empty">
                  {t("输入关键词开始搜索", "Type a keyword to start searching")}
                </div>
              ) : (
                recent.map((result, idx) => (
                  <button
                    key={resultKey(result)}
                    id={`qp-global-search-opt-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={idx === highlight}
                    onMouseEnter={() => setHighlight(idx)}
                    onClick={() => execute(result)}
                    className={`qp-global-search-row ${idx === highlight ? "qp-global-search-row-active" : ""}`.trim()}
                  >
                    <GlobalSearchRowContent result={result} t={t} />
                  </button>
                ))
              )}
            </div>
          ) : results.length === 0 ? (
            <div className="qp-global-search-empty">
              {t("没有找到匹配结果", "No matching results")}
            </div>
          ) : (
            GLOBAL_SEARCH_GROUPS.map((group) => {
              const items = grouped.get(group) ?? [];
              if (items.length === 0) return null;
              const shown = expanded[group] ? items : items.slice(0, DEFAULT_LIMIT);
              return (
                <section key={group} className="qp-global-search-section">
                  <div className="qp-global-search-section-title">
                    <span>{t(GROUP_LABELS[group][0], GROUP_LABELS[group][1])}</span>
                    <QuietBadge tone="neutral">{items.length}</QuietBadge>
                  </div>
                  {shown.map((result) => {
                    const idx = visibleResults.indexOf(result);
                    return (
                      <button
                        key={resultKey(result)}
                        id={`qp-global-search-opt-${idx}`}
                        type="button"
                        role="option"
                        aria-selected={idx === highlight}
                        onMouseEnter={() => setHighlight(idx)}
                        onClick={() => execute(result)}
                        className={`qp-global-search-row ${idx === highlight ? "qp-global-search-row-active" : ""}`.trim()}
                      >
                        <GlobalSearchRowContent result={result} t={t} />
                      </button>
                    );
                  })}
                  {items.length > DEFAULT_LIMIT ? (
                    <button
                      type="button"
                      className="qp-global-search-more"
                      onClick={() =>
                        setExpanded((prev) => ({ ...prev, [group]: !prev[group] }))
                      }
                    >
                      {expanded[group]
                        ? t("收起全部", "Show less")
                        : t(`展开全部 (${items.length})`, `Show all (${items.length})`)}
                    </button>
                  ) : null}
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function GlobalSearchRowContent({
  result,
  t,
}: {
  readonly result: GlobalSearchResult;
  readonly t: (zh: string, en: string) => string;
}) {
  if (result.type === "bindings") {
    return (
      <>
        <span className="qp-global-search-row-main">
          <span className="qp-caption truncate">{result.appName}</span>
          <span className="qp-caption">·</span>
          <span className="qp-caption truncate">{result.layerLabel}</span>
          <span className="qp-caption">·</span>
          <QuietKbd>{result.keyLabel}</QuietKbd>
          <span className="min-w-0 truncate">{result.action || t("（未命名操作）", "(Untitled)")}</span>
        </span>
        {result.category ? (
          <span className="qp-caption shrink-0 truncate">{result.category}</span>
        ) : null}
      </>
    );
  }
  if (result.type === "apps") {
    return (
      <>
        <span className="qp-global-search-row-main min-w-0 truncate">
          <span>{result.appName}</span>
          <span className="qp-caption truncate">{result.fileName}</span>
        </span>
        <span className="qp-caption shrink-0">
          {t(`${result.bindingCount} 条`, `${result.bindingCount} shortcuts`)}
        </span>
      </>
    );
  }
  return (
    <>
      <span className="qp-global-search-row-main min-w-0 truncate">
        <span>{result.title}</span>
        {result.description ? (
          <span className="qp-caption truncate">{result.description}</span>
        ) : null}
      </span>
      <span className="qp-caption shrink-0">
        {t(GROUP_LABELS[result.type][0], GROUP_LABELS[result.type][1])}
      </span>
    </>
  );
}
