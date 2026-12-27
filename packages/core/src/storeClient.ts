import {
  STORE_DOMESTIC_MIRROR_BASE_URL,
  STORE_GITHUB_RAW_BASE_URL,
  STORE_JSDELIVR_BASE_URL,
  STORE_REPO_SLUG,
  STORE_REPOSITORY_URL,
} from "./generated/appMeta.js";
import {
  computeContentHashFromBytes,
  computeContentHashFromUtf8,
  normalizeContentHash,
} from "./sha256.js";
import {
  getStoreEntryCategoryTags,
  parseStoreIndexJson,
  parseStoreKeymapJson,
  validateStoreIndex,
  type StoreCategory,
  type StoreIndex,
  type StoreIndexEntry,
  type StoreKeymapDocument,
  type StorePlatform,
} from "./storeSchema.js";

export interface StoreSource {
  readonly id: string;
  readonly label: string;
  readonly labelEn: string;
  /** 必须是完整的 HTTPS 基础地址（不带尾部斜杠），例如 https://mamekeynote.nywerya.xyz/keymaps */
  readonly baseUrl: string;
}

export const KEYMAPS_REPOSITORY_SLUG = STORE_REPO_SLUG;
export const KEYMAPS_REPOSITORY_URL = STORE_REPOSITORY_URL;

export const DEFAULT_STORE_SOURCES: readonly StoreSource[] = [
  {
    id: "domestic-mirror",
    label: "国内镜像",
    labelEn: "Domestic Mirror",
    baseUrl: STORE_DOMESTIC_MIRROR_BASE_URL,
  },
  {
    id: "jsdelivr-cdn",
    label: "jsDelivr CDN",
    labelEn: "jsDelivr CDN",
    baseUrl: STORE_JSDELIVR_BASE_URL,
  },
  {
    id: "github-raw",
    label: "GitHub Raw",
    labelEn: "GitHub Raw",
    baseUrl: STORE_GITHUB_RAW_BASE_URL,
  },
] as const;

export interface StoreCacheStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export type StoreFetcher = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

export interface StoreClientOptions {
  readonly sources?: readonly StoreSource[];
  readonly fetcher?: StoreFetcher;
  readonly cache?: StoreCacheStorage;
  /** 索引缓存有效期（毫秒），默认 30 分钟 */
  readonly indexTtlMs?: number;
  /** 每个源单次请求超时（毫秒），默认 5 秒 */
  readonly timeoutMs?: number;
  /** 阶梯竞速延迟（毫秒）：首选源超过该时间未返回时并发拉起其余源，默认 300ms；设 0 可立即全源并发 */
  readonly hedgeDelayMs?: number;
  /** 可注入时钟用于单测 */
  readonly now?: () => number;
}

export type StoreAttemptReason =
  | "timeout"
  | "network-error"
  | "http-error"
  | "invalid-utf8"
  | "hash-mismatch"
  | "stale-index"
  | "validation-error"
  | "entry-missing";

export interface StoreFetchAttempt {
  readonly sourceId: string;
  readonly url: string;
  readonly stage: "index" | "keymap" | "refresh-index" | "refresh-keymap";
  readonly ok: boolean;
  readonly status?: number;
  readonly reason?: StoreAttemptReason;
  readonly expectedHash?: string;
  readonly actualHash?: string;
  readonly detail?: string;
}

export class StoreFetchError extends Error {
  readonly attempts: readonly StoreFetchAttempt[];

  constructor(message: string, attempts: readonly StoreFetchAttempt[]) {
    super(message);
    this.name = "StoreFetchError";
    this.attempts = attempts;
  }
}

export interface StoreIndexFetchResult {
  readonly index: StoreIndex;
  readonly sourceId: string;
  readonly fromCache: boolean;
  /** 仅当所有远程源失败或均落后于本地新缓存而回退旧缓存时为 true，UI 必须明确提示用户 */
  readonly isStaleCache: boolean;
  readonly cachedAt: string;
  readonly attempts: readonly StoreFetchAttempt[];
  readonly staleReason?: string;
}

