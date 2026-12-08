import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Тест без expect падает (ADR-0022).
    expect: { requireAssertions: true },
  },
});
