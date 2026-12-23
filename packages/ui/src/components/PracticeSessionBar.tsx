import { Lightbulb, RotateCcw, SkipForward, Target, Trophy, X } from "lucide-react";
import type { ResolvedLocale } from "@mamekeynote/core";
import { pickText } from "../i18n/index.js";
import type { PracticeItem, PracticeScope } from "../utils/practiceEngine.js";

export interface PracticeFeedback {
  readonly tone: "correct" | "wrong";
  readonly message: string;
}

export interface PracticeSessionBarProps {
  readonly variant: "workbench" | "embed";
  readonly locale: ResolvedLocale;
  readonly scope?: PracticeScope;
  readonly onChangeScope?: (next: PracticeScope) => void;
  readonly totalCount: number;
  readonly currentIndex: number;
  readonly currentItem: PracticeItem | null;
  readonly completed: boolean;
  readonly streak: number;
  readonly bestStreak: number;
  readonly correctCount: number;
  readonly attemptCount: number;
  readonly avgMs: number | null;
  readonly missedCount: number;
  readonly hintShown: boolean;
  readonly feedback: PracticeFeedback | null;
  readonly onHint: () => void;
  readonly onSkip: () => void;
  readonly onRestart: () => void;
  readonly onRetryMissed: () => void;
  readonly onExit: () => void;
}

export function PracticeSessionBar({
  variant,
  locale,
  scope,
  onChangeScope,
  totalCount,
  currentIndex,
  currentItem,
  completed,
  streak,
  bestStreak,
  correctCount,
  attemptCount,
  avgMs,
  missedCount,
  hintShown,
  feedback,
  onHint,
  onSkip,
  onRestart,
  onRetryMissed,
  onExit,
}: PracticeSessionBarProps) {
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const accuracy =
    attemptCount > 0 ? Math.round((correctCount / attemptCount) * 100) : 100;

  const isEmbed = variant === "embed";
  const boxCls = isEmbed ? "mkn-practice-bar" : "qp-practice-bar";
  const btnCls = isEmbed ? "mkn-embed-btn" : "qp-btn qp-btn-secondary qp-btn-sm";
  const primaryBtnCls = isEmbed
    ? "mkn-embed-btn mkn-embed-btn-primary"
    : "qp-btn qp-btn-primary qp-btn-sm";
  const chipCls = isEmbed ? "mkn-embed-badge" : "qp-badge qp-badge-neutral";

  return (
    <div
      className={boxCls}
      role="region"
      aria-label={t("快捷键肌肉记忆练习", "Shortcut muscle-memory practice")}
      data-testid="practice-session-bar"
    >
      <div className="qp-practice-head">
        <div className="qp-practice-title-row">
          <Target size={15} aria-hidden="true" className="qp-practice-icon" />
          <span className="qp-practice-label">
            {t("肌肉记忆练习", "Practice Mode")}
          </span>
          {scope && onChangeScope ? (
            <div className="qp-practice-scope">
              <button
                type="button"
                aria-pressed={scope === "all"}
                className={scope === "all" ? primaryBtnCls : btnCls}
                onClick={() => onChangeScope("all")}
              >
                {t("全软件", "All layers")}
              </button>
              <button
                type="button"
                aria-pressed={scope === "current"}
                className={scope === "current" ? primaryBtnCls : btnCls}
                onClick={() => onChangeScope("current")}
              >
                {t("仅本层", "Current layer")}
              </button>
            </div>
          ) : null}
        </div>

        <div className="qp-practice-stats">
          <span className={chipCls}>
            {t("进度", "Progress")}{" "}
            {completed
              ? `${totalCount}/${totalCount}`
              : `${Math.min(currentIndex + 1, totalCount)}/${totalCount}`}
          </span>
          <span className={chipCls} data-testid="practice-streak">
            {t("连击", "Streak")} {streak}
          </span>
          <span className={chipCls} data-testid="practice-accuracy">
            {t("正确率", "Accuracy")} {accuracy}%
          </span>
          {avgMs !== null ? (
            <span className={chipCls}>
              {t("均速", "Avg")} {avgMs}ms
            </span>
          ) : null}
          <button
            type="button"
            className={btnCls}
            onClick={onExit}
            aria-label={t("退出练习模式", "Exit practice mode")}
          >
            <X size={13} aria-hidden="true" />
            <span>{t("退出", "Exit")}</span>
          </button>
        </div>
      </div>

      {totalCount === 0 ? (
        <div className="qp-practice-body">
          <span className="qp-practice-sub">
            {t(
              "当前范围暂无可练习的快捷键，请先录入快捷键或切换「全软件」练习。",
              "No shortcuts to practice in this scope. Add shortcuts or switch to All layers.",
            )}
          </span>
        </div>
      ) : completed ? (
        <div className="qp-practice-body qp-practice-complete">
          <div className="qp-practice-prompt">
            <div className="qp-practice-action-row">
              <Trophy size={16} aria-hidden="true" className="qp-practice-icon" />
              <strong className="qp-practice-action">
                {t("本轮练习完成！", "Practice session complete!")}
              </strong>
            </div>
            <span className="qp-practice-sub">
              {locale === "en"
                ? `Accuracy ${accuracy}% · Best streak ${bestStreak}${avgMs !== null ? ` · Avg ${avgMs}ms` : ""}`
                : `最终正确率 ${accuracy}% · 最高连击 ${bestStreak}${avgMs !== null ? ` · 平均耗时 ${avgMs}ms` : ""}`}
            </span>
          </div>
          <div className="qp-practice-actions">
            {missedCount > 0 ? (
              <button
                type="button"
                className={primaryBtnCls}
                onClick={onRetryMissed}
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>
                  {t(`错题复练 (${missedCount})`, `Retry missed (${missedCount})`)}
                </span>
              </button>
            ) : null}
            <button
              type="button"
              className={missedCount > 0 ? btnCls : primaryBtnCls}
              onClick={onRestart}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>{t("再来一轮", "Practice again")}</span>
            </button>
          </div>
        </div>
      ) : currentItem ? (
        <div className="qp-practice-body">
          <div className="qp-practice-prompt">
            <div className="qp-practice-action-row">
              <strong
                className="qp-practice-action"
                data-testid="practice-prompt-action"
              >
                {currentItem.actionText}
              </strong>
              {currentItem.categoryLabel ? (
                <span className={chipCls}>{currentItem.categoryLabel}</span>
              ) : null}
              {hintShown ? (
                <span className={chipCls} data-testid="practice-hint-answer">
                  {t("提示：", "Hint: ")}
                  {currentItem.shortcutText}
                  {currentItem.accessPathLabel
                    ? ` ⟨${currentItem.accessPathLabel}⟩`
                    : ""}
                </span>
              ) : null}
            </div>
            <span className="qp-practice-sub">
              {feedback
                ? feedback.message
                : currentItem.noteText.trim()
                  ? `${currentItem.noteText.trim()} · ${t("请直接按下物理键盘组合键作答", "Press the physical shortcut combo")}`
                  : t(
                      "请直接按下物理键盘组合键作答（也可点击键盘图对应键帽）",
                      "Press the physical shortcut combo (or click the target key)",
                    )}
            </span>
          </div>
          <div className="qp-practice-actions">
            <button type="button" className={btnCls} onClick={onHint}>
              <Lightbulb size={13} aria-hidden="true" />
              <span>{t("提示", "Hint")}</span>
            </button>
            <button type="button" className={btnCls} onClick={onSkip}>
              <SkipForward size={13} aria-hidden="true" />
              <span>{t("跳过", "Skip")}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
