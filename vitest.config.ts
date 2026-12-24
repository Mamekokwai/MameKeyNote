import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/core/tests/**/*.test.ts",
      "packages/ui/tests/**/*.test.tsx",
      "packages/ui/tests/**/*.test.ts",
      "apps/web/tests/**/*.test.tsx",
      "apps/web/tests/**/*.test.ts",
      "apps/desktop/tests/**/*.test.ts",
      "scripts/__tests__/**/*.test.ts",
    ],
    environmentOptions: {
      jsdom: {
        url: "http://localhost/",
      },
    },
    poolOptions: {
      forks: {
        execArgv: ["--no-warnings=ExperimentalWarning"],
      },
      threads: {
        execArgv: ["--no-warnings=ExperimentalWarning"],
      },
    },
    passWithNoTests: false,
  },
});
