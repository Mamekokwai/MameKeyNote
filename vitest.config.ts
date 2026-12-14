import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/core/tests/**/*.test.ts",
      "packages/ui/tests/**/*.test.tsx",
    ],
    passWithNoTests: true,
  },
});
