import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QuietErrorBoundary } from "@mamekeynote/ui";
import { App } from "./App.js";
import { PopoverRoot } from "./app/PopoverRoot.js";
import { installDesktopContextMenuGuard } from "./app/contextMenuGuard.js";
import "./styles.css";

if (!import.meta.env.DEV) {
  installDesktopContextMenuGuard();
}

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("未找到 #root 挂载节点");
}

const isPopoverWindow =
  new URLSearchParams(window.location.search).get("window") ===
  "keybinding-popover";

createRoot(rootEl).render(
  <StrictMode>
    <QuietErrorBoundary>
      {isPopoverWindow ? <PopoverRoot /> : <App />}
    </QuietErrorBoundary>
  </StrictMode>,
);
