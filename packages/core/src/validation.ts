import { getBindingId, isModifier, normalizeModifiers } from "./modifiers.js";
import {
  KeymapValidationError,
  type Binding,
  type Keymap,
  type Modifier,
} from "./types.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 校验并规范化未知对象为合法 Keymap。
 * 若结构损坏、字段缺失或存在重复的 mods + code，抛出 KeymapValidationError。
 */
export function validateKeymap(input: unknown): Keymap {
  if (!isRecord(input)) {
    throw new KeymapValidationError("快捷键文件格式损坏：根节点必须是 JSON 对象", [
      "root must be an object",
    ]);
  }

  const issues: string[] = [];

  if (input["version"] !== 1) {
    issues.push("version 必须为 1");
  }

  const app = input["app"];
  if (typeof app !== "string" || app.trim().length === 0) {
    issues.push("app 必须为非空字符串");
  }

  const layout = input["layout"];
  if (typeof layout !== "string" || layout.trim().length === 0) {
    issues.push("layout 必须为非空字符串");
  }

  const rawBindings = input["bindings"];
  if (!Array.isArray(rawBindings)) {
    issues.push("bindings 必须为数组");
  }

  const bindings: Binding[] = [];
  const seenIds = new Set<string>();

  if (Array.isArray(rawBindings)) {
    rawBindings.forEach((item, index) => {
      if (!isRecord(item)) {
        issues.push(`bindings[${index}] 必须是对象`);
        return;
      }

      const rawMods = item["mods"];
      if (!Array.isArray(rawMods)) {
        issues.push(`bindings[${index}].mods 必须是数组`);
        return;
      }

      const validMods: Modifier[] = [];
      let modsValid = true;
      const localModSet = new Set<Modifier>();
      for (const mod of rawMods) {
        if (!isModifier(mod)) {
          issues.push(
            `bindings[${index}].mods 包含无效修饰键：${String(mod)}`,
          );
          modsValid = false;
        } else if (localModSet.has(mod)) {
          issues.push(`bindings[${index}].mods 包含重复修饰键：${mod}`);
          modsValid = false;
        } else {
          localModSet.add(mod);
          validMods.push(mod);
        }
      }

      const code = item["code"];
      if (typeof code !== "string" || code.trim().length === 0) {
        issues.push(`bindings[${index}].code 必须为非空字符串`);
        return;
      }

      const action = item["action"];
      if (typeof action !== "string") {
        issues.push(`bindings[${index}].action 必须为字符串`);
        return;
      }

      const note = item["note"];
      if (typeof note !== "string") {
        issues.push(`bindings[${index}].note 必须为字符串`);
        return;
      }

      const category = item["category"];
      if (typeof category !== "string") {
        issues.push(`bindings[${index}].category 必须为字符串`);
        return;
      }

      if (!modsValid) {
        return;
      }

      const normalizedMods = normalizeModifiers(validMods);
      const bindingId = getBindingId(normalizedMods, code);
      if (seenIds.has(bindingId)) {
        issues.push(`存在重复的快捷键绑定：${bindingId}`);
        return;
      }
      seenIds.add(bindingId);

      bindings.push({
        mods: normalizedMods,
        code,
        action,
        note,
        category,
      });
    });
  }

  if (issues.length > 0) {
    throw new KeymapValidationError(
      `快捷键文件校验失败（共 ${issues.length} 处错误）：${issues[0]}`,
      issues,
    );
  }

  return {
    version: 1,
    app: (app as string).trim(),
    layout: (layout as string).trim(),
    bindings,
  };
}

export function parseKeymapJson(rawJson: string): Keymap {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new KeymapValidationError(`JSON 解析失败：${detail}`, [detail]);
  }
  return validateKeymap(parsed);
}

export function serializeKeymap(keymap: Keymap): string {
  const validated = validateKeymap(keymap);
  return `${JSON.stringify(validated, null, 2)}\n`;
}
