import { useEffect, type RefObject } from "react";
import type { Modifier } from "@mamekeynote/core";
import {
  matchesShortcut,
  type AppShortcutActionId,
} from "../utils/shortcutStore.js";

export interface UseAppShortcutsOptions {
  shortcuts: Readonly<Record<AppShortcutActionId, string | null>>;
  globalSearchOpen: boolean;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onSaveNow: () => void;
  onOpenWorkbench: () => void;
  onOpenSettings: () => void;
  onOpenGlobalSearch: () => void;
  onCloseGlobalSearch: () => void;
  onToggleTheme: () => void;
  onStartCreateApp: () => void;
  onClearLayer: () => void;
  onToggleMod: (mod: Modifier) => void;
  /** 互斥切层回调：提供时 Alt+1..4 改为「仅激活该层」而非「切换显示/隐藏」。 */
  onSelectSingleMod?: (mod: Modifier) => void;
  /** 撤销上一步修改（非输入框焦点时由 `app.undo` / Ctrl+Z 触发）。 */
  onUndo?: () => void;
  /** 重做上一步修改（非输入框焦点时由 `app.redo` / Ctrl+Y 或 Ctrl+Shift+Z 触发）。 */
  onRedo?: () => void;
  onDeleteBinding: () => void;
}

export function useAppShortcuts({
  shortcuts,
  globalSearchOpen,
  searchInputRef,
  onSaveNow,
  onOpenWorkbench,
  onOpenSettings,
  onOpenGlobalSearch,
  onCloseGlobalSearch,
  onToggleTheme,
  onStartCreateApp,
  onClearLayer,
  onToggleMod,
  onSelectSingleMod,
  onUndo,
  onRedo,
  onDeleteBinding,
}: UseAppShortcutsOptions): void {
  useEffect(() => {
    const selectMod = (mod: Modifier) => {
      if (onSelectSingleMod) {
        onSelectSingleMod(mod);
      } else {
        onToggleMod(mod);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable),
      );

      if (matchesShortcut(e, shortcuts["app.saveNow"])) {
        e.preventDefault();
        onSaveNow();
        return;
      }
      if (matchesShortcut(e, shortcuts["app.search"])) {
        e.preventDefault();
        onOpenWorkbench();
        window.setTimeout(() => searchInputRef.current?.focus(), 0);
        return;
      }
      if (matchesShortcut(e, shortcuts["app.globalSearch"])) {
        e.preventDefault();
        if (globalSearchOpen) {
          onCloseGlobalSearch();
        } else {
          onOpenGlobalSearch();
        }
        return;
      }
      if (matchesShortcut(e, shortcuts["app.openWorkbench"])) {
        e.preventDefault();
        onOpenWorkbench();
        return;
      }
      if (matchesShortcut(e, shortcuts["app.openSettings"])) {
        e.preventDefault();
        onOpenSettings();
        return;
      }
      if (matchesShortcut(e, shortcuts["app.toggleTheme"])) {
        e.preventDefault();
        onToggleTheme();
        return;
      }

      if (isEditable) return;

      if (matchesShortcut(e, shortcuts["app.undo"])) {
        e.preventDefault();
        onUndo?.();
        return;
      }
      if (
        matchesShortcut(e, shortcuts["app.redo"]) ||
        matchesShortcut(e, "Ctrl+Shift+Z")
      ) {
        e.preventDefault();
        onRedo?.();
        return;
      }

      if (matchesShortcut(e, shortcuts["app.newSoftware"])) {
        e.preventDefault();
        onOpenWorkbench();
        onStartCreateApp();
      } else if (matchesShortcut(e, shortcuts["app.clearLayer"])) {
        e.preventDefault();
        onClearLayer();
      } else if (matchesShortcut(e, shortcuts["app.toggleCtrl"])) {
        e.preventDefault();
        selectMod("Ctrl");
      } else if (matchesShortcut(e, shortcuts["app.toggleShift"])) {
        e.preventDefault();
        selectMod("Shift");
      } else if (matchesShortcut(e, shortcuts["app.toggleAlt"])) {
        e.preventDefault();
        selectMod("Alt");
      } else if (matchesShortcut(e, shortcuts["app.toggleMeta"])) {
        e.preventDefault();
        selectMod("Meta");
      } else if (matchesShortcut(e, shortcuts["app.deleteBinding"])) {
        e.preventDefault();
        onDeleteBinding();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    globalSearchOpen,
    onClearLayer,
    onCloseGlobalSearch,
    onDeleteBinding,
    onOpenGlobalSearch,
    onOpenSettings,
    onOpenWorkbench,
    onRedo,
    onSaveNow,
    onSelectSingleMod,
    onStartCreateApp,
    onToggleMod,
    onToggleTheme,
    onUndo,
    searchInputRef,
    shortcuts,
  ]);
}
