import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["shared/test/**/*.test.ts", "content/test/**/*.test.ts", "spike/test/**/*.test.ts"],
  },
});
