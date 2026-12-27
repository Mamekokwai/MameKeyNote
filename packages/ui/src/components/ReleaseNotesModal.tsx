import { useEffect } from "react";
import { ExternalLink, X } from "lucide-react";
import {
  APP_BRAND_NAME,
  APP_VERSION,
  PROJECT_REPOSITORY_URL,
} from "@mamekeynote/core";
import { pickText, useLocale } from "../i18n/index.js";
import { QuietButton } from "../shared/index.js";

export interface ReleaseNoteItem {
  readonly titleZh: string;
  readonly titleEn: string;
  readonly detailZh: string;
  readonly detailEn: string;
}

export interface ReleaseNoteGroup {
  readonly id: string;
  readonly tone: "ready" | "accent";
  readonly labelZh: string;
  readonly labelEn: string;
  readonly items: readonly ReleaseNoteItem[];
}

export interface CurrentReleaseNotes {
  readonly version: string;
  readonly date: string;
  readonly summaryZh: string;
  readonly summaryEn: string;
  readonly groups: readonly ReleaseNoteGroup[];
}

export const CURRENT_RELEASE_NOTES: CurrentReleaseNotes = {
  version: APP_VERSION,
  date: "2026-12-27",
  summaryZh:
    "本次更新重点补齐多层自定义键盘的组合键输出与鼠标绑定能力，引入中文拼音搜索、便携绿色模式与商店加载提速，并进一步精简工作台与设置页交互。",
  summaryEn:
    "This release adds combo key outputs on multi-layer custom keyboards, mouse bindings, Chinese pinyin search, portable mode, faster store indexing, and streamlined workbench controls.",
  groups: [
    {
      id: "features",
      tone: "ready",
      labelZh: "新功能",
      labelEn: "New Features",
      items: [
        {
          titleZh: "多层组合键输出与穿透键控制",
          titleEn: "Multi-layer Combo Outputs & Transparent Keys",
          detailZh:
            "解析 VIA / QMK 的 MEH、HYPR、LCTL() 等组合输出键码；非基础层穿透键默认淡显且不重复标注基础层快捷键，可按需开启显示。",
          detailEn:
            "Parses VIA/QMK combo outputs (MEH, HYPR, LCTL(), etc.). Transparent keys on non-base layers stay dimmed by default with an optional toggle.",
        },
        {
          titleZh: "鼠标按键记录与快捷示意区",
          titleEn: "Mouse Action Bindings & Strip",
          detailZh:
            "支持记录鼠标左/右/中键、侧键与滚轮上下（含修饰键组合），在工作台与导出图中清晰展示。",
          detailEn:
            "Record left/right/middle clicks, side buttons, and scroll up/down with modifiers, displayed cleanly in workbench and exports.",
        },
        {
          titleZh: "中文拼音搜索与当前语种隔离",
          titleEn: "Pinyin Search & Locale Isolation",
          detailZh:
            "中文界面支持全拼、首字母与混合前缀搜索（如输入 bl / bili 命中「比率」），并隔离其他语种文案避免误命中。",
          detailEn:
            "Supports full, initial, and mixed Chinese pinyin prefix matching while isolating search to the active UI language.",
        },
        {
          titleZh: "便携模式与历史版本快照",
          titleEn: "Portable Mode & History Snapshots",
          detailZh:
            "在 exe 同级新建 Data 文件夹即可将配置与键位随身带走；批量或清空操作前自动留存快照，支持一键恢复。",
          detailEn:
            "Place a Data folder next to the executable for portable storage, with automatic snapshots before destructive edits.",
        },
      ],
    },
    {
      id: "improvements",
      tone: "accent",
      labelZh: "优化与修复",
      labelEn: "Improvements & Fixes",
      items: [
        {
          titleZh: "商店索引阶梯竞速与缓存秒开",
          titleEn: "Faster Store Loading (Hedged Race + SWR)",
          detailZh:
            "新增 300ms 阶梯并发竞速、最快源自动记忆与本地缓存瞬开，官方商店已扩充至 100 款软件双语键位。",
          detailEn:
            "300ms staggered multi-source race, sticky fastest source, and instant stale-while-revalidate rendering across 100 official apps.",
        },
        {
          titleZh: "工具栏、侧栏与窗口置顶打磨",
          titleEn: "Refined Toolbar, Sidebar & Always-on-Top",
          detailZh:
            "顶部操作区精简为纯图标按钮并新增「更多选项」菜单与窗口置顶按钮；统一可纵向拉伸的多行输入框并限制最小高度。",
          detailEn:
            "Streamlined icon-only toolbar with a More menu and window pin toggle, plus unified vertically-resizable textareas.",
        },
      ],
    },
  ],
};

