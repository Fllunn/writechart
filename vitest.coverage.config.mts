import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: ["core", "frontend", "backend", "shared"],
    coverage: {
      provider: "v8",
      include: ["{core,frontend,backend,shared}/src/**/*.{ts,tsx}"],
      exclude: [
        "**/*.{test,spec,config}.{ts,tsx}",
        "**/*.d.ts",
        "**/{__tests__,__fixtures__,fixtures,test-support,test-helpers,dist,build}/**",
        "frontend/src/test-setup.ts",
        "backend/src/test-global-setup.ts",
        // Точки входа проверяют E2E, юнит-тестами они не покрываются (ADR-0022).
        "backend/src/server.ts",
        "frontend/src/main.tsx",
        "**/*.worker.ts",
      ],
      // Порог по каждому пакету, без общего: средний по проекту прячет слабый пакет (ADR-0022).
      thresholds: Object.fromEntries(
        ["core", "frontend", "backend", "shared"].map((name) => [
          `${name}/src/**`,
          { lines: 80, statements: 80, functions: 80, branches: 80 },
        ]),
      ),
      reporter: [
        process.env.COVERAGE_DETAIL === "1"
          ? ["text", { summarizer: "nested", skipFull: false, maxCols: 140 }]
          : "json-summary",
        "lcovonly",
      ],
    },
  },
});
