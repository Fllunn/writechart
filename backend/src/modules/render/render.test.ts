import { sampleDocuments } from "@writechart/core/sample-code";
import { beforeAll, describe, expect, test } from "vitest";
import { createRenderer, type RenderJob, type RenderRequest, type Renderer } from "./render.ts";

let render: Renderer;
beforeAll(async () => {
  render = await createRenderer();
});

const limits = { codeLength: 3000, blocks: 500, sheets: 20 };
const base: RenderRequest = {
  code: "x = 1\nprint(x)",
  language: "python",
  comments: true,
  splitSheets: true,
  appearance: {},
  format: "svg",
};
const prints = (count: number) => Array.from({ length: count }, (_, i) => `print(${i})`).join("\n");
const job = (request: Partial<RenderRequest>, jobLimits = limits): RenderJob => ({
  request: { ...base, ...request },
  limits: jobLimits,
});

function texts(result: ReturnType<Renderer>): string[] {
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
  return result.items.map((item) => (item.type === "text" ? item.text : ""));
}

describe("render", () => {
  test.each(Object.entries(sampleDocuments))("builds the %s sample", (language, code) => {
    const result = render(job({ code, language: language as RenderRequest["language"] }));
    expect(result.ok).toBe(true);
    const [svg = ""] = texts(result);
    expect(svg).toMatch(/^<svg /);
    expect(svg).toContain(">Начало<");
  });

  test("SVG has no data-* marks of the site", () => {
    const [svg = ""] = texts(render(job({ code: "if x > 0:\n    print(x)" })));
    expect(svg).not.toContain("data-");
    expect(svg).toContain("<polygon");
  });

  test("draw.io is one text with all sheets", () => {
    const result = render(job({ code: prints(150), format: "drawio" }));
    const all = texts(result);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatch(/^<mxfile/);
    expect(result.ok && result.sheets).toBeGreaterThan(1);
    expect(all[0]?.match(/<diagram /g)).toHaveLength(result.ok ? result.sheets : 0);
  });

  test("appearance and comments reach the core", () => {
    const [svg = ""] = texts(
      render(
        job({
          code: "x = 1  # один",
          appearance: { startLabel: "Старт", endLabel: "Стоп" },
        }),
      ),
    );
    expect(svg).toContain(">Старт<");
    expect(svg).toContain(">один<");
    const [plain = ""] = texts(render(job({ code: "x = 1  # один", comments: false })));
    expect(plain).not.toContain(">один<");
  });

  test("syntax error: errors with the line, no sheets", () => {
    const result = render(job({ code: "x = 1\nif x >:\n    print(x)" }));
    expect(result.ok).toBe(false);
    expect(result.ok ? [] : result.errors.map((e) => e.line)).toContain(2);
  });

  test("warnings come with the sheets", () => {
    const result = render(job({ code: "with open('f') as f:\n    print(f)" }));
    expect(result.ok && result.warnings.map((w) => w.line)).toEqual([1]);
  });

  test("code over the limit is refused before parsing", () => {
    const result = render(job({ code: "x".repeat(3001) }));
    expect(result).toEqual({
      ok: false,
      errors: [{ message: "Код длиннее 3000 символов" }],
      warnings: [],
    });
  });

  test("more blocks or sheets than the limit is refused", () => {
    const blocks = render(job({ code: prints(30) }, { ...limits, blocks: 20 }));
    expect(blocks.ok ? "" : blocks.errors[0]?.message).toBe(
      "Схема больше 20 блоков: сократите код",
    );
    const sheets = render(job({ code: prints(150) }, { ...limits, sheets: 1 }));
    expect(sheets.ok ? "" : sheets.errors[0]?.message).toBe("Схема больше 1 листов: сократите код");
  });
});

describe("PNG", () => {
  const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];

  test("one valid PNG per sheet, 300 dpi like the site", () => {
    const result = render(job({ code: prints(150), format: "png" }));
    if (!result.ok) throw new Error("no sheets");
    expect(result.items).toHaveLength(result.sheets);
    for (const item of result.items) {
      expect(item.type).toBe("png");
      const data = item.type === "png" ? item.data : new Uint8Array();
      expect([...data.subarray(0, 8)]).toEqual(pngSignature);
      const view = new DataView(data.buffer, data.byteOffset);
      // Лист 165 мм при 300 dpi — 1949 пикселей; pHYs — 11 811 точек на метр.
      expect(view.getUint32(16)).toBe(1949);
      const phys = Buffer.from(data).indexOf("pHYs");
      expect(view.getUint32(phys + 4)).toBe(11_811);
    }
  });

  test("a sheet too big for PNG is refused with advice", () => {
    const result = render(
      job(
        { code: prints(400), format: "png", splitSheets: false },
        { ...limits, codeLength: 10_000 },
      ),
    );
    expect(result.ok ? "" : result.errors[0]?.message).toMatch(/слишком большой для PNG/);
  });
});
