import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  computeContentHashFromUtf8,
  createMemoryStoreCache,
  createStoreClient,
  DEFAULT_STORE_SOURCES,
  filterStoreEntries,
  mergeStoreKeymap,
  parseStoreIndexJson,
  parseStoreKeymapJson,
  sha256Bytes,
  sha256Utf8,
  StoreFetchError,
  type StoreIndex,
  type StoreIndexEntry,
  type StoreSource,
} from "../src/index.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PREMIERE_RAW = fs.readFileSync(
  path.resolve(HERE, "fixtures/premiere-pro-2022.store.json"),
  "utf8",
);

const TEST_SOURCES: readonly StoreSource[] = [
  {
    id: "source-a",
    label: "主镜像 A",
    labelEn: "Mirror A",
    baseUrl: "https://localhost/store-a",
  },
  {
    id: "source-b",
    label: "备用源 B",
    labelEn: "CDN B",
    baseUrl: "https://localhost/store-b",
  },
  {
    id: "source-c",
    label: "兜底源 C",
    labelEn: "Raw C",
    baseUrl: "https://localhost/store-c",
  },
];

function makeStoreFile(options: {
  id: string;
  app: string;
  name: string;
  revision: number;
  action: string;
  updatedAt?: string;
}): string {
  const doc = {
    version: 1,
    app: options.app,
    layout: "ansi-87",
    bindings: [
      {
        mods: [],
        code: "KeyV",
        action: options.action,
        note: `rev ${options.revision}`,
        category: "工具",
      },
      {
        mods: ["Ctrl"],
        code: "KeyS",
        action: "保存工程",
        note: "Save",
        category: "文件",
      },
    ],
    meta: {
      schemaVersion: "1.0",
      id: options.id,
      appId: options.id,
      appVersion: "2024",
      name: options.name,
      nameEn: `${options.app} Default`,
      category: "video",
      aliases: ["PR", "Demo"],
      tags: ["剪辑"],
      platforms: ["win", "mac"],
      basePlatform: "win",
      macEquivalents: ["Ctrl::KeyS"],
      presetType: "official_default",
      sourceType: "official_docs",
      maintainerType: "maintainer",
      sourceNote: "测试样例",
      author: "tester",
      revision: options.revision,
      updatedAt: options.updatedAt ?? "2026-12-21T00:00:00Z",
      license: "CC-BY-4.0",
    },
  };
  return `${JSON.stringify(doc, null, 2)}\n`;
}

function makeIndexEntry(
  id: string,
  app: string,
  name: string,
  rawJson: string,
  revision: number,
  updatedAt = "2026-12-21T00:00:00Z",
): StoreIndexEntry {
  return {
    id,
    app,
    appId: id,
    appVersion: "2024",
    name,
    nameEn: `${app} Default`,
    category: "video",
    aliases: ["PR", "Demo"],
    tags: ["剪辑"],
    platforms: ["win", "mac"],
    basePlatform: "win",
    presetType: "official_default",
    sourceType: "official_docs",
    maintainerType: "maintainer",
    sourceNote: "测试样例",
    author: "tester",
    layout: "ansi-87",
    entryCount: 2,
    layerCount: 2,
    categories: ["工具", "文件"],
    revision,
    updatedAt,
    contentHash: computeContentHashFromUtf8(rawJson),
    path: `keymaps/video/${id}.json`,
    license: "CC-BY-4.0",
  };
}

