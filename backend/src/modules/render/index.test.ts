import { afterAll, expect, test } from "vitest";
import { createRenderPool } from "./index.ts";

const pool = createRenderPool({ maxQueue: 2, timeoutMs: 15_000 });
afterAll(() => pool.close());

test("the render thread builds a sheet off the request thread", async () => {
  const result = await pool.run({
    request: {
      code: "x = int(input())\nprint(x * 2)",
      language: "python",
      comments: true,
      splitSheets: true,
      appearance: {},
      format: "png",
    },
    limits: { codeLength: 3000, blocks: 500, sheets: 20 },
  });
  expect(result.ok).toBe(true);
  expect(result.ok && result.items[0]?.type).toBe("png");
});
