import {
  APP_BRAND_NAME,
  APP_SUBTITLE,
  APP_VERSION,
  DESKTOP_INSTALLER,
  OFFICIAL_DOWNLOAD_BASE_URL,
  PROJECT_REPO_SLUG,
} from "@mamekeynote/core";

export {
  APP_BRAND_NAME,
  APP_SUBTITLE,
  APP_VERSION,
  DESKTOP_INSTALLER,
  OFFICIAL_DOWNLOAD_BASE_URL,
};

const UPDATE_CONFIG_KEY = "mamekeynote.update_config.v1";

/** 拼接官网安装包下载地址。 */
export function officialDownloadUrl(fileName: string): string {
  return `${OFFICIAL_DOWNLOAD_BASE_URL}/${encodeURIComponent(fileName)}`;
}

/** 官网最新版本清单地址（用于稳定版优先检查更新，彻底避免 GitHub API 匿名 403 限流）。 */
export const OFFICIAL_LATEST_MANIFEST_URL = `${OFFICIAL_DOWNLOAD_BASE_URL}/latest.json`;

/** 官网 `/downloads/latest.json` 清单结构。 */
export interface OfficialLatestManifest {
  readonly schemaVersion?: number;
  readonly version?: string;
  readonly publishedAt?: string;
  readonly installerFileName?: string;
  readonly downloadUrl?: string;
  readonly sha256?: string;
  readonly fallbackUrl?: string;
  readonly releaseNotes?: string;
}

export type UpdateChannel = "stable" | "beta";

export interface UpdateChannelConfig {
  /** 公开分发仓库地址（格式 owner/repo，留空表示暂未配置） */
  readonly releaseRepo: string;
  readonly channel: UpdateChannel;
}

export type UpdateCheckStatus =
  | "idle"
  | "checking"
  | "unconfigured"
  | "up-to-date"
  | "available"
  | "error";

export interface UpdateCheckResult {
  readonly status: UpdateCheckStatus;
  readonly currentVersion: string;
  readonly latestVersion?: string;
  readonly publishedAt?: string;
  readonly releaseNotes?: string;
  /** 官网安装包的稳定下载地址（优先）。 */
  readonly downloadUrl?: string;
  /** GitHub Release 页面，作为官网不可达时的备用链接。 */
  readonly fallbackUrl?: string;
  /** 官网安装包的 SHA256 校验值。 */
  readonly sha256?: string;
  /** 最新 Release 实际匹配到的安装包文件名。 */
  readonly installerFileName?: string;
  readonly message: string;
}

export type UpdateFetcher = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

/** 应用内下载的进度阶段。 */
export type UpdateInstallPhase =
  | "downloading"
  | "verifying"
  | "installing"
  | "done";

export interface UpdateInstallProgress {
  readonly phase: UpdateInstallPhase;
  readonly downloaded: number;
  readonly total: number;
  /** 0–100；大小未知时为 -1。 */
  readonly percent: number;
}

/**
 * 应用内更新安装器：由宿主（桌面端）注入，packages/ui 保持零 Tauri 依赖。
 * Web / Obsidian 环境不注入，退化为直接打开下载链接。
 */
export interface UpdateInstaller {
  /**
   * 下载并静默安装指定安装包。实现方须校验 sha256 后再安装。
   * @returns 正常返回表示已触发安装；抛出异常表示失败，错误信息用于展示。
   */
  install(input: {
    readonly url: string;
    readonly fallbackUrl?: string;
    readonly sha256: string;
    readonly fileName: string;
    onProgress?: (progress: UpdateInstallProgress) => void;
  }): Promise<void>;
}

