import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QuietErrorBoundary } from "@mamekeynote/ui";
import { App } from "./App.js";
import "./styles.css";

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("Missing #root mount element");
}

createRoot(rootEl).render(
  <StrictMode>
    <QuietErrorBoundary>
      <App />
    </QuietErrorBoundary>
  </StrictMode>,
);