export interface StoreKeymapFetchResult {
  readonly document: StoreKeymapDocument;
  readonly indexEntry: StoreIndexEntry;
  /** 当因哈希/版本不一致触发自动刷新索引并成功获取新版本时，返回最新索引供 UI 同步 */
  readonly updatedIndex?: StoreIndex;
  readonly sourceId: string;
  readonly fromCache: boolean;
  /** 仅当所有远程源失败并回退到旧缓存时为 true，UI 必须明确提示用户 */
  readonly isStaleCache: boolean;
  readonly cachedAt: string;
  readonly indexRefreshed: boolean;
  readonly attempts: readonly StoreFetchAttempt[];
  readonly staleReason?: string;
}

const INDEX_CACHE_KEY = "mamekeynote.store.index.v1";
const KEYMAP_CACHE_PREFIX = "mamekeynote.store.keymap.v1.";
const FASTEST_SOURCE_CACHE_KEY = "mamekeynote.store.fastestSource.v1";
const DEFAULT_INDEX_TTL_MS = 30 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_HEDGE_DELAY_MS = 300;

interface CachedIndexRecord {
  readonly index: StoreIndex;
  readonly cachedAt: string;
  readonly cachedAtMs: number;
  readonly sourceId: string;
}

interface CachedKeymapRecord {
  readonly rawJson: string;
  readonly contentHash: string;
  readonly revision: number;
  readonly cachedAt: string;
  readonly sourceId: string;
  readonly indexEntry: StoreIndexEntry;
}

export function createMemoryStoreCache(): StoreCacheStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

export function createBrowserStoreCache(): StoreCacheStorage {
  const fallback = createMemoryStoreCache();
  return {
    getItem(key) {
      if (typeof localStorage !== "undefined") {
        try {
          return localStorage.getItem(key);
        } catch {
          return fallback.getItem(key);
        }
      }
      return fallback.getItem(key);
    },
    setItem(key, value) {
      if (typeof localStorage !== "undefined") {
        try {
          localStorage.setItem(key, value);
          return;
        } catch {
          fallback.setItem(key, value);
          return;
        }
      }
      fallback.setItem(key, value);
    },
    removeItem(key) {
      if (typeof localStorage !== "undefined") {
        try {
          localStorage.removeItem(key);
          return;
        } catch {
          fallback.removeItem?.(key);
          return;
        }
      }
      fallback.removeItem?.(key);
    },
  };
}

function joinSourceUrl(baseUrl: string, relPath: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const cleanRel = relPath.replace(/^\/+/, "");
  return `${cleanBase}/${cleanRel}`;
}

function orderSources(
  sources: readonly StoreSource[],
  preferredSourceId?: string,
): StoreSource[] {
  if (!preferredSourceId) return [...sources];
  const preferred = sources.find((s) => s.id === preferredSourceId);
  if (!preferred) return [...sources];
  return [preferred, ...sources.filter((s) => s.id !== preferredSourceId)];
}

