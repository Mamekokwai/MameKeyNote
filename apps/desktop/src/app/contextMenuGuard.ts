const EDITABLE_CONTEXT_MENU_SELECTOR =
  'input, textarea, [contenteditable=""], [contenteditable="true"]';

/**
 * 判断桌面端右键事件是否应放行浏览器/WebView2 默认右键菜单：
 * - 目标位于输入框或可编辑区域内（保留复制/剪切/粘贴/全选）；
 * - 当前存在非空文本选区（允许右键复制只读文本如 SHA-256 或说明）。
 */
export function shouldAllowDesktopContextMenu(
  target: EventTarget | null,
  win: Pick<Window, "getSelection"> | null = typeof window !== "undefined"
    ? window
    : null,
): boolean {
  const el =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;
  if (el && typeof el.closest === "function" && el.closest(EDITABLE_CONTEXT_MENU_SELECTOR)) {
    return true;
  }
  const selectedText = win?.getSelection?.()?.toString().trim() ?? "";
  return selectedText.length > 0;
}

export function handleDesktopContextMenu(
  event: Pick<MouseEvent, "defaultPrevented" | "target" | "preventDefault">,
  win: Pick<Window, "getSelection"> | null = typeof window !== "undefined"
    ? window
    : null,
): void {
  if (event.defaultPrevented) return;
  if (shouldAllowDesktopContextMenu(event.target, win)) return;
  event.preventDefault();
}

/**
 * 在冒泡阶段监听 document 的 contextmenu，禁用桌面端非输入区的默认右键菜单。
 */
export function installDesktopContextMenuGuard(
  doc: Document = document,
  win: Window = window,
): () => void {
  const listener = (event: MouseEvent) => {
    handleDesktopContextMenu(event, win);
  };
  doc.addEventListener("contextmenu", listener);
  return () => {
    doc.removeEventListener("contextmenu", listener);
  };
}
