import { useEffect, useState } from "react";
import type { ResolvedLocale } from "@mamekeynote/core";
import { applyThemePreferences, loadThemePreferences } from "@mamekeynote/ui";
import { WebEditorPage } from "../WebEditorPage.js";

export interface WebEditorIslandProps {
  readonly initialLocale: ResolvedLocale;
}

export function WebEditorIsland({ initialLocale }: WebEditorIslandProps) {
  const [locale, setLocale] = useState<ResolvedLocale>(initialLocale);

  useEffect(() => {
    const syncTheme = () => {
      applyThemePreferences(loadThemePreferences());
    };
    syncTheme();
    window.addEventListener("mkn-theme-change", syncTheme);
    return () => window.removeEventListener("mkn-theme-change", syncTheme);
  }, []);

  return (
    <WebEditorPage
      resolvedLocale={locale}
      onBackHome={() => {
        window.location.href = locale === "en" ? "/en/" : "/";
      }}
      onToggleLocale={() => {
        const next = locale === "zh" ? "en" : "zh";
        setLocale(next);
      }}
    />
  );
}
