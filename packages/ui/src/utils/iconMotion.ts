/**
 * 语义化图标微动效引擎（移植自 Argus `icon_motion.rs` / `iconMotion.ts`）。
 *
 * 工程原则：
 * - 零第三方依赖，直接调用浏览器原生 Web Animations API (`Element.animate`)；
 * - 静止即零变换、零常驻帧，结束后严格归位到 `transform: none` 保持整像素锐利；
 * - 单次播放不循环；尊重 `DeviceSettings.uiMotion` 与 `prefers-reduced-motion: reduce`；
 * - JSDOM / 旧环境安全降级（无 `animate` 时静默返回）。
 */

export type IconMotionKind =
  | { readonly kind: "spin" | "swing"; readonly degrees: number }
  | { readonly kind: "nudge"; readonly x: number; readonly y: number }
  | { readonly kind: "pop" | "blink" | "enter" };

const spin = (degrees: number): IconMotionKind => ({ kind: "spin", degrees });
const swing = (degrees: number): IconMotionKind => ({ kind: "swing", degrees });
const nudge = (x: number, y: number): IconMotionKind => ({ kind: "nudge", x, y });

const ICON_MOTIONS: Readonly<Record<string, IconMotionKind>> = {
  // 六齿齿轮旋转 1/6 圈正好自重合
  settings: spin(-60),
  refresh: spin(-360),
  restart: spin(-360),
  reset: spin(360),
  rotate: spin(-360),
  undo: swing(-32),
  redo: swing(32),
  history: swing(-40),
  clock: swing(-40),
  theme: swing(180),
  sun: swing(90),
  moon: swing(-25),
  pin: swing(-18),
  unpin: swing(-18),
  trash: swing(-12),
  sparkle: swing(18),
  store: swing(12),
  download: nudge(0, 2),
  export: nudge(0, 2),
  "chevron-down": nudge(0, 2),
  upload: nudge(0, -2),
  import: nudge(0, -2),
  "chevron-up": nudge(0, -2),
  external: nudge(1.5, -1.5),
  "arrow-right": nudge(2, 0),
  "chevron-right": nudge(2, 0),
  "arrow-left": nudge(-2, 0),
  "chevron-left": nudge(-2, 0),
  keyboard: nudge(0, 1.5),
  practice: nudge(0, 1.5),
  eye: { kind: "blink" },
  "eye-off": { kind: "blink" },
};

function getMotionDuration(m: IconMotionKind): number {
  if (m.kind === "spin") return Math.abs(m.degrees) >= 180 ? 620 : 420;
  if (m.kind === "swing") return 460;
  if (m.kind === "nudge") return 420;
  if (m.kind === "pop") return 320;
  if (m.kind === "blink") return 240;
  return 260;
}

function sampleCubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  t: number,
): number {
  const at = (a: number, b: number, s: number) =>
    3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * b + s * s * s;
  let lo = 0;
  let hi = 1;
  let s = t;
  for (let i = 0; i < 22; i += 1) {
    s = (lo + hi) / 2;
    if (at(x1, x2, s) < t) lo = s;
    else hi = s;
  }
  return at(y1, y2, s);
}

const easeMove = (t: number) => sampleCubicBezier(0.33, 0, 0.1, 1, t);
const easeOut = (t: number) => sampleCubicBezier(0.1, 0.9, 0.2, 1, t);
const thereAndBack = (t: number) =>
  Math.sin(Math.PI * sampleCubicBezier(0.33, 1, 0.68, 1, t));

function samplePose(m: IconMotionKind, t: number): Keyframe {
  let x = 0;
  let y = 0;
  let turn = 0;
  let sx = 1;
  let sy = 1;
  let opacity = 1;

  if (m.kind === "spin") {
    turn = m.degrees * (1 - easeMove(t));
  } else if (m.kind === "swing") {
    turn = m.degrees * thereAndBack(t);
  } else if (m.kind === "nudge") {
    const k = thereAndBack(t);
    x = m.x * k;
    y = m.y * k;
  } else if (m.kind === "pop") {
    sx = sy = 1 + 0.14 * thereAndBack(t);
  } else if (m.kind === "blink") {
    sy = 1 - 0.82 * Math.sin(Math.PI * t);
  } else {
    sx = sy = 0.6 + 0.4 * sampleCubicBezier(0.34, 1.56, 0.64, 1, t);
    opacity = easeOut(Math.min(1, t / 0.5));
  }

  const frame: Keyframe = {
    offset: t,
    transform: `translate(${x.toFixed(3)}px, ${y.toFixed(3)}px) rotate(${turn.toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`,
  };
  if (m.kind === "enter") frame.opacity = opacity;
  return frame;
}

let iconsStill = false;
const activeAnimations = new WeakMap<Element, Animation>();

