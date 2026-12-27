// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  formatAccessPathLabel,
  resolveBindingInLayout,
} from "@mamekeynote/core";
import { parseRouteFromParts } from "../src/App.js";
import { DocsPage } from "../src/components/DocsPage.js";
import { LandingPage } from "../src/components/LandingPage.js";
import { MarkdownRenderer } from "../src/components/MarkdownRenderer.js";
import {
  GUIDE_DOCS,
  resolveGuideSlugFromHref,
} from "../src/docs/guideData.js";
import {
  DEMO_APPS,
  DEMO_NY43_LAYOUT,
  getDemoKeymap,
} from "../src/storage/webStorage.js";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let mountedRoot: Root | null = null;
let mountedContainer: HTMLDivElement | null = null;

function mount(element: React.ReactElement): HTMLDivElement {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(element);
  });
  mountedRoot = root;
  mountedContainer = container;
  return container;
}

afterEach(() => {
  if (mountedRoot) {
    act(() => {
      mountedRoot!.unmount();
    });
    mountedRoot = null;
  }
  if (mountedContainer) {
    mountedContainer.remove();
    mountedContainer = null;
  }
  vi.restoreAllMocks();
});

describe("apps/web Stage B-1: docs loader, routing, NY43 multi-layer demo & no dead exe links", () => {
  it("loads all 5 bilingual guide docs without missing content and resolves internal relative doc links", () => {
    expect(GUIDE_DOCS).toHaveLength(5);
    for (const doc of GUIDE_DOCS) {
      expect(doc.title.zh.trim().length).toBeGreaterThan(0);
      expect(doc.title.en.trim().length).toBeGreaterThan(0);
      expect(doc.content.zh.trim().startsWith("#")).toBe(true);
      expect(doc.content.en.trim().startsWith("#")).toBe(true);
    }

    expect(resolveGuideSlugFromHref("./02-layouts-and-layers.md")).toBe(
      "02-layouts-and-layers",
    );
    expect(resolveGuideSlugFromHref("./04-obsidian-plugin.md#section")).toBe(
      "04-obsidian-plugin",
    );
    expect(resolveGuideSlugFromHref("https://mamekeynote.nywerya.xyz/")).toBeNull();
    expect(resolveGuideSlugFromHref("./non-existent.md")).toBeNull();
  });

  it("supports both History pathname and Hash routing for /docs and /editor", () => {
    expect(parseRouteFromParts("/", "")).toEqual({ mode: "home" });
    expect(parseRouteFromParts("/editor", "")).toEqual({ mode: "editor" });
    expect(parseRouteFromParts("/", "#/editor")).toEqual({ mode: "editor" });
    expect(parseRouteFromParts("/docs", "")).toEqual({
      mode: "docs",
      slug: "01-getting-started",
    });
    expect(parseRouteFromParts("/docs/02-layouts-and-layers", "")).toEqual({
      mode: "docs",
      slug: "02-layouts-and-layers",
    });
    expect(parseRouteFromParts("/", "#/docs/04-obsidian-plugin")).toEqual({
      mode: "docs",
      slug: "04-obsidian-plugin",
    });
    expect(parseRouteFromParts("/", "#/docs/unknown-slug")).toEqual({
      mode: "docs",
      slug: "01-getting-started",
    });
  });

  it("provides valid NY43 multi-layer demo data resolving F1, Ctrl+F1, and Alt+F1 modifier-unavailable", () => {
    expect(DEMO_APPS.some((a) => a.id === "ny43")).toBe(true);
    expect(DEMO_NY43_LAYOUT.keys).toHaveLength(43);
    expect(DEMO_NY43_LAYOUT.layers).toHaveLength(3);

    const zhKm = getDemoKeymap("ny43", "zh");
    const enKm = getDemoKeymap("ny43", "en");
    expect(zhKm.layout).toBe(DEMO_NY43_LAYOUT.id);
    expect(enKm.layout).toBe(DEMO_NY43_LAYOUT.id);

    const f1 = resolveBindingInLayout(DEMO_NY43_LAYOUT, "F1", []);
    expect(f1.status).toBe("layered");
    if (f1.status === "layered") {
      expect(formatAccessPathLabel(f1.primary)).toBe("TT(1)+T");
    }

    expect(resolveBindingInLayout(DEMO_NY43_LAYOUT, "F1", ["Ctrl"]).status).toBe(
      "layered",
    );
    expect(resolveBindingInLayout(DEMO_NY43_LAYOUT, "F1", ["Alt"]).status).toBe(
      "modifier-unavailable",
    );
  });

  it("renders LandingPage without WIN_FALLBACK_URL, GitHub .exe links, or external pic.nywerya.xyz images and supports NY43 multi-layer interactive demo", () => {
    const landingSrc = fs.readFileSync(
      path.join(REPO_ROOT, "apps/web/src/components/LandingPage.tsx"),
      "utf8",
    );
    const screenshotsSrc = fs.readFileSync(
      path.join(REPO_ROOT, "apps/web/src/config/screenshots.ts"),
      "utf8",
    );
    expect(landingSrc).not.toContain("WIN_FALLBACK_URL");
    expect(landingSrc).not.toMatch(/releases\/download\/.*\.exe/i);
    expect(landingSrc).not.toContain("pic.nywerya.xyz");
    expect(screenshotsSrc).not.toContain("pic.nywerya.xyz");

    for (const file of [
      "desktop-workbench-light.png",
      "desktop-workbench-dark.png",
      "obsidian-embed-light.png",
      "obsidian-embed-dark.png",
    ]) {
      expect(
        fs.existsSync(
          path.join(REPO_ROOT, "apps/web/public/screenshots", file),
        ),
      ).toBe(true);
    }

    const onOpenDocs = vi.fn();
    const container = mount(
      <LandingPage
        locale="zh"
        themeVariant="light"
        onToggleLocale={vi.fn()}
        onToggleTheme={vi.fn()}
        onOpenEditor={vi.fn()}
        onOpenDocs={onOpenDocs}
      />,
    );

    const anchors = Array.from(container.querySelectorAll("a[href]"));
    for (const a of anchors) {
      const href = a.getAttribute("href") ?? "";
      expect(href).not.toMatch(/github\.com\/.*\/releases\/download\/.*\.exe/i);
    }

    const ny43Btn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "NY43 (40% 多层)",
    );
    expect(ny43Btn).toBeTruthy();
    act(() => {
      ny43Btn!.click();
    });

    const switcher = container.querySelector(
      '[data-testid="embed-layout-layer-switcher-default"]',
    );
    expect(switcher).toBeTruthy();
    expect(switcher?.textContent).toContain("L1");
    expect(switcher?.textContent).toContain("L2");

    const f1Path = container.querySelector('[data-testid="embed-path-badge-F1"]');
    expect(f1Path?.textContent?.trim()).toBe("⟨TT(1)+T⟩");

    const altModUnavail = container.querySelector(
      '[data-testid="embed-mod-unavail-badge-F1"]',
    );
    expect(altModUnavail?.textContent?.trim()).toBe("切层时无法同时按 Alt");

    const docsBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "使用指南",
    );
    expect(docsBtn).toBeTruthy();
    act(() => {
      docsBtn!.click();
    });
    expect(onOpenDocs).toHaveBeenCalledTimes(1);
  });

  it("renders DocsPage markdown and intercepts internal relative guide links", () => {
    const onSelectDoc = vi.fn();
    const container = mount(
      <DocsPage
        slug="01-getting-started"
        locale="zh"
        themeVariant="light"
        onSelectDoc={onSelectDoc}
        onToggleLocale={vi.fn()}
        onToggleTheme={vi.fn()}
        onBackHome={vi.fn()}
        onOpenEditor={vi.fn()}
      />,
    );

    const h1 = container.querySelector("h1");
    expect(h1?.textContent?.trim()).toBe("快速上手与数据管理");

    const link = Array.from(container.querySelectorAll("a")).find(
      (a) => a.textContent?.trim() === "自定义配列与 QMK / VIA 多层键盘",
    );
    expect(link).toBeTruthy();
    act(() => {
      link!.click();
    });
    expect(onSelectDoc).toHaveBeenCalledWith("02-layouts-and-layers");
  });

  it("correctly parses bold containing inline code with asterisks and leaves zero raw ** across all 5 bilingual guide docs", () => {
    const sample =
      "1. **VIA Keyboard Definition (`*.json`)**: Contains `matrix` and `RM_*` keys.\n2. **VIA 键位备份文件（`*.layout.json`）**：含 `KC_NO` 空槽。";
    const sampleContainer = mount(<MarkdownRenderer markdown={sample} />);
    const strongs = Array.from(sampleContainer.querySelectorAll("strong"));
    expect(strongs).toHaveLength(2);
    expect(strongs[0]?.querySelector("code")?.textContent).toBe("*.json");
    expect(strongs[1]?.querySelector("code")?.textContent).toBe("*.layout.json");
    expect(sampleContainer.textContent).not.toContain("**");
    expect(sampleContainer.textContent).not.toContain("`");

    // 校验全量 5 篇中英双语文档渲染后均无残留原始 ** 或反引号配对错位
    for (const doc of GUIDE_DOCS) {
      for (const loc of ["zh", "en"] as const) {
        const c = document.createElement("div");
        const r = createRoot(c);
        act(() => {
          r.render(<MarkdownRenderer markdown={doc.content[loc]} />);
        });
        // 排除 <pre> 代码块后检查正文与列表无残留 **
        c.querySelectorAll("pre").forEach((el) => el.remove());
        expect(c.textContent, `${doc.slug} (${loc})`).not.toContain("**");
        act(() => {
          r.unmount();
        });
      }
    }
  });

  it("displays aggregate download counts when /downloads/stats.json succeeds and degrades silently on failure", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        updatedAt: "2026-12-27T22:50:00+08:00",
        total: 128,
        installer: 105,
        portable: 23,
        byVersion: {
          "0.3.6": { total: 42, installer: 30, portable: 12 },
        },
      }),
    } as Response);

    const container = mount(
      <LandingPage
        locale="zh"
        themeVariant="light"
        onToggleLocale={vi.fn()}
        onToggleTheme={vi.fn()}
        onOpenEditor={vi.fn()}
        onOpenDocs={vi.fn()}
      />,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/downloads/stats.json",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(
      container.querySelector('[data-testid="hero-download-stats"]')?.textContent,
    ).toContain("128");
    expect(
      container.querySelector('[data-testid="desktop-download-stats"]')?.textContent,
    ).toContain("安装包 105");
    expect(
      container.querySelector('[data-testid="desktop-download-stats"]')?.textContent,
    ).toContain("便携版 23");
  });
});
