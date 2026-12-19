import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QuietErrorBoundary } from "@mamekeynote/ui";
import { App } from "./App.js";
import "./styles.css";

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("未找到 #root 挂载节点");
}

createRoot(rootEl).render(
  <StrictMode>
    <QuietErrorBoundary>
      <App />
    </QuietErrorBoundary>
  </StrictMode>,
);
