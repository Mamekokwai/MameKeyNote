import { APP_BRAND_NAME, APP_VERSION } from "@mamekeynote/core";
import type { DeviceSettings } from "./deviceSettings.js";

export interface DiagnosticsInput {
  readonly appVersion?: string;
  readonly osInfo?: string;
  readonly runtimeInfo?: string;
  readonly isPortable?: boolean;
  readonly isCustomDataDir?: boolean;
  readonly dataDir?: string | null;
  readonly deviceSettings?: DeviceSettings | null;
  readonly recentErrors?: readonly string[];
  readonly locale?: "zh" | "en";
}

/**
 * 对本地路径与文本中的用户名及敏感目录进行脱敏处理，避免粘贴到公开 Issue 时泄露隐私。
 * 示例：
 * - `C:\Users\Alice\AppData\Roaming\MameKeyNote` -> `C:\Users\<user>\AppData\Roaming\MameKeyNote`
 * - `/Users/alice/Documents/Vault` -> `/Users/<user>/Documents/Vault`
 * - `/home/alice/.config/mamekeynote` -> `/home/<user>/.config/mamekeynote`
 */
export function sanitizeLocalPath(
  input: string,
  placeholder = "<user>",
): string {
  if (!input) return "";
  return input
    .replace(/([A-Za-z]:\\Users\\)([^\\/\r\n]+)/gi, `$1${placeholder}`)
    .replace(/([A-Za-z]:\/Users\/)([^\\/\r\n]+)/gi, `$1${placeholder}`)
    .replace(/(\/Users\/)([^\\/\r\n]+)/g, `$1${placeholder}`)
    .replace(/(\/home\/)([^\\/\r\n]+)/g, `$1${placeholder}`)
    .replace(/(\\\\[^\\/\r\n]+\\Users\\)([^\\/\r\n]+)/gi, `$1${placeholder}`);
}

/** 从 User-Agent 提取 WebView2 / Chromium / 浏览器版本，不包含个人隐私。 */
export function parseRuntimeVersionFromUa(ua: string): string {
  if (!ua) return "Unknown";
  const edg = ua.match(/Edg(?:A|iOS)?\/([\d.]+)/);
  if (edg?.[1]) return `WebView2 / Edge ${edg[1]}`;
  const chrome = ua.match(/Chrome\/([\d.]+)/);
  if (chrome?.[1]) return `Chromium ${chrome[1]}`;
  const safari = ua.match(/Version\/([\d.]+).*Safari/);
  if (safari?.[1]) return `Safari ${safari[1]}`;
  const firefox = ua.match(/Firefox\/([\d.]+)/);
  if (firefox?.[1]) return `Firefox ${firefox[1]}`;
  return "Web Runtime";
}

/** 构建已脱敏的诊断信息 Markdown 文本，便于用户直接粘贴到问题反馈。 */
export function buildDiagnosticsReport(input: DiagnosticsInput): string {
  const isZh = input.locale !== "en";
  const placeholder = isZh ? "<用户>" : "<user>";
  const version = input.appVersion ?? APP_VERSION;
  const osInfo = input.osInfo?.trim() || (isZh ? "未知系统" : "Unknown OS");
  const runtimeInfo =
    input.runtimeInfo?.trim() || (isZh ? "未知运行时" : "Unknown Runtime");

  const dataDirMode = input.isPortable
    ? isZh
      ? "便携模式 (exe 同级 Data)"
      : "Portable (Data next to exe)"
    : input.isCustomDataDir
      ? isZh
        ? "自定义目录"
        : "Custom directory"
      : isZh
        ? "默认目录"
        : "Default directory";

  const sanitizedDir = input.dataDir
    ? sanitizeLocalPath(input.dataDir, placeholder)
    : "";

  const settings = input.deviceSettings;
  const settingsSummary = settings
    ? [
        `locale=${settings.locale}`,
        `uiScale=${settings.uiScale}%`,
        `nav=${settings.navPosition}`,
        `keycap=${settings.keycapStyle}/${settings.boundKeyStyle}`,
        `compact=${settings.compactMode}`,
        `compactList=${settings.compactList}`,
      ].join(", ")
    : isZh
      ? "默认"
      : "Default";

  const recentErrors = (input.recentErrors ?? [])
    .slice(-20)
    .map((line) => sanitizeLocalPath(line.trim(), placeholder))
    .filter(Boolean);

  const lines: string[] = [
    `### ${APP_BRAND_NAME} ${isZh ? "诊断信息" : "Diagnostics"}`,
    `- ${isZh ? "版本" : "Version"}: v${version}`,
    `- ${isZh ? "系统" : "OS"}: ${sanitizeLocalPath(osInfo, placeholder)}`,
    `- ${isZh ? "运行时 / WebView2" : "Runtime / WebView2"}: ${runtimeInfo}`,
    `- ${isZh ? "数据目录" : "Data Directory"}: ${dataDirMode}${sanitizedDir ? ` (${sanitizedDir})` : ""}`,
    `- ${isZh ? "设备设置摘要" : "Settings Summary"}: ${settingsSummary}`,
  ];

  if (recentErrors.length > 0) {
    lines.push(
      `- ${isZh ? `最近错误日志（${recentErrors.length} 条）` : `Recent Error Logs (${recentErrors.length})`}:`,
    );
    lines.push("```text");
    lines.push(...recentErrors);
    lines.push("```");
  }

  return lines.join("\n");
}