function parseTimestampMs(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

function isIndexOlderThan(candidate: StoreIndex, baseline: StoreIndex): boolean {
  return parseTimestampMs(candidate.generatedAt) < parseTimestampMs(baseline.generatedAt);
}

async function fetchResponseBytes(
  fetcher: StoreFetcher,
  url: string,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<
  | { readonly ok: true; readonly bytes: Uint8Array; readonly status: number }
  | {
      readonly ok: false;
      readonly reason: "timeout" | "network-error" | "http-error";
      readonly status?: number;
      readonly detail: string;
    }
> {
  if (externalSignal?.aborted) {
    return {
      ok: false,
      reason: "network-error",
      detail: "请求已取消",
    };
  }

  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  const onExternalAbort = () => {
    controller?.abort();
  };
  externalSignal?.addEventListener("abort", onExternalAbort, { once: true });
  let timer: ReturnType<typeof setTimeout> | null = null;
  let timedOut = false;

  const doFetch = async (): Promise<
    | { readonly ok: true; readonly bytes: Uint8Array; readonly status: number }
    | {
        readonly ok: false;
        readonly reason: "timeout" | "network-error" | "http-error";
        readonly status?: number;
        readonly detail: string;
      }
  > => {
    try {
      const res = await fetcher(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (!res.ok) {
        return {
          ok: false,
          reason: "http-error",
          status: res.status,
          detail: `HTTP ${res.status}`,
        };
      }

      let bytes: Uint8Array;
      if (typeof res.arrayBuffer === "function") {
        const buf = await res.arrayBuffer();
        bytes = new Uint8Array(buf);
      } else {
        const text = await res.text();
        bytes = new TextEncoder().encode(text);
      }

      return { ok: true, bytes, status: res.status };
    } catch (error) {
      if (timedOut) {
        return {
          ok: false,
          reason: "timeout",
          detail: `请求超时（>${timeoutMs}ms）`,
        };
      }
      const detail = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        reason: "network-error",
        detail,
      };
    }
  };

  try {
    if (timeoutMs <= 0) {
      return await doFetch();
    }
    const timeoutPromise = new Promise<{
      readonly ok: false;
      readonly reason: "timeout";
      readonly detail: string;
    }>((resolve) => {
      timer = setTimeout(() => {
        timedOut = true;
        controller?.abort();
        resolve({
          ok: false,
          reason: "timeout",
          detail: `请求超时（>${timeoutMs}ms）`,
        });
      }, timeoutMs);
    });

    return await Promise.race([doFetch(), timeoutPromise]);
  } finally {
    externalSignal?.removeEventListener("abort", onExternalAbort);
    if (timer !== null) {
      clearTimeout(timer);
    }
  }
}

function decodeUtf8Strict(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export interface StoreClient {
  readonly sources: readonly StoreSource[];
  fetchIndex(options?: {
    readonly forceRefresh?: boolean;
    readonly timeoutMs?: number;
  }): Promise<StoreIndexFetchResult>;
  fetchKeymap(
    entry: StoreIndexEntry,
    options?: {
      readonly preferredSourceId?: string;
      readonly forceRefresh?: boolean;
      readonly timeoutMs?: number;
    },
  ): Promise<StoreKeymapFetchResult>;
  readCachedIndex(): CachedIndexRecord | null;
  readCachedKeymap(id: string): {
    readonly document: StoreKeymapDocument;
    readonly record: CachedKeymapRecord;
  } | null;
}

export function createStoreClient(options: StoreClientOptions = {}): StoreClient {
  const sources =
    options.sources && options.sources.length > 0
      ? [...options.sources]
      : [...DEFAULT_STORE_SOURCES];
  const fetcher: StoreFetcher =
    options.fetcher ??
    ((input, init) => {
      if (typeof fetch !== "function") {
        return Promise.reject(new Error("当前环境缺少 fetch 实现"));
      }
      return fetch(input, init);
    });
  const cache = options.cache ?? createBrowserStoreCache();
  const indexTtlMs = options.indexTtlMs ?? DEFAULT_INDEX_TTL_MS;
  const defaultTimeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const hedgeDelayMs = options.hedgeDelayMs ?? DEFAULT_HEDGE_DELAY_MS;
  const now = options.now ?? (() => Date.now());
  let memoryIndex: {
    readonly raw: string;
    readonly record: CachedIndexRecord;
  } | null = null;

  function readFastestSourceId(): string | undefined {
    const id = cache.getItem(FASTEST_SOURCE_CACHE_KEY);
    if (!id) return undefined;
    return sources.some((s) => s.id === id) ? id : undefined;
  }

  function writeFastestSourceId(sourceId: string): void {
    if (sources.some((s) => s.id === sourceId)) {
      cache.setItem(FASTEST_SOURCE_CACHE_KEY, sourceId);
    }
  }

  function readCachedIndex(): CachedIndexRecord | null {
    const raw = cache.getItem(INDEX_CACHE_KEY);
    if (!raw) {
      memoryIndex = null;
      return null;
    }
    if (memoryIndex && memoryIndex.raw === raw) {
      return memoryIndex.record;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<CachedIndexRecord>;
      if (
        !parsed ||
        typeof parsed.cachedAt !== "string" ||
        typeof parsed.cachedAtMs !== "number" ||
        typeof parsed.sourceId !== "string"
      ) {
        return null;
      }
      const validated = validateStoreIndex(parsed.index);
      const record: CachedIndexRecord = {
        index: validated,
        cachedAt: parsed.cachedAt,
        cachedAtMs: parsed.cachedAtMs,
        sourceId: parsed.sourceId,
      };
      memoryIndex = { raw, record };
      return record;
    } catch {
      return null;
    }
  }

  /**
   * 仅当新索引 generatedAt 不早于已有缓存时才覆写缓存，
   * 防止滞后的 CDN 节点（如尚未刷新的 jsDelivr）用旧索引覆盖较新的本地缓存。
   */
  function writeCachedIndexIfNotOlder(
    index: StoreIndex,
    sourceId: string,
  ): { readonly written: boolean; readonly cachedAt: string } {
    const existing = readCachedIndex();
    if (existing && isIndexOlderThan(index, existing.index)) {
      return { written: false, cachedAt: existing.cachedAt };
    }
    const nowMs = now();
    const cachedAt = new Date(nowMs).toISOString();
    const record: CachedIndexRecord = {
      index,
      cachedAt,
      cachedAtMs: nowMs,
      sourceId,
    };
    const serialized = JSON.stringify(record);
    cache.setItem(INDEX_CACHE_KEY, serialized);
    memoryIndex = { raw: serialized, record };
    return { written: true, cachedAt };
  }

  function readCachedKeymap(id: string): {
    readonly document: StoreKeymapDocument;
    readonly record: CachedKeymapRecord;
  } | null {
    const raw = cache.getItem(`${KEYMAP_CACHE_PREFIX}${id}`);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<CachedKeymapRecord>;
      if (
        !parsed ||
        typeof parsed.rawJson !== "string" ||
        typeof parsed.contentHash !== "string" ||
        typeof parsed.cachedAt !== "string" ||
        typeof parsed.sourceId !== "string" ||
        !parsed.indexEntry
      ) {
        return null;
      }
      const normalizedExpected = normalizeContentHash(parsed.contentHash);
      if (!normalizedExpected) return null;

      // 读缓存时再次核验 SHA-256 与 Schema，防篡改或损坏
      const actualHash = computeContentHashFromUtf8(parsed.rawJson);
      if (actualHash !== normalizedExpected) {
        return null;
      }
      const storeDoc = parseStoreKeymapJson(parsed.rawJson);
      if (storeDoc.meta.id !== id) {
        return null;
      }
      return {
        document: storeDoc,
        record: {
          rawJson: parsed.rawJson,
          contentHash: normalizedExpected,
          revision: storeDoc.meta.revision,
          cachedAt: parsed.cachedAt,
          sourceId: parsed.sourceId,
          indexEntry: parsed.indexEntry,
        },
      };
    } catch {
      return null;
    }
  }

  function writeCachedKeymap(
    rawJson: string,
    indexEntry: StoreIndexEntry,
    sourceId: string,
  ): string {
    const cachedAt = new Date(now()).toISOString();
    const record: CachedKeymapRecord = {
      rawJson,
      contentHash: indexEntry.contentHash.toLowerCase(),
      revision: indexEntry.revision,
      cachedAt,
      sourceId,
      indexEntry,
    };
    cache.setItem(
      `${KEYMAP_CACHE_PREFIX}${indexEntry.id}`,
      JSON.stringify(record),
    );
    return cachedAt;
  }

  async function tryFetchIndexFromSource(
    source: StoreSource,
    stage: "index" | "refresh-index",
    timeoutMs: number,
    attempts: StoreFetchAttempt[],
    baselineIndex?: StoreIndex,
    signal?: AbortSignal,
  ): Promise<StoreIndex | null> {
    const url = joinSourceUrl(source.baseUrl, "index.json");
    const res = await fetchResponseBytes(fetcher, url, timeoutMs, signal);
    if (!res.ok) {
      attempts.push({
        sourceId: source.id,
        url,
        stage,
        ok: false,
        status: res.status,
        reason: res.reason,
        detail: res.detail,
      });
      return null;
    }

    let text: string;
    try {
      text = decodeUtf8Strict(res.bytes);
    } catch (error) {
      attempts.push({
        sourceId: source.id,
        url,
        stage,
        ok: false,
        status: res.status,
        reason: "invalid-utf8",
        detail: error instanceof Error ? error.message : String(error),
      });
      return null;
    }

    try {
      const index = parseStoreIndexJson(text);
      if (baselineIndex && isIndexOlderThan(index, baselineIndex)) {
        attempts.push({
          sourceId: source.id,
          url,
          stage,
          ok: false,
          status: res.status,
          reason: "stale-index",
          detail: `远程索引较旧（${index.generatedAt} < 缓存 ${baselineIndex.generatedAt}），已跳过`,
        });
        return null;
      }
      attempts.push({
        sourceId: source.id,
        url,
        stage,
        ok: true,
        status: res.status,
      });
      return index;
    } catch (error) {
      attempts.push({
        sourceId: source.id,
        url,
        stage,
        ok: false,
        status: res.status,
        reason: "validation-error",
        detail: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  async function tryFetchVerifiedKeymapFromSource(
    source: StoreSource,
    entry: StoreIndexEntry,
    stage: "keymap" | "refresh-keymap",
    timeoutMs: number,
    attempts: StoreFetchAttempt[],
  ): Promise<{ readonly rawJson: string; readonly document: StoreKeymapDocument } | null> {
    const expectedHash = normalizeContentHash(entry.contentHash);
    const url = joinSourceUrl(source.baseUrl, entry.path);
    if (!expectedHash) {
      attempts.push({
        sourceId: source.id,
        url,
        stage,
        ok: false,
        reason: "validation-error",
        detail: `无效的预期 contentHash：${entry.contentHash}`,
      });
      return null;
    }

    const res = await fetchResponseBytes(fetcher, url, timeoutMs);
    if (!res.ok) {
      attempts.push({
        sourceId: source.id,
        url,
        stage,
        ok: false,
        status: res.status,
        reason: res.reason,
        detail: res.detail,
      });
      return null;
    }

    // 1. 严格校验原始字节 SHA-256，不一致绝不写入缓存，直接切下一源
    const actualHash = computeContentHashFromBytes(res.bytes);
    if (actualHash !== expectedHash) {
      attempts.push({
        sourceId: source.id,
        url,
        stage,
        ok: false,
        status: res.status,
        reason: "hash-mismatch",
        expectedHash,
        actualHash,
        detail: `SHA-256 校验失败（预期 ${expectedHash.slice(0, 19)}...，实际 ${actualHash.slice(0, 19)}...）`,
      });
      return null;
    }

    // 2. 解码并执行完整 Schema 校验
    let rawJson: string;
    try {
      rawJson = decodeUtf8Strict(res.bytes);
    } catch (error) {
      attempts.push({
        sourceId: source.id,
        url,
        stage,
        ok: false,
        status: res.status,
        reason: "invalid-utf8",
        detail: error instanceof Error ? error.message : String(error),
      });
      return null;
    }

    try {
      const storeDoc = parseStoreKeymapJson(rawJson);
      if (storeDoc.meta.id !== entry.id) {
        throw new Error(
          `文件 meta.id (${storeDoc.meta.id}) 与索引 ID (${entry.id}) 不一致`,
        );
      }
      attempts.push({
        sourceId: source.id,
        url,
        stage,
        ok: true,
        status: res.status,
      });
      return { rawJson, document: storeDoc };
    } catch (error) {
      attempts.push({
        sourceId: source.id,
        url,
        stage,
        ok: false,
        status: res.status,
        reason: "validation-error",
        detail: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  async function fetchIndex(
    fetchOpts: { readonly forceRefresh?: boolean; readonly timeoutMs?: number } = {},
  ): Promise<StoreIndexFetchResult> {
    const forceRefresh = fetchOpts.forceRefresh === true;
    const timeoutMs = fetchOpts.timeoutMs ?? defaultTimeoutMs;
    const cached = readCachedIndex();

    if (!forceRefresh && cached && now() - cached.cachedAtMs < indexTtlMs) {
      return {
        index: cached.index,
        sourceId: cached.sourceId,
        fromCache: true,
        isStaleCache: false,
        cachedAt: cached.cachedAt,
        attempts: [],
      };
    }

    const attempts: StoreFetchAttempt[] = [];
    const orderedSources = orderSources(sources, readFastestSourceId());

    const winner = await new Promise<{
      readonly index: StoreIndex;
      readonly sourceId: string;
    } | null>((resolve) => {
      const raceController =
        typeof AbortController !== "undefined" ? new AbortController() : null;
      let settled = false;
      let backupsStarted = false;
      let remaining = orderedSources.length;
      let hedgeTimer: ReturnType<typeof setTimeout> | null = null;

      const finish = (
        result: { readonly index: StoreIndex; readonly sourceId: string } | null,
      ) => {
        if (settled) return;
        settled = true;
        if (hedgeTimer !== null) {
          clearTimeout(hedgeTimer);
          hedgeTimer = null;
        }
        if (result) {
          raceController?.abort();
        }
        resolve(result);
      };

      const launchSource = (source: StoreSource) => {
        void tryFetchIndexFromSource(
          source,
          "index",
          timeoutMs,
          attempts,
          cached?.index,
          raceController?.signal,
        ).then((index) => {
          if (settled) return;
          if (index) {
            finish({ index, sourceId: source.id });
            return;
          }
          remaining -= 1;
          if (!backupsStarted && orderedSources.length > 1) {
            startBackups();
          }
          if (remaining <= 0) {
            finish(null);
          }
        });
      };

      const startBackups = () => {
        if (backupsStarted || settled) return;
        backupsStarted = true;
        if (hedgeTimer !== null) {
          clearTimeout(hedgeTimer);
          hedgeTimer = null;
        }
        for (let i = 1; i < orderedSources.length; i += 1) {
          const src = orderedSources[i];
          if (src) launchSource(src);
        }
      };

      if (orderedSources.length === 0) {
        finish(null);
        return;
      }

      launchSource(orderedSources[0]!);
      if (orderedSources.length > 1) {
        if (hedgeDelayMs <= 0) {
          startBackups();
        } else {
          hedgeTimer = setTimeout(startBackups, hedgeDelayMs);
        }
      }
    });

    if (winner) {
      writeFastestSourceId(winner.sourceId);
      const { cachedAt } = writeCachedIndexIfNotOlder(
        winner.index,
        winner.sourceId,
      );
      return {
        index: winner.index,
        sourceId: winner.sourceId,
        fromCache: false,
        isStaleCache: false,
        cachedAt,
        attempts,
      };
    }

    // 全部远程源失败或均落后于本地新缓存：回退并保留本地缓存，绝不用旧版本覆盖新缓存
    if (cached) {
      const allStaleOnly =
        attempts.length > 0 && attempts.every((a) => a.reason === "stale-index");
      return {
        index: cached.index,
        sourceId: cached.sourceId,
        fromCache: true,
        isStaleCache: true,
        cachedAt: cached.cachedAt,
        attempts,
        staleReason: allStaleOnly
          ? "远程数据源版本均早于本地缓存，已保留本地较新缓存"
          : "所有远程数据源均不可用或版本滞后，已回退至本地旧缓存",
      };
    }

    throw new StoreFetchError(
      "无法从任何商店源加载快捷键索引，且本地暂无可用缓存",
      attempts,
    );
  }

  async function fetchKeymap(
    entry: StoreIndexEntry,
    fetchOpts: {
      readonly preferredSourceId?: string;
      readonly forceRefresh?: boolean;
      readonly timeoutMs?: number;
    } = {},
  ): Promise<StoreKeymapFetchResult> {
    const forceRefresh = fetchOpts.forceRefresh === true;
    const timeoutMs = fetchOpts.timeoutMs ?? defaultTimeoutMs;
    const expectedHash = normalizeContentHash(entry.contentHash);

    const cached = readCachedKeymap(entry.id);
    if (
      !forceRefresh &&
      cached &&
      expectedHash &&
      cached.record.contentHash === expectedHash
    ) {
      return {
        document: cached.document,
        indexEntry: entry,
        sourceId: cached.record.sourceId,
        fromCache: true,
        isStaleCache: false,
        cachedAt: cached.record.cachedAt,
        indexRefreshed: false,
        attempts: [],
      };
    }

    const attempts: StoreFetchAttempt[] = [];
    const orderedSources = orderSources(sources, fetchOpts.preferredSourceId);

    // 阶段 1：按传入 entry.contentHash 依次尝试全部源
    for (const source of orderedSources) {
      const verified = await tryFetchVerifiedKeymapFromSource(
        source,
        entry,
        "keymap",
        timeoutMs,
        attempts,
      );
      if (verified) {
        const cachedAt = writeCachedKeymap(verified.rawJson, entry, source.id);
        return {
          document: verified.document,
          indexEntry: entry,
          sourceId: source.id,
          fromCache: false,
          isStaleCache: false,
          cachedAt,
          indexRefreshed: false,
          attempts,
        };
      }
    }

    // 阶段 2：全部源按旧索引均未通过校验/拉取（可能是三源新旧不同步或本地索引过期）
    // 逐源重新拉取最新 index.json（按 generatedAt 拦截滞后旧源，绝不用旧索引覆盖新缓存），
    // 并用对应新 entry.contentHash 拉取一致的键位包，绝不混用新旧版本！
    const baselineCachedIndex = readCachedIndex()?.index;
    for (const indexSource of sources) {
      const freshIndex = await tryFetchIndexFromSource(
        indexSource,
        "refresh-index",
        timeoutMs,
        attempts,
        baselineCachedIndex,
      );
      if (!freshIndex) continue;

      const freshEntry = freshIndex.keymaps.find((item) => item.id === entry.id);
      if (!freshEntry) {
        attempts.push({
          sourceId: indexSource.id,
          url: joinSourceUrl(indexSource.baseUrl, "index.json"),
          stage: "refresh-index",
          ok: false,
          reason: "entry-missing",
          detail: `刷新后的索引中未找到 ${entry.id}`,
        });
        continue;
      }

      const coherentSources = orderSources(sources, indexSource.id);
      for (const fileSource of coherentSources) {
        const verified = await tryFetchVerifiedKeymapFromSource(
          fileSource,
          freshEntry,
          "refresh-keymap",
          timeoutMs,
          attempts,
        );
        if (verified) {
          writeCachedIndexIfNotOlder(freshIndex, indexSource.id);
          const cachedAt = writeCachedKeymap(
            verified.rawJson,
            freshEntry,
            fileSource.id,
          );
          return {
            document: verified.document,
            indexEntry: freshEntry,
            updatedIndex: freshIndex,
            sourceId: fileSource.id,
            fromCache: false,
            isStaleCache: false,
            cachedAt,
            indexRefreshed: true,
            attempts,
          };
        }
      }
    }

    // 阶段 3：全部源（含刷新索引重试）均失败 -> 回退到已通过校验的本地旧缓存并注明 isStaleCache
    if (cached) {
      return {
        document: cached.document,
        indexEntry: cached.record.indexEntry,
        sourceId: cached.record.sourceId,
        fromCache: true,
        isStaleCache: true,
        cachedAt: cached.record.cachedAt,
        indexRefreshed: false,
        attempts,
        staleReason: "所有远程数据源校验失败或不可用，已回退至本地旧缓存",
      };
    }

    throw new StoreFetchError(
      `无法下载或校验快捷键包「${entry.name}」，且本地暂无可用缓存`,
      attempts,
    );
  }

  return {
    sources,
    fetchIndex,
    fetchKeymap,
    readCachedIndex,
    readCachedKeymap,
  };
}

export interface StoreFilterCriteria {
  readonly query?: string;
  readonly category?: StoreCategory | "all";
  /** 可选多选领域标签（非空时覆盖单选 category，命中任意已选领域标签即保留） */
  readonly categories?: readonly StoreCategory[];
  /** 可选精确细分标签筛选（匹配 tags 或 tagsEn，不区分大小写） */
  readonly tag?: string;
  readonly platform?: StorePlatform | "all";
}

export function filterStoreEntries(
  entries: readonly StoreIndexEntry[],
  criteria: StoreFilterCriteria,
): StoreIndexEntry[] {
  const q = (criteria.query ?? "").trim().toLowerCase();
  const category = criteria.category ?? "all";
  const selectedCategories = criteria.categories ?? [];
  const activeTag = (criteria.tag ?? "").trim().toLowerCase();
  const platform = criteria.platform ?? "all";

  return entries.filter((entry) => {
    const entryCats = getStoreEntryCategoryTags(entry);
    if (selectedCategories.length > 0) {
      if (!selectedCategories.some((c) => entryCats.includes(c))) {
        return false;
      }
    } else if (category !== "all" && !entryCats.includes(category)) {
      return false;
    }
    if (activeTag) {
      const allTags = [...entry.tags, ...(entry.tagsEn ?? [])];
      if (!allTags.some((t) => t.toLowerCase() === activeTag)) {
        return false;
      }
    }
    if (platform !== "all" && !entry.platforms.includes(platform)) {
      return false;
    }
    if (!q) return true;

    const haystacks = [
      entry.id,
      entry.app,
      entry.appId,
      entry.name,
      entry.nameEn,
      entry.author,
      entry.sourceNote,
      ...(entry.sourceNoteEn ? [entry.sourceNoteEn] : []),
      ...entry.aliases,
      ...entry.tags,
      ...(entry.tagsEn ?? []),
      ...entry.categories,
      ...(entry.categoriesEn ?? []),
    ];
    return haystacks.some((text) => text.toLowerCase().includes(q));
  });
}
