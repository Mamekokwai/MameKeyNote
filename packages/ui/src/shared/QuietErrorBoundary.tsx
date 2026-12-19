import { Component, type ErrorInfo, type ReactNode } from "react";
import { getResolvedLocale, pickText } from "../i18n/index.js";
import { loadDeviceSettings } from "../utils/deviceSettings.js";

export interface QuietErrorBoundaryProps {
  readonly children: ReactNode;
  readonly onReset?: () => void;
}

interface QuietErrorBoundaryState {
  readonly error: Error | null;
}

/**
 * 顶层渲染崩溃兜底边界：防止未捕获渲染异常导致整个桌面端或网页白屏，
 * 展示可读错误信息并提供重试与刷新恢复入口。
 */
export class QuietErrorBoundary extends Component<
  QuietErrorBoundaryProps,
  QuietErrorBoundaryState
> {
  override state: QuietErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): QuietErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[MameKeyNote] Uncaught render error:", error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  private handleReload = () => {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) {
      return this.props.children;
    }

    const locale = getResolvedLocale(loadDeviceSettings("desktop").locale);
    const t = (zh: string, en: string) => pickText(locale, zh, en);

    return (
      <div
        role="alert"
        className="mkn-root flex min-h-screen items-center justify-center p-6"
        style={{
          backgroundColor: "var(--qp-bg-app)",
          color: "var(--qp-text-primary)",
        }}
      >
        <div
          className="qp-panel flex w-full max-w-md flex-col gap-3 p-5"
          style={{
            backgroundColor: "var(--qp-bg-panel)",
            borderColor: "var(--qp-status-danger)",
          }}
        >
          <h1 className="m-0 text-base font-semibold">
            {t("界面发生意外错误", "Something went wrong")}
          </h1>
          <p
            className="m-0 text-xs leading-relaxed"
            style={{ color: "var(--qp-text-secondary)" }}
          >
            {t(
              "你的本地 JSON 快捷键文件不会受到影响。可以尝试恢复视图或重新加载应用。",
              "Your local JSON shortcut files are safe. Try recovering the view or reloading the app.",
            )}
          </p>
          <pre
            className="qp-mono m-0 max-h-32 overflow-auto rounded p-2 text-xs whitespace-pre-wrap"
            style={{
              backgroundColor: "var(--qp-bg-subpanel)",
              color: "var(--qp-status-danger)",
            }}
          >
            {error.message || String(error)}
          </pre>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              className="qp-btn qp-btn-primary qp-btn-sm"
              onClick={this.handleReset}
            >
              {t("重试恢复", "Try again")}
            </button>
            <button
              type="button"
              className="qp-btn qp-btn-secondary qp-btn-sm"
              onClick={this.handleReload}
            >
              {t("刷新界面", "Reload")}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
