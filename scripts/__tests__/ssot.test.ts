import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  parseStrictYaml,
  syncSsot,
  validateSchema,
  validateSemantics,
} from "../sync-ssot.mjs";
import {
  checkObsidianRelease,
  hasValidDirectiveDescription,
  scanObsidianSourceViolations,
} from "../check-obsidian-release.mjs";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const REAL_SCHEMA = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, "config", "ssot.schema.json"), "utf8"),
);
const REAL_YAML = fs.readFileSync(
  path.join(REPO_ROOT, "config", "ssot.yaml"),
  "utf8",
);

const tempDirs: string[] = [];

function makeTempRepo(yamlOverride?: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mkn-ssot-test-"));
  tempDirs.push(root);

  const yamlText = yamlOverride ?? REAL_YAML;
  const parsed = parseStrictYaml(yamlText);
  const ver = String(parsed.version);
  const minApp = String(parsed.minAppVersion);

  const write = (rel: string, content: string) => {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, "utf8");
  };

  write("config/ssot.yaml", yamlText);
  write("config/ssot.schema.json", JSON.stringify(REAL_SCHEMA, null, 2) + "\n");

  for (const rel of [
    "package.json",
    "apps/desktop/package.json",
    "apps/obsidian/package.json",
    "apps/web/package.json",
    "packages/core/package.json",
    "packages/ui/package.json",
  ]) {
    write(rel, JSON.stringify({ name: rel, version: ver }, null, 2) + "\n");
  }
  write("manifest.json", "{}\n");
  write("apps/obsidian/manifest.json", "{}\n");
  write("versions.json", JSON.stringify({ [ver]: minApp }, null, 2) + "\n");
  write(
    "apps/desktop/src-tauri/tauri.conf.json",
    JSON.stringify({ productName: "MameKeyNote", version: ver }, null, 2) +
      "\n",
  );
  write(
    "apps/desktop/src-tauri/Cargo.toml",
    `[package]\nname = "mamekeynote-desktop"\nversion = "${ver}"\n`,
  );
  write(
    "apps/desktop/src-tauri/Cargo.lock",
    `[[package]]\nname = "mamekeynote-desktop"\nversion = "${ver}"\n`,
  );
  return root;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("SSOT 严格 YAML 解析与契约校验", () => {
  it("拒绝 Tab 缩进、重复键与非法缩进", () => {
    expect(() => parseStrictYaml("a:\n\tb: 1\n")).toThrow(/Tab/);
    expect(() => parseStrictYaml('a: "1"\na: "2"\n')).toThrow(/重复键/);
    expect(() => parseStrictYaml("a:\n    b: 1\n")).toThrow(/2 个空格/);
    expect(() => parseStrictYaml("  a: 1\n")).toThrow(/顶层不能缩进/);
  });

  it("Schema 校验拒绝缺失必填项、错误类型与未声明额外键", () => {
    const parsed = parseStrictYaml(REAL_YAML);
    expect(() => validateSchema(parsed, REAL_SCHEMA)).not.toThrow();

    const extra = { ...parsed, unknownFlag: true };
    expect(() => validateSchema(extra, REAL_SCHEMA)).toThrow(/未声明的额外字段/);

    const badVersion = { ...parsed, version: "v0.2.7" };
    expect(() => validateSchema(badVersion, REAL_SCHEMA)).toThrow(/不匹配正则/);

    const badSchemaVer = { ...parsed, schemaVersion: 2 };
    expect(() => validateSchema(badSchemaVer, REAL_SCHEMA)).toThrow(/必须等于 1/);
  });

  it("语义校验区分开发态（空 sha256 允许）与发版态（--release 拒绝空 sha256）", () => {
    const parsed = parseStrictYaml(REAL_YAML);
    const devState = {
      ...parsed,
      desktopInstaller: { ...parsed.desktopInstaller, sha256: "" },
    };
    expect(() => validateSchema(devState, REAL_SCHEMA)).not.toThrow();
    expect(() => validateSemantics(devState, { release: false })).not.toThrow();
    expect(() => validateSemantics(devState, { release: true })).toThrow(/sha256/);

    const badName = {
      ...parsed,
      desktopInstaller: {
        ...parsed.desktopInstaller,
        windowsFileName: "MameKeyNote_0.2.6_x64-setup.exe",
      },
    };
    expect(() => validateSemantics(badName)).toThrow(/windowsFileName/);
  });

  it("--check 严格只读且不修改文件字节与 mtime；sync 生成后零漂移", () => {
    const root = makeTempRepo();
    const manifestPath = path.join(root, "manifest.json");
    const beforeBytes = fs.readFileSync(manifestPath);
    const beforeMtime = fs.statSync(manifestPath).mtimeMs;

    const checkBefore = syncSsot({ rootDir: root, checkOnly: true });
    expect(checkBefore.drifts.length).toBeGreaterThan(0);
    expect(checkBefore.written).toBe(0);
    expect(fs.readFileSync(manifestPath).equals(beforeBytes)).toBe(true);
    expect(fs.statSync(manifestPath).mtimeMs).toBe(beforeMtime);
    expect(
      fs.existsSync(path.join(root, "packages/core/src/generated/appMeta.ts")),
    ).toBe(false);

    const written = syncSsot({ rootDir: root, checkOnly: false });
    expect(written.written).toBeGreaterThan(0);

    const checkAfter = syncSsot({ rootDir: root, checkOnly: true, release: true });
    expect(checkAfter.drifts).toEqual([]);

    // 模拟发版前 Cargo.lock 仍停留在旧版本：日常 --check 放行，--release 拦截
    fs.writeFileSync(
      path.join(root, "apps/desktop/src-tauri/Cargo.lock"),
      '[[package]]\nname = "mamekeynote-desktop"\nversion = "0.2.6"\n',
      "utf8",
    );
    expect(syncSsot({ rootDir: root, checkOnly: true, release: false }).drifts).toEqual([]);
    const lockDrift = syncSsot({ rootDir: root, checkOnly: true, release: true }).drifts;
    expect(lockDrift.some((d) => d.relPath === "apps/desktop/src-tauri/Cargo.lock")).toBe(true);
  });

  it("当前真实仓库通过 SSOT 与 Obsidian 审核检查且零漂移", () => {
    const ssotRes = syncSsot({ rootDir: REPO_ROOT, checkOnly: true, release: true });
    expect(ssotRes.drifts).toEqual([]);

    const obsRes = checkObsidianRelease({ rootDir: REPO_ROOT });
    expect(obsRes.errors).toEqual([]);
  });

  it("check-obsidian-release 精准拦截无说明 directive 注释与多余 .exe 资产", () => {
    expect(
      hasValidDirectiveDescription(
        "// eslint-disable-next-line react-hooks/exhaustive-deps",
      ),
    ).toBe(false);
    expect(
      hasValidDirectiveDescription(
        "// eslint-disable-next-line react-hooks/exhaustive-deps -- 显式依赖 locale",
      ),
    ).toBe(true);
    expect(hasValidDirectiveDescription("// @ts-expect-error")).toBe(false);
    expect(
      hasValidDirectiveDescription("// @ts-expect-error 测试非法输入类型"),
    ).toBe(true);

    const root = makeTempRepo();
    syncSsot({ rootDir: root, checkOnly: false });
    const releaseDir = path.join(root, "release-test");
    fs.mkdirSync(releaseDir, { recursive: true });
    fs.writeFileSync(path.join(releaseDir, "main.js"), "", "utf8");
    fs.writeFileSync(path.join(releaseDir, "manifest.json"), "{}", "utf8");
    fs.writeFileSync(
      path.join(releaseDir, "MameKeyNote_0.2.7_x64-setup.exe"),
      "",
      "utf8",
    );

    const res = checkObsidianRelease({ rootDir: root, releaseDir });
    expect(res.errors.some((e) => e.includes("MameKeyNote_0.2.7_x64-setup.exe"))).toBe(true);
  });

  it("check-obsidian-release 精准拦截 Obsidian 源码过审红线且忽略注释说明", () => {
    const sample = [
      "// 注释说明：禁止 innerHTML、document.createElement、console.log、vault.adapter 与 createEl(\"h2\")",
      "/* 块注释中也不应误报 outerHTML / insertAdjacentHTML */",
      "el.innerHTML = '<b>x</b>';",
      "el.outerHTML = '<div />';",
      "el.insertAdjacentHTML('beforeend', '<p />');",
      "const node = document.createElement('div');",
      "containerEl.createEl('h2', { text: 'Bad Heading' });",
      "containerEl.createEl(\"h6\", { text: 'Bad Heading 6' });",
      "console.log('debug');",
      "await app.vault.adapter.write('a.json', '{}');",
    ].join("\n");

    const violations = scanObsidianSourceViolations(sample, "apps/obsidian/src/bad.ts");
    expect(violations.some((v) => v.includes(":3 [no-raw-html-dom]"))).toBe(true);
    expect(violations.some((v) => v.includes(":4 [no-raw-html-dom]"))).toBe(true);
    expect(violations.some((v) => v.includes(":5 [no-raw-html-dom]"))).toBe(true);
    expect(violations.some((v) => v.includes(":6 [no-document-create-element]"))).toBe(true);
    expect(violations.some((v) => v.includes(":7 [no-manual-heading-create-el]"))).toBe(true);
    expect(violations.some((v) => v.includes(":8 [no-manual-heading-create-el]"))).toBe(true);
    expect(violations.some((v) => v.includes(":9 [no-console-log]"))).toBe(true);
    expect(violations.some((v) => v.includes(":10 [no-vault-adapter]"))).toBe(true);
    expect(violations).toHaveLength(8);

    // 集成到 checkObsidianRelease 临时仓库验证目录扫描
    const root = makeTempRepo();
    syncSsot({ rootDir: root, checkOnly: false });
    const badFile = path.join(root, "apps/obsidian/src/bad.ts");
    fs.mkdirSync(path.dirname(badFile), { recursive: true });
    fs.writeFileSync(badFile, "containerEl.createEl('h3', { text: 'Heading' });\n", "utf8");
    const res = checkObsidianRelease({ rootDir: root });
    expect(res.errors.some((e) => e.includes("no-manual-heading-create-el"))).toBe(true);
  });

  it("工程脚本 CLI 支持 --help 并拒绝未知参数防止静默写盘", () => {
    for (const scriptRel of [
      "scripts/sync-ssot.mjs",
      "scripts/check-arch.mjs",
      "scripts/check-style-debt.mjs",
      "scripts/check-obsidian-release.mjs",
    ]) {
      const scriptPath = path.join(REPO_ROOT, scriptRel);
      const helpOut = execFileSync(process.execPath, [scriptPath, "--help"], {
        encoding: "utf8",
      });
      expect(helpOut).toContain("用法:");

      let failed = false;
      try {
        execFileSync(process.execPath, [scriptPath, "--unknown-flag-xyz"], {
          encoding: "utf8",
          stdio: "pipe",
        });
      } catch (err) {
        failed = true;
        expect((err as { status?: number }).status).toBe(2);
      }
      expect(failed).toBe(true);
    }
  });
});
