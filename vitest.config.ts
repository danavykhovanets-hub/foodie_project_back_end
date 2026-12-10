import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          globals: true,
          include: ["tests/unit/**/*.test.ts"],
          env: { NODE_ENV: "test" },
        },
      },
      {
        test: {
          name: "integration",
          globals: true,
          include: ["tests/integration/**/*.test.ts"],
          env: { NODE_ENV: "test" },
          setupFiles: ["./tests/setup.ts"],
          // Integration tests share one database.
          fileParallelism: false,
        },
      },
    ],
  },
});
