const ILLEGAL_FILENAME_CHARS = /[<>:"/\\|?*]/g;
const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const MAX_FILENAME_LENGTH = 100;

function replaceControlChars(input: string): string {
  return Array.from(input, (ch) => (ch.charCodeAt(0) <= 0x1f ? "_" : ch)).join(
    "",
  );
}

/**
 * 将软件名转换为跨平台安全的文件名（不含 .json 扩展名），支持中文与 Unicode 字符。
 */
export function sanitizeAppFileName(rawName: string): string {
  let sanitized = replaceControlChars(rawName.trim())
    .replace(ILLEGAL_FILENAME_CHARS, "_")
    .replace(/\s+/g, " ")
    .replace(/_+/g, "_")
    .replace(/[. ]+$/g, "")
    .replace(/^[. ]+/g, "");

  if (sanitized.length > MAX_FILENAME_LENGTH) {
    sanitized = sanitized.slice(0, MAX_FILENAME_LENGTH).replace(/[. ]+$/g, "");
  }

  const baseStem = sanitized.split(".")[0] ?? sanitized;
  if (WINDOWS_RESERVED_NAMES.test(baseStem)) {
    sanitized = `_${sanitized}`;
  }

  return sanitized;
}

export function hasCaseInsensitiveDuplicate(
  fileName: string,
  existingNames: readonly string[],
): boolean {
  const target = fileName.toLocaleLowerCase();
  return existingNames.some((item) => item.toLocaleLowerCase() === target);
}

export type AppNameValidationResult =
  | { ok: true; appName: string; fileName: string }
  | { ok: false; error: string };

/**
 * 校验新建软件名：支持中文，处理非法字符与跨平台大小写不敏感重名冲突。
 */
export function validateNewAppName(
  rawName: string,
  existingFileNames: readonly string[],
): AppNameValidationResult {
  const appName = rawName.trim();
  if (appName.length === 0) {
    return { ok: false, error: "软件名称不能为空" };
  }

  const fileName = sanitizeAppFileName(appName);
  if (fileName.length === 0 || /^_+$/.test(fileName)) {
    return {
      ok: false,
      error: "软件名称包含过多非法字符，无法生成有效文件名",
    };
  }

  if (hasCaseInsensitiveDuplicate(fileName, existingFileNames)) {
    return {
      ok: false,
      error: `已存在同名或文件名冲突的软件（${fileName}），请更换名称`,
    };
  }

  return { ok: true, appName, fileName };
}

/**
 * 在需要自动避让重名时生成唯一文件名（例如 "剪映" -> "剪映 (2)"）。
 */
export function resolveUniqueFileName(
  rawName: string,
  existingFileNames: readonly string[],
): string {
  const base = sanitizeAppFileName(rawName) || "未命名软件";
  if (!hasCaseInsensitiveDuplicate(base, existingFileNames)) {
    return base;
  }

  let suffix = 2;
  while (suffix < 10000) {
    const candidate = `${base} (${suffix})`;
    if (!hasCaseInsensitiveDuplicate(candidate, existingFileNames)) {
      return candidate;
    }
    suffix += 1;
  }

  return `${base}_${Date.now()}`;
}
