import { TFile, type App } from "obsidian";
import {
  addCustomModifier,
  bindingsEqual,
  findBinding,
  isStandardModifier,
  KeymapValidationError,
  normalizeModifiers,
  parseKeymapJson,
  removeBinding,
  serializeKeymap,
  setCategoryColor,
  upsertBinding,
  type Binding,
  type Keymap,
  type Modifier,
} from "@mamekeynote/core";
import type { PopoverSaveResult } from "@mamekeynote/ui";

class VaultBindingConflictError extends Error {
  readonly remoteBinding?: Binding;

  constructor(message: string, remoteBinding?: Binding) {
    super(message);
    this.name = "VaultBindingConflictError";
    this.remoteBinding = remoteBinding;
  }
}

export interface VaultBindingMutation {
  readonly mods: readonly Modifier[];
  readonly code: string;
  readonly baseBinding: Binding | undefined;
  readonly next:
    | { readonly kind: "upsert"; readonly action: string; readonly category: string; readonly note: string }
    | { readonly kind: "delete" };
  readonly force?: boolean;
}

/**
 * 使用 Obsidian `vault.process` 原子地读取最新文件、校验、冲突检测并仅更新目标绑定。
 * - 损坏文件绝不写入；
 * - 若目标绑定在打开弹窗后被外部修改，抛出冲突并返回选择项，绝不静默覆盖；
 * - 若外部只改了其他按键，保留外部改动并合并写入当前按键。
 */
export async function mutateVaultBinding(
  app: App,
  filePath: string,
  mutation: VaultBindingMutation,
): Promise<{ result: PopoverSaveResult; updatedKeymap?: Keymap }> {
  const abstractFile = app.vault.getAbstractFileByPath(filePath);
  if (!(abstractFile instanceof TFile)) {
    return {
      result: {
        ok: false,
        kind: "error",
        message: `找不到文件：${filePath}，写入已中止`,
      },
    };
  }

  let updatedKeymap: Keymap | undefined;

  try {
    await app.vault.process(abstractFile, (latestRaw) => {
      const latestKeymap = parseKeymapJson(latestRaw);
      const normalizedMods = normalizeModifiers(mutation.mods);
      const currentRemote = findBinding(
        latestKeymap,
        normalizedMods,
        mutation.code,
      );

      if (
        !mutation.force &&
        !bindingsEqual(currentRemote, mutation.baseBinding)
      ) {
        throw new VaultBindingConflictError(
          "该按键绑定已被其他程序修改，请选择覆盖写入或放弃并刷新：",
          currentRemote,
        );
      }

      let workingKeymap = latestKeymap;
      if (mutation.next.kind === "upsert") {
        for (const mod of normalizedMods) {
          if (!isStandardModifier(mod)) {
            workingKeymap = addCustomModifier(workingKeymap, mod);
          }
        }
      }

      const nextKeymap =
        mutation.next.kind === "delete"
          ? removeBinding(workingKeymap, normalizedMods, mutation.code)
          : upsertBinding(workingKeymap, {
              mods: normalizedMods,
              code: mutation.code,
              action: mutation.next.action,
              category: mutation.next.category,
              note: mutation.next.note,
            });

      updatedKeymap = nextKeymap;
      return serializeKeymap(nextKeymap);
    });

    return { result: { ok: true }, updatedKeymap };
  } catch (error) {
    if (error instanceof VaultBindingConflictError) {
      return {
        result: {
          ok: false,
          kind: "conflict",
          message: error.message,
          remoteBinding: error.remoteBinding,
        },
      };
    }
    if (error instanceof KeymapValidationError) {
      return {
        result: {
          ok: false,
          kind: "error",
          message: `目标文件已损坏，已禁止写入：${error.message}`,
        },
      };
    }
    const detail = error instanceof Error ? error.message : String(error);
    return {
      result: {
        ok: false,
        kind: "error",
        message: `写入失败（已保留你的输入）：${detail}`,
      },
    };
  }
}

export async function mutateVaultCategoryColor(
  app: App,
  filePath: string,
  category: string,
  hexColor: string | null,
): Promise<Keymap | null> {
  const abstractFile = app.vault.getAbstractFileByPath(filePath);
  if (!(abstractFile instanceof TFile)) return null;
  let updated: Keymap | null = null;
  try {
    await app.vault.process(abstractFile, (latestRaw) => {
      const latestKeymap = parseKeymapJson(latestRaw);
      const nextKeymap = setCategoryColor(latestKeymap, category, hexColor);
      updated = nextKeymap;
      return serializeKeymap(nextKeymap);
    });
    return updated;
  } catch {
    return null;
  }
}
