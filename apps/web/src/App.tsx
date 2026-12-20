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

const LazyWebEditorPage = lazy(() =>
  import("./components/WebEditorPage.js").then((mod) => ({
    default: mod.WebEditorPage,
  })),
);

type RouteMode = "home" | "editor";

function readRouteFromLocation(): RouteMode {
  if (typeof window === "undefined") return "home";
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  if (path.startsWith("/editor") || hash.startsWith("#/editor")) {
    return "editor";
  }
  return "home";
}

export function App() {
  const [route, setRoute] = useState<RouteMode>(() => readRouteFromLocation());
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

  const navigate = (next: RouteMode) => {
    setRoute(next);
    const targetPath = next === "editor" ? "/editor" : "/";
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, "", targetPath);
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

  if (route === "home") {
    return (
      <LandingPage
        locale={resolvedLocale}
        themeVariant={resolvedVariant}
        onToggleLocale={handleToggleLocale}
        onToggleTheme={handleToggleTheme}
        onOpenEditor={() => navigate("editor")}
      />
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
        onBackHome={() => navigate("home")}
        onToggleLocale={handleToggleLocale}
      />
    </Suspense>
  );
}
