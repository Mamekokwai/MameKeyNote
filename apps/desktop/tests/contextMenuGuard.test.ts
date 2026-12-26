// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  handleDesktopContextMenu,
  installDesktopContextMenuGuard,
} from "../src/app/contextMenuGuard.js";

afterEach(() => {
  document.body.innerHTML = "";
  window.getSelection()?.removeAllRanges();
  vi.restoreAllMocks();
});

describe("desktop contextMenuGuard", () => {
  it("prevents default context menu on blank canvas and keycap buttons", () => {
    const cleanup = installDesktopContextMenuGuard();
    try {
      const stage = document.createElement("div");
      const keycap = document.createElement("button");
      keycap.textContent = "A";
      stage.appendChild(keycap);
      document.body.appendChild(stage);

      const blankEvent = new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
      });
      stage.dispatchEvent(blankEvent);
      expect(blankEvent.defaultPrevented).toBe(true);

      const keycapEvent = new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
      });
      keycap.dispatchEvent(keycapEvent);
      expect(keycapEvent.defaultPrevented).toBe(true);
    } finally {
      cleanup();
    }
  });

  it("allows native context menu on input, textarea, and contenteditable elements", () => {
    const cleanup = installDesktopContextMenuGuard();
    try {
      const input = document.createElement("input");
      const textarea = document.createElement("textarea");
      const editableEmpty = document.createElement("div");
      editableEmpty.setAttribute("contenteditable", "");
      const editableTrue = document.createElement("div");
      editableTrue.setAttribute("contenteditable", "true");
      const nestedSpan = document.createElement("span");
      editableTrue.appendChild(nestedSpan);

      document.body.append(input, textarea, editableEmpty, editableTrue);

      for (const el of [input, textarea, editableEmpty, nestedSpan]) {
        const ev = new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
        });
        el.dispatchEvent(ev);
        expect(ev.defaultPrevented).toBe(false);
      }
    } finally {
      cleanup();
    }
  });

  it("allows native context menu when user has a non-empty text selection", () => {
    const codeEl = document.createElement("code");
    codeEl.textContent = "a3314ba8d37cdf64";
    document.body.appendChild(codeEl);

    const preventDefault = vi.fn();
    handleDesktopContextMenu(
      { defaultPrevented: false, target: codeEl, preventDefault },
      {
        getSelection: () =>
          ({ toString: () => "a3314ba8d37cdf64" }) as Selection,
      },
    );
    expect(preventDefault).not.toHaveBeenCalled();

    // 仅空白选区仍拦截
    handleDesktopContextMenu(
      { defaultPrevented: false, target: codeEl, preventDefault },
      {
        getSelection: () => ({ toString: () => "   " }) as Selection,
      },
    );
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  it("skips handling when event.defaultPrevented is already true", () => {
    const div = document.createElement("div");
    const preventDefault = vi.fn();
    handleDesktopContextMenu({
      defaultPrevented: true,
      target: div,
      preventDefault,
    });
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it("blocks mouse side-button (button 3/4) back/forward history navigation in capture phase", () => {
    const cleanup = installDesktopContextMenuGuard();
    try {
      for (const type of ["mousedown", "mouseup", "auxclick"] as const) {
        const backEvent = new MouseEvent(type, {
          button: 3,
          bubbles: true,
          cancelable: true,
        });
        window.dispatchEvent(backEvent);
        expect(backEvent.defaultPrevented).toBe(true);

        const fwdEvent = new MouseEvent(type, {
          button: 4,
          bubbles: true,
          cancelable: true,
        });
        window.dispatchEvent(fwdEvent);
        expect(fwdEvent.defaultPrevented).toBe(true);

        // Normal left clicks are NOT prevented by the side-button guard
        const leftEvent = new MouseEvent(type, {
          button: 0,
          bubbles: true,
          cancelable: true,
        });
        window.dispatchEvent(leftEvent);
        expect(leftEvent.defaultPrevented).toBe(false);
      }
    } finally {
      cleanup();
    }
  });
});