export interface ReleaseNotesModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onOpenExternalUrl?: (url: string) => Promise<void> | void;
}

export function ReleaseNotesModal({
  open,
  onClose,
  onOpenExternalUrl,
}: ReleaseNotesModalProps) {
  const locale = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const githubReleaseUrl = `${PROJECT_REPOSITORY_URL}/releases/tag/${CURRENT_RELEASE_NOTES.version}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(
          `${APP_BRAND_NAME} ${CURRENT_RELEASE_NOTES.version} 的更新内容`,
          `What's New in ${APP_BRAND_NAME} ${CURRENT_RELEASE_NOTES.version}`,
        )}
        data-testid="release-notes-modal"
        className="qp-panel flex max-h-[82vh] w-full max-w-2xl cursor-default select-none flex-col overflow-hidden"
        style={{ boxShadow: "var(--qp-shadow-overlay)" }}
      >
        {/* Header */}
        <div
          className="flex items-start justify-between gap-3 px-5 py-4"
          style={{ borderBottom: "1px solid var(--qp-border-subtle)" }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/mamekeynote-icon.svg"
              alt=""
              aria-hidden="true"
              className="h-8 w-8 shrink-0 rounded-md"
              draggable={false}
            />
            <div className="min-w-0">
              <h2 className="qp-section-title m-0 truncate">
                {t(
                  `${APP_BRAND_NAME} v${CURRENT_RELEASE_NOTES.version} 的更新内容`,
                  `What's New in ${APP_BRAND_NAME} v${CURRENT_RELEASE_NOTES.version}`,
                )}
              </h2>
              <p className="qp-caption m-0 mt-0.5">
                {t(
                  `${CURRENT_RELEASE_NOTES.date} 发布`,
                  `Released ${CURRENT_RELEASE_NOTES.date}`,
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={t("关闭更新内容", "Close release notes")}
            onClick={onClose}
            className="qp-btn qp-btn-ghost qp-btn-sm shrink-0 px-1.5"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          <p className="qp-body m-0 leading-relaxed">
            {t(CURRENT_RELEASE_NOTES.summaryZh, CURRENT_RELEASE_NOTES.summaryEn)}
          </p>

          {CURRENT_RELEASE_NOTES.groups.map((group) => (
            <section key={group.id} className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
                  style={{
                    backgroundColor:
                      group.tone === "ready"
                        ? "var(--qp-status-ready-bg, var(--qp-bg-control))"
                        : "var(--qp-accent-muted)",
                    color:
                      group.tone === "ready"
                        ? "var(--qp-status-ready)"
                        : "var(--qp-accent-default)",
                  }}
                >
                  <span
                    className="inline-block h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor:
                        group.tone === "ready"
                          ? "var(--qp-status-ready)"
                          : "var(--qp-accent-default)",
                    }}
                  />
                  <span>{t(group.labelZh, group.labelEn)}</span>
                  <span className="opacity-75">{group.items.length}</span>
                </span>
              </div>

              {group.tone === "ready" ? (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {group.items.map((item) => (
                    <article
                      key={item.titleEn}
                      data-tone={group.tone}
                      className="qp-release-card flex min-w-0 flex-col gap-1.5 p-3"
                    >
                      <h3 className="qp-release-card-title m-0 text-xs font-semibold leading-snug">
                        {t(item.titleZh, item.titleEn)}
                      </h3>
                      <p className="qp-caption m-0 leading-relaxed">
                        {t(item.detailZh, item.detailEn)}
                      </p>
                    </article>
                  ))}
                </div>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {group.items.map((item) => (
                    <li
                      key={item.titleEn}
                      className="qp-release-bullet-row flex items-start gap-2 text-xs leading-relaxed"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: "var(--qp-accent-default)" }}
                      />
                      <span className="min-w-0 flex-1">
                        <strong className="qp-release-card-title font-semibold">
                          {t(item.titleZh, item.titleEn)}
                        </strong>{" "}
                        <span className="qp-caption">
                          {t(item.detailZh, item.detailEn)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        {/* Footer */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
          style={{ borderTop: "1px solid var(--qp-border-subtle)" }}
        >
          <a
            href={githubReleaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (onOpenExternalUrl) {
                e.preventDefault();
                void onOpenExternalUrl(githubReleaseUrl);
              }
            }}
            className="qp-btn qp-btn-ghost qp-btn-sm no-underline"
          >
            <ExternalLink size={13} aria-hidden="true" />
            <span>{t("在 GitHub 上查看", "View on GitHub")}</span>
          </a>
          <QuietButton size="sm" variant="primary" onClick={onClose}>
            {t("关闭", "Close")}
          </QuietButton>
        </div>
      </div>
    </div>
  );
}
