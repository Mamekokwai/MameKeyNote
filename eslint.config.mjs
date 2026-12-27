import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";
import reactHooks from "eslint-plugin-react-hooks";

export default defineConfig([
  globalIgnores([
    "node_modules/**",
    "dist/**",
    "**/dist/**",
    "**/.astro/**",
    ".workbuddy/**",
    "apps/desktop/src-tauri/**",
    "apps/obsidian/main.js",
    "apps/obsidian/styles.css",
    "apps/obsidian/esbuild.config.mjs",
    "apps/web/astro.config.mjs",
    "apps/web/scripts/**",
    "scripts/**",
    "docs/**",
    "**/tests/**",
    "vitest.config.ts",
    "**/vite.config.ts",
    "eslint.config.mjs",
  ]),
  ...obsidianmd.configs.recommended,
  {
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: {
      "react-hooks": reactHooks,
    },
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "obsidianmd/sample-names": "off",
      "react-hooks/exhaustive-deps": "warn",
      // 与 Obsidian 社区审核后台等级对齐：以下 6 项在官方扫描中为 Warning（不阻断发布），
      // 保留 warn 以便日常可见、逐步清理，同时所有官方 Error 项（含 no-unsupported-api、platform 等）维持 error 拦截。
      "@typescript-eslint/no-unnecessary-type-assertion": "warn",
      "@typescript-eslint/no-redundant-type-constituents": "warn",
      "@typescript-eslint/no-unsafe-assignment": "warn",
      "@typescript-eslint/no-base-to-string": "warn",
      "@typescript-eslint/restrict-template-expressions": "warn",
      "obsidianmd/no-misused-promises": "warn",
    },
  },
  {
    // apps/obsidian/src 保持更严格红线：禁止误用 Promise
    files: ["apps/obsidian/src/**/*.{ts,tsx}"],
    rules: {
      "obsidianmd/no-misused-promises": "error",
    },
  },
]);
