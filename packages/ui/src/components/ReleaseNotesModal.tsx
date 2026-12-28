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
  date: "2026-12-29",
  summaryZh:
    "支持用户自建软件自动推导前台进程名并始终优先于商店条目，顶栏「更多选项」新增「自动切换进程…」配置入口，查阅模式支持商店索引热刷新，并新增一键自动化发版脚本。",
  summaryEn:
    "Adds automatic process derivation for user-created local keymaps (always prioritized over store entries), a Match Processes editor in the More menu, live store index refresh in Reference Mode, and an automated release script.",
  groups: [
    {
      id: "features",
      tone: "ready",
      labelZh: "新功能",
      labelEn: "New Features",
      items: [
        {
          titleZh: "自建软件自动匹配前台进程（本地优先）",
          titleEn: "Auto-Match User-Created Local Apps (Local First)",
          detailZh:
            "用户自建的英文名软件（如 SolidCraft）开箱自动推导对应可执行文件名，且匹配优先级始终高于远端商店条目。",
          detailEn:
            "User-created apps with ASCII names (e.g. SolidCraft) now automatically derive their executable name and always take priority over remote store entries.",
        },
        {
          titleZh: "顶栏新增「自动切换进程…」配置入口",
          titleEn: "Match Processes Editor in More Menu",
          detailZh:
            "在工作台顶栏「更多选项」中可直接为当前软件绑定多个进程名（如 SolidCraft.exe、Weixin.exe），方便中文名或进程名不一致的软件自动切换。",
          detailEn:
            "Configure one or more executable names directly from the workbench More menu for Chinese-named apps or custom binaries.",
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
          titleZh: "查阅模式商店索引热刷新",
          titleEn: "Live Store Index Refresh in Reference Mode",
          detailZh:
            "每次进入查阅模式自动同步最新商店缓存并拉取索引，远端新增 keymap 无需重启桌面端即可参与自动切表。",
          detailEn:
            "Entering Reference Mode now refreshes the store index automatically so newly published remote keymaps work without restarting the app.",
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
