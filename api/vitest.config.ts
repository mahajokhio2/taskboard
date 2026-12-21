import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Tests share one database, so run files one at a time.
    fileParallelism: false,
    include: ["test/**/*.test.ts"],
    setupFiles: ["./test/setup.js"],
    testTimeout: 20000,
  },
});
