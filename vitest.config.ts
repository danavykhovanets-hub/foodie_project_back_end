import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    include: ["tests/**/*.test.ts"],
    // Switches the app to the test database before any test file runs.
    setupFiles: ["./tests/setup.ts"],
    // Test files share one database, so they run one after another.
    fileParallelism: false,
  },
});
