import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { KeyboardScalePreset, Modifier, ResolvedLocale } from "@mamekeynote/core";
import type {
  ColorScheme,
  PopoverSavePayload,
  ReferenceLayerGlass,
  ThemeVariant,
} from "@mamekeynote/ui";

export interface BindingPopoverWindowPayload {
  readonly kind?: "binding";
  readonly code: string;
  readonly label: string;
  readonly layer: readonly Modifier[];
  readonly keymapJson: string;
  readonly locale: ResolvedLocale;
  readonly themeVariant: "light" | "dark";
  readonly existingCategories: readonly string[];
  readonly categorySlots?: Readonly<Record<string, number>>;
}

export interface AppearancePopoverPatch {
  readonly scope?: "global" | "app";
  readonly appName?: string;
  readonly headerOpacity?: number;
  readonly containerOpacity?: number;
  readonly keycapOpacity?: number;
  readonly unboundKeycapMinOpacity?: number;
  readonly boundKeycapMinOpacity?: number;
  readonly globalOpacity?: number;
  readonly windowScale?: number;
  readonly keyboardScale?: KeyboardScalePreset;
  readonly showFrame?: boolean;
  readonly windowEffect?: "none" | "acrylic";
  readonly frostStrength?: number;
  readonly frostOpacity?: number;
  readonly blurRadius?: number;
  readonly frostStyle?: "acrylic" | "blur";
  readonly frostTint?: "auto" | "light" | "dark";
  readonly frostCorner?: "round" | "small" | "square";
  readonly headerGlass?: ReferenceLayerGlass;
  readonly keycapGlass?: ReferenceLayerGlass;
  readonly liveKeyPress?: boolean;
  readonly themeVariant?: ThemeVariant;
  readonly colorScheme?: ColorScheme;
}

export interface AppearancePopoverWindowPayload {
  readonly kind: "appearance";
  readonly locale: ResolvedLocale;
  readonly appName: string;
  readonly isPerAppOverride: boolean;
  readonly themeVariant: ThemeVariant;
  readonly colorScheme: ColorScheme;
  readonly globalOpacity: number;
  readonly headerOpacity: number;
  readonly containerOpacity: number;
  readonly keycapOpacity: number;
  readonly unboundKeycapMinOpacity?: number;
  readonly boundKeycapMinOpacity?: number;
  readonly windowScale: number;
  readonly keyboardScale: KeyboardScalePreset;
  readonly baseActionFontPx: number;
  readonly baseLabelFontPx: number;
  readonly showFrame: boolean;
  readonly windowEffect: "none" | "acrylic";
  readonly frostStrength: number;
  readonly frostOpacity: number;
  readonly blurRadius: number;
  readonly frostStyle: "acrylic" | "blur";
  readonly frostTint: "auto" | "light" | "dark";
  readonly frostCorner: "round" | "small" | "square";
  readonly headerGlass: ReferenceLayerGlass;
  readonly keycapGlass: ReferenceLayerGlass;
  readonly liveKeyPress?: boolean;
}

export interface CandidatePopoverItem {
  readonly id: string;
  readonly name: string;
  readonly nameEn?: string;
  readonly aliases?: readonly string[];
  readonly source: "local" | "store";
  readonly fileName?: string;
  readonly storeEntryId?: string;
  readonly shortcutCount?: number;
}

export interface CandidatesPopoverWindowPayload {
  readonly kind: "candidates";
  readonly locale: ResolvedLocale;
  readonly themeVariant: ThemeVariant;
  readonly colorScheme?: ColorScheme;
  readonly exeName: string;
  readonly initialMode?: "candidates" | "all";
  readonly currentMatchedId?: string;
  readonly currentMatchedName?: string;
  readonly currentMatchedSource?: "local" | "store";
  readonly candidates: readonly CandidatePopoverItem[];
  readonly allOptions?: readonly CandidatePopoverItem[];
}

export type PopoverWindowPayload =
  | BindingPopoverWindowPayload
  | AppearancePopoverWindowPayload
  | CandidatesPopoverWindowPayload;

export async function getPopoverPayloadDesktop(): Promise<PopoverWindowPayload | null> {
  return invoke<PopoverWindowPayload | null>("get_keybinding_popover_payload");
}

export function subscribePopoverUpdateDesktop(
  cb: (payload: PopoverWindowPayload) => void,
): () => void {
  let disposed = false;
  let unlisten: (() => void) | undefined;
  void listen<PopoverWindowPayload>("popover://update", (ev) => {
    if (!disposed && ev.payload) {
      cb(ev.payload);
    }
  })
    .then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlisten = fn;
      }
    })
    .catch(() => {});

  return () => {
    disposed = true;
    unlisten?.();
  };
}

export function notifyPopoverReadyDesktop(): void {
  void invoke<void>("popover_ready").catch(() => {});
}

export function resizePopoverWindowDesktop(height: number): void {
  void invoke<void>("resize_keybinding_popover", { height }).catch(() => {});
}

export function closePopoverWindowDesktop(): void {
  void invoke<void>("emit_popover_action", {
    eventName: "popover://close",
    payload: {},
  }).catch(() => {});
  void invoke<void>("close_keybinding_popover").catch(() => {});
}

export async function emitPopoverSaveDesktop(
  layer: readonly Modifier[],
  code: string,
  payload: PopoverSavePayload,
): Promise<void> {
  await invoke<void>("emit_popover_action", {
    eventName: "popover://save",
    payload: { layer, code, payload },
  });
}

export async function emitPopoverDeleteDesktop(
  layer: readonly Modifier[],
  code: string,
): Promise<void> {
  await invoke<void>("emit_popover_action", {
    eventName: "popover://delete",
    payload: { layer, code },
  });
}

export function emitPopoverCategoryColorDesktop(
  category: string,
  hexColor: string | null,
): void {
  void invoke<void>("emit_popover_action", {
    eventName: "popover://category-color",
    payload: { category, hexColor },
  }).catch(() => {});
}

export function emitPopoverCategoryLabelDesktop(
  category: string,
  targetLocale: ResolvedLocale,
  label: string,
): void {
  void invoke<void>("emit_popover_action", {
    eventName: "popover://category-label",
    payload: { category, targetLocale, label },
  }).catch(() => {});
}

export function emitPopoverAppearanceDesktop(
  patch: AppearancePopoverPatch,
): void {
  void invoke<void>("emit_popover_action", {
    eventName: "popover://appearance",
    payload: patch,
  }).catch(() => {});
}

export function emitPopoverSelectCandidateDesktop(
  exeName: string,
  candidate: CandidatePopoverItem,
): void {
  void invoke<void>("emit_popover_action", {
    eventName: "popover://select-candidate",
    payload: { exeName, candidate },
  }).catch(() => {});
}
