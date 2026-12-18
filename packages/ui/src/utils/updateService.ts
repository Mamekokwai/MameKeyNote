const UPDATE_CONFIG_KEY = "mamekeynote.update_config.v1";

export const APP_VERSION = "0.2.7";
export const APP_BRAND_NAME = "MameKeyNote";
export const APP_SUBTITLE = "快捷键可视化记录工具";

/** 官网稳定下载地址前缀：独立于 releases 部署目录，不随站点发布切换。 */
export const OFFICIAL_DOWNLOAD_BASE_URL =
  "https://mamekeynote.nywerya.xyz/downloads";

/**
 * 当前桌面端 Windows 安装包信息，随每次发布同步更新。
 * 文件名带版本号、旧版本保留在官网 downloads/ 以便回滚。
 */
export const DESKTOP_INSTALLER = {
  version: "0.2.7",
  windowsFileName: "MameKeyNote_0.2.7_x64-setup.exe",
  sha256: "37e019c8a31c7f9aa33335f1766b6540140b3d352589cf9ebe2105bee5f34ba7",
} as const;

/** 拼接官网安装包下载地址。 */
export function officialDownloadUrl(fileName: string): string {
  return `${OFFICIAL_DOWNLOAD_BASE_URL}/${encodeURIComponent(fileName)}`;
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
    releaseRepo: "Mamekokwai/MameKeyNote",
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
 * 从最新 Release 的 assets 推导 Windows 安装包地址与 SHA256。
 * 优先官网 downloads/ 作为下载源、精确到文件的 GitHub 直链作为备用；
 * 找不到安装包时退化为按版本号拼接文件名，并留空校验值（仅支持手动下载）。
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
      ? normalizedDigest
      : "";
    return {
      downloadUrl: installer.browser_download_url,
      fallbackUrl: officialDownloadUrl(installer.name),
      sha256,
      installerFileName: installer.name,
    };
  }

  const fallbackName = `MameKeyNote_${latestTag}_x64-setup.exe`;
  return {
    downloadUrl: data.html_url ?? officialDownloadUrl(fallbackName),
    fallbackUrl: undefined,
    sha256: "",
    installerFileName: fallbackName,
  };
}

/**
 * 检查配置的 GitHub Releases 公开仓库是否存在新版本。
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
  const timer = globalThis.setTimeout(() => controller.abort(), 7000);
  try {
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
    // 下载地址与校验值均从最新 Release 的 assets 推导，而非客户端内置常量。
    const installer = resolveInstallerFromRelease(data, latestTag);

    if (compareSemver(latestTag, APP_VERSION) > 0) {
      return {
        status: "available",
        currentVersion: APP_VERSION,
        latestVersion: latestTag,
        publishedAt: data.published_at,
        releaseNotes: data.body?.trim() || "包含功能优化与问题修复。",
        downloadUrl: installer.downloadUrl,
        fallbackUrl: installer.fallbackUrl,
        sha256: installer.sha256,
        installerFileName: installer.installerFileName,
        message: `发现新版本 v${latestTag}，可前往下载安装包更新。`,
      };
    }

    return {
      status: "up-to-date",
      currentVersion: APP_VERSION,
      latestVersion: latestTag,
      publishedAt: data.published_at,
      downloadUrl: installer.downloadUrl,
      fallbackUrl: installer.fallbackUrl,
      sha256: installer.sha256,
      installerFileName: installer.installerFileName,
      message: `当前 v${APP_VERSION} 已是最新版本（线上最新 v${latestTag}）。`,
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      status: "error",
      currentVersion: APP_VERSION,
      message: `检查更新失败：${detail}`,
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}