/** 同步用户设置中的「界面动画」开关。 */
export function setIconsStill(still: boolean): void {
  iconsStill = still;
}

/** 当前运行环境是否处于动画静默态（用户关闭或系统减弱动画）。 */
export function isUiMotionReduced(): boolean {
  if (iconsStill) return true;
  if (typeof document !== "undefined") {
    if (document.documentElement?.dataset.motion === "off") return true;
  }
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }
  return false;
}

/** 推断 Lucide SVG 或显式标注的图标语义类型。 */
function resolveIconMotion(svg: Element): IconMotionKind {
  const explicit = svg.getAttribute("data-mkn-icon")?.trim().toLowerCase();
  if (explicit && ICON_MOTIONS[explicit]) {
    return ICON_MOTIONS[explicit]!;
  }
  const cls = (svg.getAttribute("class") ?? "").toLowerCase();
  if (cls.includes("lucide-settings") || cls.includes("lucide-cog")) return ICON_MOTIONS.settings!;
  if (cls.includes("lucide-refresh") || cls.includes("lucide-rotate-cw")) return ICON_MOTIONS.refresh!;
  if (cls.includes("lucide-rotate-ccw") || cls.includes("lucide-undo")) return ICON_MOTIONS.undo!;
  if (cls.includes("lucide-redo")) return ICON_MOTIONS.redo!;
  if (cls.includes("lucide-history") || cls.includes("lucide-clock")) return ICON_MOTIONS.history!;
  if (cls.includes("lucide-sun")) return ICON_MOTIONS.sun!;
  if (cls.includes("lucide-moon")) return ICON_MOTIONS.moon!;
  if (cls.includes("lucide-pin")) return ICON_MOTIONS.pin!;
  if (cls.includes("lucide-trash")) return ICON_MOTIONS.trash!;
  if (cls.includes("lucide-download")) return ICON_MOTIONS.download!;
  if (cls.includes("lucide-upload")) return ICON_MOTIONS.upload!;
  if (cls.includes("lucide-external-link")) return ICON_MOTIONS.external!;
  if (cls.includes("lucide-chevron-down")) return ICON_MOTIONS["chevron-down"]!;
  if (cls.includes("lucide-chevron-up")) return ICON_MOTIONS["chevron-up"]!;
  if (cls.includes("lucide-chevron-right") || cls.includes("lucide-arrow-right")) return ICON_MOTIONS["arrow-right"]!;
  if (cls.includes("lucide-chevron-left") || cls.includes("lucide-arrow-left")) return ICON_MOTIONS["arrow-left"]!;
  if (cls.includes("lucide-keyboard")) return ICON_MOTIONS.keyboard!;
  if (cls.includes("lucide-eye")) return ICON_MOTIONS.eye!;
  if (cls.includes("lucide-store") || cls.includes("lucide-shopping")) return ICON_MOTIONS.store!;
  return { kind: "pop" };
}

/** 触发单个图标的一次性微动效（默认按语义匹配，entering=true 时播放弹性入场）。 */
export function playIcon(svg: Element | null | undefined, entering = false): void {
  if (!svg || isUiMotionReduced() || typeof svg.animate !== "function") return;
  const motion: IconMotionKind = entering
    ? { kind: "enter" }
    : resolveIconMotion(svg);
  const ms = getMotionDuration(motion);
  const steps = Math.max(8, Math.ceil(ms / 16));
  const frames: Keyframe[] = [];
  for (let i = 0; i < steps; i += 1) {
    frames.push(samplePose(motion, i / steps));
  }
  frames.push({
    offset: 1,
    transform: "none",
    ...(entering ? { opacity: 1 } : {}),
  });
  activeAnimations.get(svg)?.cancel();
  const anim = svg.animate(frames, { duration: ms, easing: "linear" });
  activeAnimations.set(svg, anim);
}

const INTERACTIVE_ICON_HOSTS =
  ".qp-btn, .qp-nav-btn, .qp-nav-toggle-btn, .qp-nav-item, .qp-topbar-tab, .qp-settings-nav-item, .qp-icon-hit-btn, .qp-store-view-btn, .qp-seg-btn[aria-pressed='false'], [data-mkn-icon-host]";

/** 挂载在容器 onPointerOver 上：指针移入交互控件时自动触发其内部图标微动效。 */
export function hoverIcons(event: {
  target: EventTarget | null;
  relatedTarget: EventTarget | null;
}): void {
  if (isUiMotionReduced()) return;
  if (!(event.target instanceof Element)) return;
  const host = event.target.closest(INTERACTIVE_ICON_HOSTS);
  if (!host) return;
  if (event.relatedTarget instanceof Node && host.contains(event.relatedTarget)) {
    return;
  }
  const svg = host.querySelector("svg");
  if (svg) playIcon(svg, false);
}