function makeIndex(
  entries: readonly StoreIndexEntry[],
  generatedAt = "2026-12-21T00:00:00Z",
): string {
  const payload: StoreIndex = {
    schemaVersion: "1.0",
    generatedAt,
    keymaps: entries,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

function textResponse(body: string, status = 200): Response {
  const bytes = new TextEncoder().encode(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    arrayBuffer: async () =>
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    text: async () => body,
  } as unknown as Response;
}

describe("sha256 pure-TS implementation", () => {
  it("matches node:crypto sha256 for empty input, Chinese UTF-8, 55/56/64-byte padding boundaries, and real fixture", () => {
    const samples: Array<string | Uint8Array> = [
      "",
      "abc",
      "快捷键商店：Premiere Pro 2022（含中文与全角符号）",
      "a".repeat(55), // 恰好单块最大未补长度边界 (55B + 1B 0x80 + 8B len = 64B)
      "a".repeat(56), // 恰好跨入双块边界 (56B + 1B 0x80 需要第二个 64B 块)
      "a".repeat(63),
      "a".repeat(64), // 恰好整块边界 (64B -> 完整第二块)
      "a".repeat(65),
      "a".repeat(128),
      new Uint8Array(55).fill(0xff),
      new Uint8Array(56).fill(0xab),
      new Uint8Array(64).fill(0x01),
      PREMIERE_RAW,
    ];

    for (const sample of samples) {
      if (typeof sample === "string") {
        const expected = crypto
          .createHash("sha256")
          .update(sample, "utf8")
          .digest("hex");
        expect(sha256Utf8(sample)).toBe(expected);
      } else {
        const expected = crypto
          .createHash("sha256")
          .update(sample)
          .digest("hex");
        expect(sha256Bytes(sample)).toBe(expected);
      }
    }
  });
});

describe("DEFAULT_STORE_SOURCES", () => {
  it("uses HTTPS for all three sources including domestic mirror", () => {
    expect(DEFAULT_STORE_SOURCES).toHaveLength(3);
    for (const source of DEFAULT_STORE_SOURCES) {
      expect(source.baseUrl.startsWith("https://")).toBe(true);
    }
    expect(DEFAULT_STORE_SOURCES[0]!.baseUrl).toBe(
      "https://mamekeynote.nywerya.xyz/keymaps",
    );
  });
});

describe("validateStoreIndex", () => {
  it("rejects path traversal and malformed contentHash", () => {
    const raw = makeStoreFile({
      id: "demo-app",
      app: "Demo App",
      name: "Demo 默认键位",
      revision: 1,
      action: "选择工具",
    });
    const badPathIndex = makeIndex([
      {
        ...makeIndexEntry("demo-app", "Demo App", "Demo 默认键位", raw, 1),
        path: "../secrets.json",
      },
    ]);
    expect(() => parseStoreIndexJson(badPathIndex)).toThrow(/path/);

    const badHashIndex = makeIndex([
      {
        ...makeIndexEntry("demo-app", "Demo App", "Demo 默认键位", raw, 1),
        contentHash: "md5:1234",
      },
    ]);
    expect(() => parseStoreIndexJson(badHashIndex)).toThrow(/contentHash/);
  });
});

describe("StoreClient verification, version-skew refresh, timeout, and cache policy", () => {
  it("switches to next source when contentHash mismatches, and never caches tampered data", async () => {
    const validRaw = makeStoreFile({
      id: "demo-pr",
      app: "Demo PR",
      name: "Demo PR 键位",
      revision: 1,
      action: "选择工具",
    });
    const tamperedRaw = makeStoreFile({
      id: "demo-pr",
      app: "Demo PR",
      name: "Demo PR 键位",
      revision: 1,
      action: "被篡改的操作",
    });
    const entry = makeIndexEntry("demo-pr", "Demo PR", "Demo PR 键位", validRaw, 1);
    const cache = createMemoryStoreCache();

    const fetcher = vi.fn(async (url: string) => {
      if (url.startsWith(TEST_SOURCES[0]!.baseUrl)) {
        return textResponse(tamperedRaw, 200);
      }
      if (url.startsWith(TEST_SOURCES[1]!.baseUrl)) {
        return textResponse(validRaw, 200);
      }
      throw new Error("unreachable");
    });

    const client = createStoreClient({
      sources: TEST_SOURCES,
      fetcher,
      cache,
      now: () => 1_700_000_000_000,
    });

    const res = await client.fetchKeymap(entry);
    expect(res.sourceId).toBe("source-b");
    expect(res.fromCache).toBe(false);
    expect(res.isStaleCache).toBe(false);
    expect(res.document.keymap.bindings[0]!.action).toBe("选择工具");
    expect(
      res.attempts.some(
        (a) => a.sourceId === "source-a" && a.reason === "hash-mismatch",
      ),
    ).toBe(true);

    const cached = client.readCachedKeymap("demo-pr");
    expect(cached).not.toBeNull();
    expect(cached!.document.keymap.bindings[0]!.action).toBe("选择工具");
    expect(cached!.record.sourceId).toBe("source-b");
  });

  it("refreshes index automatically on version skew across sources to avoid mixing old index with new keymap", async () => {
    const v1Raw = makeStoreFile({
      id: "demo-pr",
      app: "Demo PR",
      name: "Demo PR v1",
      revision: 1,
      action: "旧版选择工具",
      updatedAt: "2026-12-21T00:00:00Z",
    });
    const v2Raw = makeStoreFile({
      id: "demo-pr",
      app: "Demo PR",
      name: "Demo PR v2",
      revision: 2,
      action: "新版选择工具",
      updatedAt: "2026-12-22T00:00:00Z",
    });

    const v1Entry = makeIndexEntry(
      "demo-pr",
      "Demo PR",
      "Demo PR v1",
      v1Raw,
      1,
      "2026-12-21T00:00:00Z",
    );
    const v2Entry = makeIndexEntry(
      "demo-pr",
      "Demo PR",
      "Demo PR v2",
      v2Raw,
      2,
      "2026-12-22T00:00:00Z",
    );
    const v2IndexRaw = makeIndex([v2Entry], "2026-12-22T00:00:00Z");

    const cache = createMemoryStoreCache();
    const fetcher = vi.fn(async (url: string) => {
      if (url.startsWith(TEST_SOURCES[0]!.baseUrl)) {
        throw new Error("mirror-a offline");
      }
      if (url === `${TEST_SOURCES[1]!.baseUrl}/index.json`) {
        return textResponse(v2IndexRaw, 200);
      }
      if (url === `${TEST_SOURCES[1]!.baseUrl}/${v2Entry.path}`) {
        return textResponse(v2Raw, 200);
      }
      if (url === `${TEST_SOURCES[2]!.baseUrl}/${v2Entry.path}`) {
        return textResponse(v2Raw, 200);
      }
      return textResponse("not found", 404);
    });

    const client = createStoreClient({
      sources: TEST_SOURCES,
      fetcher,
      cache,
      now: () => 1_700_000_000_000,
    });

    const res = await client.fetchKeymap(v1Entry);
    expect(res.indexRefreshed).toBe(true);
    expect(res.sourceId).toBe("source-b");
    expect(res.indexEntry.revision).toBe(2);
    expect(res.indexEntry.contentHash).toBe(v2Entry.contentHash);
    expect(res.updatedIndex?.generatedAt).toBe("2026-12-22T00:00:00Z");
    expect(res.document.keymap.bindings[0]!.action).toBe("新版选择工具");

    expect(client.readCachedIndex()?.index.keymaps[0]!.revision).toBe(2);
    expect(client.readCachedKeymap("demo-pr")?.record.revision).toBe(2);
  });

  it("never overwrites a newer cached index with an older lagging mirror (by generatedAt)", async () => {
    const v1Raw = makeStoreFile({
      id: "demo-pr",
      app: "Demo PR",
      name: "Demo PR v1",
      revision: 1,
      action: "旧版选择工具",
      updatedAt: "2026-12-21T00:00:00Z",
    });
    const v2Raw = makeStoreFile({
      id: "demo-pr",
      app: "Demo PR",
      name: "Demo PR v2",
      revision: 2,
      action: "新版选择工具",
      updatedAt: "2026-12-22T00:00:00Z",
    });

    const v1Entry = makeIndexEntry(
      "demo-pr",
      "Demo PR",
      "Demo PR v1",
      v1Raw,
      1,
      "2026-12-21T00:00:00Z",
    );
    const v2Entry = makeIndexEntry(
      "demo-pr",
      "Demo PR",
      "Demo PR v2",
      v2Raw,
      2,
      "2026-12-22T00:00:00Z",
    );
    const oldIndexRaw = makeIndex([v1Entry], "2026-12-21T00:00:00Z");
    const newIndexRaw = makeIndex([v2Entry], "2026-12-22T00:00:00Z");

    const cache = createMemoryStoreCache();
    let nowMs = 1_700_000_000_000;
    let sourceAOnline = true;
    let sourceCOnline = true;

    const fetcher = vi.fn(async (url: string) => {
      // source-a：最新 v2
      if (url === `${TEST_SOURCES[0]!.baseUrl}/index.json`) {
        if (!sourceAOnline) throw new Error("source-a down");
        return textResponse(newIndexRaw, 200);
      }
      // source-b（如滞后的 jsDelivr）：仍返回旧版 v1
      if (url === `${TEST_SOURCES[1]!.baseUrl}/index.json`) {
        return textResponse(oldIndexRaw, 200);
      }
      // source-c（如 GitHub Raw）：最新 v2
      if (url === `${TEST_SOURCES[2]!.baseUrl}/index.json`) {
        if (!sourceCOnline) throw new Error("source-c down");
        return textResponse(newIndexRaw, 200);
      }
      return textResponse("not found", 404);
    });

    const client = createStoreClient({
      sources: TEST_SOURCES,
      fetcher,
      cache,
      indexTtlMs: 60_000,
      now: () => nowMs,
    });

    // 1. 先从 source-a 拉到最新 v2 缓存
    const first = await client.fetchIndex();
    expect(first.index.generatedAt).toBe("2026-12-22T00:00:00Z");
    expect(first.sourceId).toBe("source-a");

    // 2. TTL 过期后 source-a 挂掉，source-b 返回旧版 -> 跳过 source-b，成功命中 source-c 新版
    nowMs += 120_000;
    sourceAOnline = false;
    const second = await client.fetchIndex();
    expect(second.sourceId).toBe("source-c");
    expect(second.index.generatedAt).toBe("2026-12-22T00:00:00Z");
    expect(
      second.attempts.some(
        (a) => a.sourceId === "source-b" && a.reason === "stale-index",
      ),
    ).toBe(true);

    // 3. 若 source-a 与 source-c 均挂掉，只剩滞后的 source-b -> 绝不用旧版覆盖本地新缓存
    nowMs += 120_000;
    sourceCOnline = false;
    const third = await client.fetchIndex();
    expect(third.fromCache).toBe(true);
    expect(third.isStaleCache).toBe(true);
    expect(third.index.generatedAt).toBe("2026-12-22T00:00:00Z");
    expect(client.readCachedIndex()?.index.generatedAt).toBe("2026-12-22T00:00:00Z");
  });

  it("times out stalled source requests and falls over to the next source", async () => {
    const validRaw = makeStoreFile({
      id: "demo-pr",
      app: "Demo PR",
      name: "Demo PR",
      revision: 1,
      action: "选择工具",
    });
    const entry = makeIndexEntry("demo-pr", "Demo PR", "Demo PR", validRaw, 1);
    const indexRaw = makeIndex([entry]);

    let signalAborted = false;
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith(TEST_SOURCES[0]!.baseUrl)) {
        init?.signal?.addEventListener("abort", () => {
          signalAborted = true;
        });
        // 模拟连接彻底卡死（既不返回也不响应 abort）
        return new Promise<Response>(() => {});
      }
      if (url === `${TEST_SOURCES[1]!.baseUrl}/index.json`) {
        return textResponse(indexRaw, 200);
      }
      if (url === `${TEST_SOURCES[1]!.baseUrl}/${entry.path}`) {
        return textResponse(validRaw, 200);
      }
      return textResponse("not found", 404);
    });

    const client = createStoreClient({
      sources: TEST_SOURCES,
      fetcher,
      cache: createMemoryStoreCache(),
      timeoutMs: 40,
    });

    const idxRes = await client.fetchIndex();
    expect(idxRes.sourceId).toBe("source-b");
    expect(signalAborted).toBe(true);
    expect(
      idxRes.attempts.some(
        (a) => a.sourceId === "source-a" && a.reason === "timeout",
      ),
    ).toBe(true);

    const kmRes = await client.fetchKeymap(entry);
    expect(kmRes.sourceId).toBe("source-b");
    expect(
      kmRes.attempts.some(
        (a) => a.sourceId === "source-a" && a.reason === "timeout",
      ),
    ).toBe(true);
  });

  it("never caches unverified data and falls back to verified stale cache when all sources fail", async () => {
    const v1Raw = makeStoreFile({
      id: "demo-pr",
      app: "Demo PR",
      name: "Demo PR v1",
      revision: 1,
      action: "已验证的旧缓存动作",
    });
    const v1Entry = makeIndexEntry("demo-pr", "Demo PR", "Demo PR v1", v1Raw, 1);
    const v1IndexRaw = makeIndex([v1Entry]);

    const cache = createMemoryStoreCache();
    let currentTime = 1_700_000_000_000;
    let online = true;
    let serveCorrupt = false;

    const fetcher = vi.fn(async (url: string) => {
      if (!online) throw new Error("network down");
      if (serveCorrupt) return textResponse("{corrupted json!!!", 200);
      if (url.endsWith("/index.json")) return textResponse(v1IndexRaw, 200);
      if (url.endsWith(v1Entry.path)) return textResponse(v1Raw, 200);
      return textResponse("not found", 404);
    });

    const client = createStoreClient({
      sources: TEST_SOURCES,
      fetcher,
      cache,
      indexTtlMs: 60_000,
      now: () => currentTime,
    });

    const idx1 = await client.fetchIndex();
    expect(idx1.fromCache).toBe(false);
    expect(idx1.isStaleCache).toBe(false);
    const km1 = await client.fetchKeymap(idx1.index.keymaps[0]!);
    expect(km1.fromCache).toBe(false);
    expect(km1.isStaleCache).toBe(false);

    // 缓存过期后所有源返回坏 JSON -> 绝不覆盖旧缓存，回退并标明 isStaleCache
    currentTime += 120_000;
    serveCorrupt = true;
    const idxStaleCorrupt = await client.fetchIndex();
    expect(idxStaleCorrupt.fromCache).toBe(true);
    expect(idxStaleCorrupt.isStaleCache).toBe(true);
    expect(idxStaleCorrupt.staleReason).toBeTruthy();
    expect(idxStaleCorrupt.index.keymaps[0]!.id).toBe("demo-pr");

    // 断网强制刷新键位包 -> 回退已验证旧缓存并标明 isStaleCache
    online = false;
    const kmStale = await client.fetchKeymap(v1Entry, { forceRefresh: true });
    expect(kmStale.fromCache).toBe(true);
    expect(kmStale.isStaleCache).toBe(true);
    expect(kmStale.document.keymap.bindings[0]!.action).toBe("已验证的旧缓存动作");
  });

  it("throws StoreFetchError when all sources fail and no cache exists (and never caches failed data)", async () => {
    const v1Raw = makeStoreFile({
      id: "demo-pr",
      app: "Demo PR",
      name: "Demo PR",
      revision: 1,
      action: "选择工具",
    });
    const entry = makeIndexEntry("demo-pr", "Demo PR", "Demo PR", v1Raw, 1);
    const cache = createMemoryStoreCache();

    const fetcher = vi.fn(async () => textResponse('{"tampered":true}', 200));
    const client = createStoreClient({ sources: TEST_SOURCES, fetcher, cache });

    await expect(client.fetchIndex()).rejects.toBeInstanceOf(StoreFetchError);
    await expect(client.fetchKeymap(entry)).rejects.toBeInstanceOf(StoreFetchError);
    expect(client.readCachedIndex()).toBeNull();
    expect(client.readCachedKeymap("demo-pr")).toBeNull();
  });

  it("rejects locally tampered cache entries when reading cache", () => {
    const v1Raw = makeStoreFile({
      id: "demo-pr",
      app: "Demo PR",
      name: "Demo PR",
      revision: 1,
      action: "选择工具",
    });
    const entry = makeIndexEntry("demo-pr", "Demo PR", "Demo PR", v1Raw, 1);
    const cache = createMemoryStoreCache();
    cache.setItem(
      "mamekeynote.store.keymap.v1.demo-pr",
      JSON.stringify({
        rawJson: v1Raw.replace("选择工具", "被本地篡改"),
        contentHash: entry.contentHash,
        revision: 1,
        cachedAt: "2026-12-21T00:00:00Z",
        sourceId: "source-a",
        indexEntry: entry,
      }),
    );

    const client = createStoreClient({ sources: TEST_SOURCES, cache });
    expect(client.readCachedKeymap("demo-pr")).toBeNull();
  });

  it("filters store entries by query (aliases/tags/name), category, and platform", () => {
    const v1Raw = makeStoreFile({
      id: "demo-pr",
      app: "Demo PR",
      name: "Premiere Pro 2022 默认键位",
      revision: 1,
      action: "选择工具",
    });
    const entry = makeIndexEntry(
      "demo-pr",
      "Demo PR",
      "Premiere Pro 2022 默认键位",
      v1Raw,
      1,
    );

    expect(filterStoreEntries([entry], { query: "pr" })).toHaveLength(1);
    expect(filterStoreEntries([entry], { query: "剪辑" })).toHaveLength(1);
    expect(filterStoreEntries([entry], { category: "design" })).toHaveLength(0);
    expect(filterStoreEntries([entry], { platform: "linux" })).toHaveLength(0);
    expect(filterStoreEntries([entry], { platform: "mac" })).toHaveLength(1);
  });

  it("mergeStoreKeymap keeps local bindings by default and only overwrites when explicitly requested", () => {
    const local = {
      version: 1 as const,
      app: "Demo PR",
      layout: "ansi-87",
      bindings: [
        {
          mods: [],
          code: "KeyV",
          action: "我的自定义选择",
          note: "mine",
          category: "工具",
        },
      ],
    };
    const incoming = {
      version: 1 as const,
      app: "Demo PR",
      layout: "ansi-87",
      bindings: [
        {
          mods: [],
          code: "KeyV",
          action: "官方选择工具",
          note: "official",
          category: "工具",
        },
        {
          mods: [],
          code: "KeyC",
          action: "剃刀工具",
          note: "Razor",
          category: "工具",
        },
      ],
    };

    const keepDefault = mergeStoreKeymap(local, incoming);
    expect(keepDefault.conflicts).toHaveLength(1);
    expect(keepDefault.addedCount).toBe(1);
    expect(keepDefault.overwrittenCount).toBe(0);
    expect(
      keepDefault.merged.bindings.find((b) => b.code === "KeyV")?.action,
    ).toBe("我的自定义选择");

    const explicitOverwrite = mergeStoreKeymap(local, incoming, {
      overwriteConflicts: true,
    });
    expect(explicitOverwrite.conflicts).toHaveLength(1);
    expect(explicitOverwrite.overwrittenCount).toBe(1);
    expect(
      explicitOverwrite.merged.bindings.find((b) => b.code === "KeyV")?.action,
    ).toBe("官方选择工具");
  });

  it("hedges slow primary index source after hedgeDelayMs, aborts it, and remembers fastest source", async () => {
    const validRaw = makeStoreFile({
      id: "demo-pr",
      app: "Demo PR",
      name: "Demo PR 默认键位",
      revision: 1,
      action: "选择工具",
    });
    const entry = makeIndexEntry("demo-pr", "Demo PR", "Demo PR 默认键位", validRaw, 1);
    const indexRaw = makeIndex([entry], "2026-12-27T00:00:00Z");

    const requestedUrls: string[] = [];
    let primaryAborted = false;

    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      requestedUrls.push(url);
      if (url === `${TEST_SOURCES[0]!.baseUrl}/index.json`) {
        init?.signal?.addEventListener("abort", () => {
          primaryAborted = true;
        });
        // 模拟主源慢于 hedgeDelayMs
        await new Promise((resolve) => setTimeout(resolve, 250));
        return textResponse(indexRaw, 200);
      }
      if (url === `${TEST_SOURCES[1]!.baseUrl}/index.json`) {
        return textResponse(indexRaw, 200);
      }
      return textResponse("not found", 404);
    });

    const client = createStoreClient({
      sources: TEST_SOURCES,
      fetcher,
      cache: createMemoryStoreCache(),
      hedgeDelayMs: 25,
      timeoutMs: 2000,
    });

    const first = await client.fetchIndex();
    expect(first.sourceId).toBe("source-b");
    expect(primaryAborted).toBe(true);

    // 下次强制刷新应直接优先请求记忆的最快源 source-b，且不触发慢源 source-a
    requestedUrls.length = 0;
    const second = await client.fetchIndex({ forceRefresh: true });
    expect(second.sourceId).toBe("source-b");
    expect(requestedUrls).toEqual([`${TEST_SOURCES[1]!.baseUrl}/index.json`]);
  });

  it("validates categoryTags & HTTPS homepage and supports multi-tag filtering", () => {
    const baseRaw = JSON.parse(
      makeStoreFile({
        id: "blender-demo",
        app: "Blender",
        name: "Blender 4",
        revision: 1,
        action: "移动",
      }),
    ) as Record<string, unknown>;
    const meta = baseRaw["meta"] as Record<string, unknown>;
    meta["category"] = "3d-cad";
    meta["categoryTags"] = ["3d-cad", "video", "design"];
    meta["homepage"] = "https://www.blender.org/";
    meta["tags"] = ["3D建模", "开源"];

    const parsed = parseStoreKeymapJson(JSON.stringify(baseRaw));
    expect(parsed.meta.categoryTags).toEqual(["3d-cad", "video", "design"]);
    expect(parsed.meta.homepage).toBe("https://www.blender.org/");

    // 非 HTTPS 网址（如 javascript: 或 http:）应被拒绝
    const badMeta = { ...meta, homepage: "javascript:alert(1)" };
    expect(() =>
      parseStoreKeymapJson(JSON.stringify({ ...baseRaw, meta: badMeta })),
    ).toThrow(/https:\/\//);

    const entry = {
      ...makeIndexEntry("blender-demo", "Blender", "Blender 4", JSON.stringify(baseRaw), 1),
      category: "3d-cad" as const,
      categoryTags: ["3d-cad", "video", "design"] as const,
      homepage: "https://www.blender.org/",
      tags: ["3D建模", "开源"],
    };
    const audioEntry = {
      ...makeIndexEntry("reaper-demo", "REAPER", "REAPER", makeStoreFile({ id: "reaper-demo", app: "REAPER", name: "REAPER", revision: 1, action: "播放" }), 1),
      category: "audio" as const,
      tags: ["DAW"],
    };

    // 跨领域标签筛选：筛选 video 也能命中主分类为 3d-cad 的 Blender
    expect(filterStoreEntries([entry, audioEntry], { categories: ["video"] }).map((e) => e.id)).toEqual(["blender-demo"]);
    // 多选并集筛选：video + audio 同时命中两者
    expect(filterStoreEntries([entry, audioEntry], { categories: ["video", "audio"] }).map((e) => e.id)).toEqual(["blender-demo", "reaper-demo"]);
    // 细分标签筛选
    expect(filterStoreEntries([entry, audioEntry], { tag: "开源" }).map((e) => e.id)).toEqual(["blender-demo"]);
  });
});
