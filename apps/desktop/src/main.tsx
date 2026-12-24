import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QuietErrorBoundary } from "@mamekeynote/ui";
import { App } from "./App.js";
import { installDesktopContextMenuGuard } from "./app/contextMenuGuard.js";
import "./styles.css";

if (!import.meta.env.DEV) {
  installDesktopContextMenuGuard();
}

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
