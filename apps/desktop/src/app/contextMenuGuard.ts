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
 * 在捕获阶段拦截鼠标侧键（button 3 后退 / button 4 前进），
 * 防止 WebView2 / 浏览器触发历史导航意外离开应用页面。
 */
export function handleDesktopMouseNavigation(
  event: Pick<MouseEvent, "button" | "preventDefault">,
): void {
  if (event.button === 3 || event.button === 4) {
    event.preventDefault();
  }
}

/**
 * 在冒泡阶段监听 document 的 contextmenu，禁用桌面端非输入区的默认右键菜单；
 * 同时在捕获阶段拦截鼠标侧键（button 3/4）历史导航，确保生产构建按侧键不会离开应用页面。
 */
export function installDesktopContextMenuGuard(
  doc: Document = document,
  win: Window = window,
): () => void {
  const contextListener = (event: MouseEvent) => {
    handleDesktopContextMenu(event, win);
  };
  const sideBtnListener = (event: MouseEvent) => {
    handleDesktopMouseNavigation(event);
  };
  doc.addEventListener("contextmenu", contextListener);
  win.addEventListener("mousedown", sideBtnListener, true);
  win.addEventListener("mouseup", sideBtnListener, true);
  win.addEventListener("auxclick", sideBtnListener, true);
  return () => {
    doc.removeEventListener("contextmenu", contextListener);
    win.removeEventListener("mousedown", sideBtnListener, true);
    win.removeEventListener("mouseup", sideBtnListener, true);
    win.removeEventListener("auxclick", sideBtnListener, true);
  };
}
