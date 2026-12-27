import { useState } from "react";
import type { ResolvedLocale } from "@mamekeynote/core";
import { WebEditorPage } from "../WebEditorPage.js";

export interface WebEditorIslandProps {
  readonly initialLocale: ResolvedLocale;
}

export function WebEditorIsland({ initialLocale }: WebEditorIslandProps) {
  const [locale, setLocale] = useState<ResolvedLocale>(initialLocale);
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
