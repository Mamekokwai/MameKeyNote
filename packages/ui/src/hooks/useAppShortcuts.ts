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
  onDeleteBinding,
}: UseAppShortcutsOptions): void {
  useEffect(() => {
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

      if (matchesShortcut(e, shortcuts["app.newSoftware"])) {
        e.preventDefault();
        onOpenWorkbench();
        onStartCreateApp();
      } else if (matchesShortcut(e, shortcuts["app.clearLayer"])) {
        e.preventDefault();
        onClearLayer();
      } else if (matchesShortcut(e, shortcuts["app.toggleCtrl"])) {
        e.preventDefault();
        onToggleMod("Ctrl");
      } else if (matchesShortcut(e, shortcuts["app.toggleShift"])) {
        e.preventDefault();
        onToggleMod("Shift");
      } else if (matchesShortcut(e, shortcuts["app.toggleAlt"])) {
        e.preventDefault();
        onToggleMod("Alt");
      } else if (matchesShortcut(e, shortcuts["app.toggleMeta"])) {
        e.preventDefault();
        onToggleMod("Meta");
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
    onSaveNow,
    onStartCreateApp,
    onToggleMod,
    onToggleTheme,
    searchInputRef,
    shortcuts,
  ]);
}
