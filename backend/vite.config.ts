import { cp, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv, type Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { assetSources } from "./src/modules/render/assets.ts";

// `.env` лежит в корне репозитория (как и для `--env-file-if-exists=../.env`).
const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);

/** Пакет с нативным бинарником: в бандл не входит, копируется в dist/node_modules. */
const resvg = "@resvg/resvg-js";

/**
 * Файлы построения рядом со сборкой: wasm и шрифты — в dist/render-assets
 * (их ищет `render/assets.ts`), `@resvg/*` — в dist/node_modules.
 */
function renderFiles(): Plugin {
  return {
    name: "writechart-render-files",
    apply: "build",
    async writeBundle({ dir }) {
      const out = dir ?? "dist";
      const assets = join(out, "render-assets");
      await mkdir(assets, { recursive: true });
      for (const [name, source] of Object.entries(assetSources)) {
        await cp(require.resolve(source), join(assets, name));
      }
      await cp(
        fileURLToPath(new URL("src/modules/render/fonts", import.meta.url)),
        join(assets, "fonts"),
        {
          recursive: true,
        },
      );
      // resvg-js и пакет с бинарником под платформу сборки (optionalDependencies).
      const scope = dirname(dirname(require.resolve(`${resvg}/package.json`)));
      await cp(scope, join(out, "node_modules", "@resvg"), { recursive: true, dereference: true });
    },
  };
}

export default defineConfig(({ mode }) => ({
  // Прод: dist/server.js и поток построения dist/render-worker.js со всеми пакетами
  // и shared внутри, кроме resvg (ADR-0014).
  build: {
    ssr: true,
    target: "node24",
    outDir: "dist",
    sourcemap: true,
    rolldownOptions: {
      input: {
        server: "src/server.ts",
        "render-worker": "src/modules/render/render.worker.ts",
      },
      output: { entryFileNames: "[name].js" },
    },
  },
  plugins: [renderFiles()],
  ssr: {
    noExternal: true,
    external: [resvg],
    // Встроенные модули Node остаются внешними.
    target: "node",
  },
  test: {
    environment: "node",
    // Тест без expect падает (ADR-0022).
    expect: { requireAssertions: true },
    // Vitest сам не кладёт `.env` в process.env; '' — все переменные, без префикса VITE_.
    env: loadEnv(mode, repoRoot, ""),
    globalSetup: ["./src/test-global-setup.ts"],
  },
}));
