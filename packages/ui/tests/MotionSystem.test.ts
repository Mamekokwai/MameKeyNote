// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_DEVICE_SETTINGS,
  normalizeDeviceSettings,
} from "../src/utils/deviceSettings.js";
import {
  applyUiMotionPreference,
  resolveUiMotionEnabled,
} from "../src/theme/themeController.js";
import {
  hoverIcons,
  isUiMotionReduced,
  playIcon,
} from "../src/utils/iconMotion.js";

afterEach(() => {
  applyUiMotionPreference("auto");
  delete document.documentElement.dataset.motion;
  vi.restoreAllMocks();
});

describe("Argus Fluent Motion System & uiMotion switch", () => {
  it("normalizes uiMotion in DeviceSettings with safe default 'auto'", () => {
    expect(DEFAULT_DEVICE_SETTINGS.uiMotion).toBe("auto");
    expect(normalizeDeviceSettings(undefined).uiMotion).toBe("auto");
    expect(normalizeDeviceSettings({ uiMotion: "off" }).uiMotion).toBe("off");
    expect(normalizeDeviceSettings({ uiMotion: "on" }).uiMotion).toBe("on");
    expect(
      normalizeDeviceSettings({
        uiMotion: "invalid" as unknown as "auto",
      }).uiMotion,
    ).toBe("auto");
  });

  it("toggles document data-motion and icon engine state cleanly via applyUiMotionPreference", () => {
    expect(resolveUiMotionEnabled("off")).toBe(false);
    expect(resolveUiMotionEnabled("on")).toBe(true);

    applyUiMotionPreference("off");
    expect(document.documentElement.dataset.motion).toBe("off");
    expect(isUiMotionReduced()).toBe(true);

    applyUiMotionPreference("on");
    expect(document.documentElement.dataset.motion).toBe("on");
    expect(isUiMotionReduced()).toBe(false);
  });

  it("plays semantic icon WAAPI motion when enabled and stays completely still when off", () => {
    const btn = document.createElement("button");
    btn.className = "qp-btn";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "lucide lucide-settings");
    const animateMock = vi.fn(() => ({ cancel: vi.fn() }) as unknown as Animation);
    (svg as unknown as { animate: typeof animateMock }).animate = animateMock;
    btn.appendChild(svg);
    document.body.appendChild(btn);

    // 关闭动画时绝不触发 animate
    applyUiMotionPreference("off");
    playIcon(svg);
    hoverIcons({ target: btn, relatedTarget: null });
    expect(animateMock).not.toHaveBeenCalled();

    // 开启动画时触发旋转动效，且末帧归零为 transform: "none"
    applyUiMotionPreference("on");
    hoverIcons({ target: btn, relatedTarget: null });
    expect(animateMock).toHaveBeenCalledTimes(1);
    const [frames, opts] = animateMock.mock.calls[0] as unknown as [
      Keyframe[],
      KeyframeAnimationOptions,
    ];
    expect(frames[frames.length - 1]?.transform).toBe("none");
    expect(opts.duration).toBe(420);

    btn.remove();
  });
});
