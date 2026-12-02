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
      ],
      reporter: [
        process.env.COVERAGE_DETAIL === "1"
          ? ["text", { summarizer: "nested", skipFull: false, maxCols: 140 }]
          : "json-summary",
        "lcovonly",
      ],
    },
  },
});
