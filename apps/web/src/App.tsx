import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  applyThemePreferences,
  getResolvedLocale,
  loadDeviceSettings,
  loadThemePreferences,
  pickText,
  resolveThemeVariant,
  saveDeviceSettings,
  saveThemePreferences,
  subscribeSystemThemeChange,
  type ThemePreferences,
  type ThemeVariant,
} from "@mamekeynote/ui";
import { LandingPage } from "./components/LandingPage.js";
import {
  DEFAULT_GUIDE_SLUG,
  isValidGuideSlug,
  type GuideSlug,
} from "./docs/guideData.js";

const LazyWebEditorPage = lazy(() =>
  import("./components/WebEditorPage.js").then((mod) => ({
    default: mod.WebEditorPage,
  })),
);

const LazyDocsPage = lazy(() =>
  import("./components/DocsPage.js").then((mod) => ({
    default: mod.DocsPage,
  })),
);

export type WebRouteState =
  | { readonly mode: "home" }
  | { readonly mode: "editor" }
  | { readonly mode: "docs"; readonly slug: GuideSlug };

export function parseRouteFromParts(pathname: string, hash: string): WebRouteState {
  const normPath = pathname.toLowerCase();
  const normHash = hash.toLowerCase();

  // 兼容 #/editor 与 /editor
  if (normPath.startsWith("/editor") || normHash.startsWith("#/editor")) {
    return { mode: "editor" };
  }

  // 兼容 #/docs/<slug> 与 /docs/<slug>（确保无 nginx try_files 时 hash 也能无 404 直达）
  const hashDocsMatch = hash.match(/^#\/docs(?:\/([^/?#]+))?/i);
  if (hashDocsMatch) {
    const rawSlug = hashDocsMatch[1]?.replace(/\.md$/i, "");
    return {
      mode: "docs",
      slug: rawSlug && isValidGuideSlug(rawSlug) ? rawSlug : DEFAULT_GUIDE_SLUG,
    };
  }

  const pathDocsMatch = pathname.match(/^\/docs(?:\/([^/?#]+))?/i);
  if (pathDocsMatch) {
    const rawSlug = pathDocsMatch[1]?.replace(/\.md$/i, "");
    return {
      mode: "docs",
      slug: rawSlug && isValidGuideSlug(rawSlug) ? rawSlug : DEFAULT_GUIDE_SLUG,
    };
  }

  return { mode: "home" };
}

function readRouteFromLocation(): WebRouteState {
  if (typeof window === "undefined") return { mode: "home" };
  return parseRouteFromParts(window.location.pathname, window.location.hash);
}

export function App() {
  const [route, setRoute] = useState<WebRouteState>(() => readRouteFromLocation());
  const [themePrefs, setThemePrefs] = useState<ThemePreferences>(() =>
    loadThemePreferences(),
  );
  const [resolvedVariant, setResolvedVariant] = useState<ThemeVariant>(() =>
    resolveThemeVariant(loadThemePreferences().variant),
  );
  const [localePref, setLocalePref] = useState(
    () => loadDeviceSettings("desktop").locale,
  );

  const resolvedLocale = useMemo(
    () => getResolvedLocale(localePref),
    [localePref],
  );

  useEffect(() => {
    const resolved = applyThemePreferences(themePrefs);
    setResolvedVariant(resolved);
    if (themePrefs.variant !== "auto") return;
    return subscribeSystemThemeChange(() => {
      setResolvedVariant(applyThemePreferences(themePrefs));
    });
  }, [themePrefs]);

  useEffect(() => {
    const onPopState = () => setRoute(readRouteFromLocation());
    window.addEventListener("popstate", onPopState);
    window.addEventListener("hashchange", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("hashchange", onPopState);
    };
  }, []);

  const navigate = (next: WebRouteState) => {
    setRoute(next);
    if (next.mode === "home") {
      if (window.location.pathname !== "/" || window.location.hash) {
        window.history.pushState(null, "", "/");
      }
    } else if (next.mode === "editor") {
      if (window.location.pathname !== "/editor") {
        window.history.pushState(null, "", "/editor");
      }
    } else {
      // 使用 #/docs/<slug> 兼顾 nginx 未配 /docs try_files 时的刷新防 404，同时保留 /docs 直达解析
      const targetHash = `#/docs/${next.slug}`;
      if (window.location.pathname !== "/" || window.location.hash !== targetHash) {
        window.history.pushState(null, "", `/${targetHash}`);
      }
    }
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };

  const handleToggleLocale = () => {
    const nextLocale = resolvedLocale === "zh" ? "en" : "zh";
    setLocalePref(nextLocale);
    const current = loadDeviceSettings("desktop");
    saveDeviceSettings({ ...current, locale: nextLocale }, "desktop");
  };

  const handleToggleTheme = () => {
    const next: ThemePreferences = {
      ...themePrefs,
      variant: resolvedVariant === "light" ? "dark" : "light",
    };
    setThemePrefs(next);
    saveThemePreferences(next);
  };

  if (route.mode === "home") {
    return (
      <LandingPage
        locale={resolvedLocale}
        themeVariant={resolvedVariant}
        onToggleLocale={handleToggleLocale}
        onToggleTheme={handleToggleTheme}
        onOpenEditor={() => navigate({ mode: "editor" })}
        onOpenDocs={(slug) =>
          navigate({ mode: "docs", slug: slug ?? DEFAULT_GUIDE_SLUG })
        }
      />
    );
  }

  if (route.mode === "docs") {
    return (
      <Suspense
        fallback={
          <div
            className="mkn-root flex h-screen items-center justify-center text-sm"
            data-theme={resolvedVariant}
            style={{
              backgroundColor: "var(--qp-bg-app)",
              color: "var(--qp-text-secondary)",
            }}
          >
            {pickText(resolvedLocale, "正在加载使用指南…", "Loading user guide...")}
          </div>
        }
      >
        <LazyDocsPage
          slug={route.slug}
          locale={resolvedLocale}
          themeVariant={resolvedVariant}
          onSelectDoc={(slug) => navigate({ mode: "docs", slug })}
          onToggleLocale={handleToggleLocale}
          onToggleTheme={handleToggleTheme}
          onBackHome={() => navigate({ mode: "home" })}
          onOpenEditor={() => navigate({ mode: "editor" })}
        />
      </Suspense>
    );
  }

  return (
    <Suspense
      fallback={
        <div
          className="mkn-root flex h-screen items-center justify-center text-sm"
          data-theme={resolvedVariant}
          style={{
            backgroundColor: "var(--qp-bg-app)",
            color: "var(--qp-text-secondary)",
          }}
        >
          {pickText(resolvedLocale, "正在加载在线编辑器…", "Loading web editor...")}
        </div>
      }
    >
      <LazyWebEditorPage
        resolvedLocale={resolvedLocale}
        onBackHome={() => navigate({ mode: "home" })}
        onToggleLocale={handleToggleLocale}
      />
    </Suspense>
  );
}