export function loadUpdateConfig(): UpdateChannelConfig {
  const defaults: UpdateChannelConfig = {
    releaseRepo: PROJECT_REPO_SLUG,
    channel: "stable",
  };
  if (typeof localStorage === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(UPDATE_CONFIG_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<UpdateChannelConfig>;
    return {
      releaseRepo:
        typeof parsed.releaseRepo === "string"
          ? parsed.releaseRepo.trim()
          : "",
      channel: parsed.channel === "beta" ? "beta" : "stable",
    };
  } catch {
    return defaults;
  }
}

export function saveUpdateConfig(config: UpdateChannelConfig): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(UPDATE_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .replace(/^v/i, "")
      .split("-")[0]!
      .split(".")
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export interface GitHubReleaseResponse {
  readonly tag_name?: string;
  readonly html_url?: string;
  readonly published_at?: string;
  readonly body?: string;
  readonly prerelease?: boolean;
  readonly assets?: readonly {
    readonly name: string;
    readonly browser_download_url: string;
    /** GitHub API 实际返回形如 `sha256:<64位十六进制>`。 */
    readonly digest?: string;
  }[];
}

/** 由最新 Release 推导出的安装包下载地址与校验信息。 */
export interface ReleaseInstallerInfo {
  readonly downloadUrl: string;
  readonly fallbackUrl: string | undefined;
  readonly sha256: string;
  /** 实际匹配到的安装包文件名，供应用内安装器命名使用。 */
  readonly installerFileName: string;
}

const SHA256_PATTERN = /^[0-9a-fA-F]{64}$/;
const INSTALLER_ASSET_PATTERN = /^MameKeyNote_.*-setup\.exe$/i;

/**
 * 从 `.sha256` 清单文件（`sha256sum` 标准格式）或 Release Notes 文本中提取 64 位小写 SHA256。
 */
export function extractSha256FromText(
  raw: string,
  expectedFileName?: string,
): string {
  const text = raw.trim();
  if (!text) return "";

  // 1) 标准 sha256sum 清单行："<64hex>  MameKeyNote_0.3.2_x64-setup.exe" 或纯 64 位 hex
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const lineMatch = trimmed.match(/^([0-9a-fA-F]{64})(?:\s+\*?(.+))?$/);
    if (lineMatch) {
      const hash = lineMatch[1]!.toLowerCase();
      const filePart = lineMatch[2]?.trim();
      if (
        !expectedFileName ||
        !filePart ||
        filePart.toLowerCase() === expectedFileName.toLowerCase()
      ) {
        return hash;
      }
    }
  }

  // 2) Release Notes 中显式标注的 SHA256 = `...` 或 sha256: ...
  const bodyMatch = text.match(/sha256\s*[:=]\s*`?([0-9a-fA-F]{64})`?/i);
  return bodyMatch ? bodyMatch[1]!.toLowerCase() : "";
}

/**
 * 从最新 Release 推导 Windows 安装包地址与 SHA256。
 * - 若 Release 自身附带 `.exe` 资产（历史版本或自定义源），优先使用资产直链，官网 downloads/ 为备用；
 * - 若 Release 仅含 Obsidian 插件三件套（0.3.0+ 合规发布形态），直接推导官网 downloads/ 安装包直链，
 *   并尝试从 Release Notes 提取 SHA256（未命中时后续由 `.sha256` 清单补齐）。
 */
export function resolveInstallerFromRelease(
  data: GitHubReleaseResponse,
  latestTag: string,
): ReleaseInstallerInfo {
  const assets = data.assets ?? [];
  const installer =
    assets.find((asset) => INSTALLER_ASSET_PATTERN.test(asset.name)) ??
    assets.find((asset) => /\.exe$/i.test(asset.name));

  if (installer) {
    const normalizedDigest = (installer.digest ?? "").replace(/^sha256:/i, "");
    const sha256 = SHA256_PATTERN.test(normalizedDigest)
      ? normalizedDigest.toLowerCase()
      : "";
    return {
      downloadUrl: installer.browser_download_url,
      fallbackUrl: officialDownloadUrl(installer.name),
      sha256,
      installerFileName: installer.name,
    };
  }

  const fileName = `MameKeyNote_${latestTag}_x64-setup.exe`;
  const bodySha256 = extractSha256FromText(data.body ?? "", fileName);
  return {
    downloadUrl: officialDownloadUrl(fileName),
    fallbackUrl: data.html_url,
    sha256: bodySha256,
    installerFileName: fileName,
  };
}

function buildUpdateResultFromFields(input: {
  readonly latestVersion: string;
  readonly publishedAt?: string;
  readonly releaseNotes?: string;
  readonly downloadUrl: string;
  readonly fallbackUrl?: string;
  readonly sha256: string;
  readonly installerFileName: string;
}): UpdateCheckResult {
  if (compareSemver(input.latestVersion, APP_VERSION) > 0) {
    return {
      status: "available",
      currentVersion: APP_VERSION,
      latestVersion: input.latestVersion,
      publishedAt: input.publishedAt,
      releaseNotes: input.releaseNotes?.trim() || "包含功能优化与问题修复。",
      downloadUrl: input.downloadUrl,
      fallbackUrl: input.fallbackUrl,
      sha256: input.sha256,
      installerFileName: input.installerFileName,
      message: `发现新版本 v${input.latestVersion}，可前往下载安装包更新。`,
    };
  }

  return {
    status: "up-to-date",
    currentVersion: APP_VERSION,
    latestVersion: input.latestVersion,
    publishedAt: input.publishedAt,
    downloadUrl: input.downloadUrl,
    fallbackUrl: input.fallbackUrl,
    sha256: input.sha256,
    installerFileName: input.installerFileName,
    message: `当前 v${APP_VERSION} 已是最新版本（线上最新 v${input.latestVersion}）。`,
  };
}

async function tryCheckOfficialManifest(
  repo: string,
  fetchImpl: UpdateFetcher,
  signal: AbortSignal,
): Promise<UpdateCheckResult | null> {
  try {
    const res = await fetchImpl(OFFICIAL_LATEST_MANIFEST_URL, {
      signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;

    const data = (await res.json()) as OfficialLatestManifest | null;
    const rawVersion =
      typeof data?.version === "string"
        ? data.version.replace(/^v/i, "").trim()
        : "";
    if (!rawVersion || !/^\d+\.\d+\.\d+/.test(rawVersion)) {
      return null;
    }

    const installerFileName =
      typeof data?.installerFileName === "string" && data.installerFileName.trim()
        ? data.installerFileName.trim()
        : `MameKeyNote_${rawVersion}_x64-setup.exe`;
    const downloadUrl =
      typeof data?.downloadUrl === "string" && data.downloadUrl.trim()
        ? data.downloadUrl.trim()
        : officialDownloadUrl(installerFileName);
    const rawSha =
      typeof data?.sha256 === "string"
        ? data.sha256.replace(/^sha256:/i, "").trim()
        : "";
    const sha256 = SHA256_PATTERN.test(rawSha) ? rawSha.toLowerCase() : "";
    const fallbackUrl =
      typeof data?.fallbackUrl === "string" && data.fallbackUrl.trim()
        ? data.fallbackUrl.trim()
        : `https://github.com/${repo}/releases/tag/${rawVersion}`;

    return buildUpdateResultFromFields({
      latestVersion: rawVersion,
      publishedAt:
        typeof data?.publishedAt === "string" ? data.publishedAt : undefined,
      releaseNotes:
        typeof data?.releaseNotes === "string" ? data.releaseNotes : undefined,
      downloadUrl,
      fallbackUrl,
      sha256,
      installerFileName,
    });
  } catch {
    return null;
  }
}

/**
 * 检查应用是否存在新版本：
 * - 官方仓库稳定版优先读取官网 `/downloads/latest.json`（无速率限制、国内直连稳定）；
 * - 官网清单不可达、测试版通道或自定义分发仓库时，自动回退至 GitHub Releases API。
 * 保持 packages/ui 零 Tauri 依赖，网络请求默认使用 fetch，支持外部注入。
 */
export async function checkForAppUpdate(
  config: UpdateChannelConfig,
  fetchImpl: UpdateFetcher = fetch,
): Promise<UpdateCheckResult> {
  const repo = config.releaseRepo.trim();
  if (!repo) {
    return {
      status: "unconfigured",
      currentVersion: APP_VERSION,
      message:
        "尚未配置 GitHub Releases 公开分发仓库地址（已预留版本比对与下载接口）。",
    };
  }

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    return {
      status: "error",
      currentVersion: APP_VERSION,
      message:
        '仓库格式无效，请输入 "owner/repo" 格式（例如 zero/mamekeynote-releases）。',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    // 1. 官方仓库稳定版优先读取官网版本清单，彻底规避 GitHub API 匿名 403 限流
    if (
      config.channel === "stable" &&
      repo.toLowerCase() === PROJECT_REPO_SLUG.toLowerCase()
    ) {
      const officialResult = await tryCheckOfficialManifest(
        repo,
        fetchImpl,
        controller.signal,
      );
      if (officialResult) {
        return officialResult;
      }
    }

    // 2. 备用 / 测试版 / 自定义仓库：请求 GitHub Releases API
    const endpoint =
      config.channel === "beta"
        ? `https://api.github.com/repos/${repo}/releases?per_page=10`
        : `https://api.github.com/repos/${repo}/releases/latest`;
    const res = await fetchImpl(endpoint, {
      signal: controller.signal,
      headers: { Accept: "application/vnd.github+json" },
    });

    if (res.status === 404) {
      return {
        status: "error",
        currentVersion: APP_VERSION,
        message: "未找到公开 Release（仓库不存在或尚未发布首个版本）。",
      };
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    let data: GitHubReleaseResponse | undefined;
    if (config.channel === "beta") {
      const list = (await res.json()) as GitHubReleaseResponse[];
      data = list[0];
    } else {
      data = (await res.json()) as GitHubReleaseResponse;
    }

    if (!data || !data.tag_name) {
      return {
        status: "error",
        currentVersion: APP_VERSION,
        message: "仓库暂无可解析的 Release 版本信息。",
      };
    }

    const latestTag = data.tag_name.replace(/^v/i, "").trim() || APP_VERSION;
    // 下载地址与校验值均从最新 Release 与官网 downloads/ 推导，而非客户端内置常量。
    const baseInstaller = resolveInstallerFromRelease(data, latestTag);
    let resolvedSha256 = baseInstaller.sha256;
    if (!resolvedSha256 && /\.exe$/i.test(baseInstaller.downloadUrl)) {
      try {
        const shaRes = await fetchImpl(`${baseInstaller.downloadUrl}.sha256`, {
          signal: controller.signal,
        });
        if (shaRes.ok) {
          resolvedSha256 = extractSha256FromText(
            await shaRes.text(),
            baseInstaller.installerFileName,
          );
        }
      } catch {
        // 浏览器/WebView2 若受 CORS 限制无法直接读取 .sha256，交由桌面端 Rust 更新器拉取校验。
      }
    }

    return buildUpdateResultFromFields({
      latestVersion: latestTag,
      publishedAt: data.published_at,
      releaseNotes: data.body,
      downloadUrl: baseInstaller.downloadUrl,
      fallbackUrl: baseInstaller.fallbackUrl,
      sha256: resolvedSha256,
      installerFileName: baseInstaller.installerFileName,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      status: "error",
      currentVersion: APP_VERSION,
      message: `检查更新失败：${detail}`,
    };
  } finally {
    window.clearTimeout(timer);
  }
}
