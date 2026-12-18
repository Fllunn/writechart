import { describe, expect, test } from "vitest";
import { flowchart } from "../src/flowchart.ts";
import { convertPython } from "../src/languages/python.ts";
import { layout } from "../src/layout/layout.ts";
import { starterTemplates } from "../src/sample-code.ts";
import { renderSvg } from "../src/svg/render-svg.ts";
import { pythonLoopsAndFunctionsExamples } from "./test-support/examples.ts";
import { parsePython } from "./test-support/parse-python.ts";

async function build(code: string) {
  return flowchart(await parsePython(code));
}

async function svgOf(code: string): Promise<string> {
  const result = await build(code);
  if (result.sheets === null) throw new Error(result.errors.map((e) => e.message).join("\n"));
  return result.sheets[0]?.svg ?? "";
}

/** Текстовые фрагменты сгенерированного SVG, соединённые без разделителей. */
const textContent = (svg: string) =>
  Array.from(svg.matchAll(/>([^<>]+)</g), ([, text]) => text).join("");

function outlineFor(svg: string, label: string): string {
  const blocks = svg.matchAll(
    /<g data-block-id="[^"]+"><g>([^]*?)<\/g><g [^>]+>([^]*?)<\/g><\/g>/g,
  );
  for (const [, outline = "", text = ""] of blocks) {
    if (textContent(text) === label) return outline;
  }
  throw new Error(`В SVG нет блока «${label}»`);
}

const allowedElements = new Set(["svg", "g", "rect", "path", "polygon", "text", "tspan"]);

test("каждый учебный шаблон строится без диагностики в обоих режимах разбиения", async () => {
  expect(starterTemplates).toHaveLength(5);
  for (const { title, code } of starterTemplates) {
    const root = await parsePython(code);
    for (const splitSheets of [false, true]) {
      const { sheets, errors, warnings } = flowchart(root, { splitSheets });
      expect(errors, title).toEqual([]);
      expect(warnings, title).toEqual([]);
      expect(sheets?.[0]?.svg, title).toMatch(/^<svg /);
    }
  }
});

describe("flowchart", () => {
  test("генерация детерминирована: один код — один SVG", async () => {
    const code =
      "n = int(input())\ni = 1\nwhile i <= n:\n    if i % 2 == 0:\n        print(i)\n    i += 1";
    expect(await svgOf(code)).toBe(await svgOf(code));
  });

  test("размеры в мм, viewBox в тех же единицах: 15 мм символа — 15 мм на листе", async () => {
    const svg = await svgOf("x = 1");
    const match = svg.match(
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="([\d.]+)mm" height="([\d.]+)mm" viewBox="0 0 ([\d.]+) ([\d.]+)"/,
    );
    expect(match).not.toBeNull();
    expect(match?.[1]).toBe(match?.[3]);
    expect(match?.[2]).toBe(match?.[4]);
  });

  test("терминатор — путь из двух прямых и двух полуокружностей", async () => {
    const svg = await svgOf("");
    const paths = [...svg.matchAll(/<g data-block-id="b\d+"><g><path d="([^"]+)"/g)].map(
      (m) => m[1] ?? "",
    );
    expect(paths).toHaveLength(2);
    for (const d of paths) {
      expect(d).toMatch(
        /^M [\d.]+ [\d.]+ H [\d.]+ A ([\d.]+) \1 0 0 1 [\d.]+ [\d.]+ H [\d.]+ A \1 \1 0 0 1 [\d.]+ [\d.]+ Z$/,
      );
    }
  });

  test("в схеме текст «Начало», «Конец», «да», «нет»", async () => {
    const svg = await svgOf("if x > 0:\n    print(x)");
    for (const text of [">Начало<", ">Конец<"]) expect(svg).toContain(text);
    expect(svg).toMatch(
      /<g fill="#000" stroke="none" font-size="3\.21" text-anchor="start"><text [^>]*>да<\/text><text [^>]*>нет<\/text><\/g>/,
    );
  });

  test("стрелка classic заканчивается у центра стыка, линия — у выреза", () => {
    const drawing = layout({ body: [] }, { strokeWidth: 1 });
    const svg = renderSvg({
      ...drawing,
      width: 40,
      height: 40,
      lines: [
        {
          points: [
            { x: 20, y: 20 },
            { x: 10, y: 20 },
            { x: 10, y: 10 },
            { x: 20, y: 10 },
          ],
          arrows: [1, 2],
        },
        {
          points: [
            { x: 30, y: 15 },
            { x: 20, y: 15 },
          ],
          arrows: [1],
        },
        {
          points: [
            { x: 20, y: 15 },
            { x: 20, y: 25 },
          ],
          arrows: [],
        },
      ],
    });

    expect(svg).toContain('<g fill="none" stroke="#000" stroke-width="1" stroke-linecap="square">');
    expect(svg).toContain(
      '<path d="M 20 20 L 16.37 20 M 10 20 L 10 16.37 M 10 10 L 20 10" stroke-linecap="butt"/>',
    );
    expect(svg).toContain('<path d="M 30 15 L 26.37 15" stroke-linecap="butt"/>');
    expect(svg).toContain('<path d="M 20 15 L 20 25" stroke-linecap="butt"/>');

    const arrows = Array.from(
      svg.matchAll(/<polygon points="([^"]+)" fill="#000" stroke-miterlimit="10"\/>/g),
      (match) => match[1],
    );

    expect(arrows).toEqual([
      "11.12,20 18.12,16.5 16.37,20 18.12,23.5",
      "10,11.12 13.5,18.12 10,16.37 6.5,18.12",
      "21.12,15 28.12,11.5 26.37,15 28.12,18.5",
    ]);
  });

  test("надстрочный текст — tspan с baseline-shift super", async () => {
    expect(await svgOf("y = x ** (n + 1)")).toMatch(
      /<tspan baseline-shift="super" font-size="[\d.]+">n \+ 1<\/tspan>/,
    );
  });

  test("ошибка в коде — ошибки и нет схемы", async () => {
    const result = await build("if x > 0\n    print(x)");
    expect(result.sheets).toBeNull();
    expect(result.errors.map((e) => e.message)).toEqual(["Строка 1: не хватает «:»"]);
  });

  test("неподдерживаемая конструкция — схема и предупреждение", async () => {
    const result = await build("x = 1\nwith open(path) as file:\n    print(file)");
    expect(textContent(result.sheets?.[0]?.svg ?? "")).toMatch(/пока не\s*поддерживается/);
    expect(result.sheets?.[0]?.svg).toContain('stroke-dasharray="');
    expect(result.warnings.map((w) => w.message)).toEqual([
      "Строка 2: with пока не поддерживается",
    ]);
  });
});

describe("SVG циклов и подпрограмм", () => {
  test("for рисуется одним шестиугольником без заглушки", async () => {
    const result = await build(pythonLoopsAndFunctionsExamples.numericFor);
    expect(result.warnings).toEqual([]);
    const loop = outlineFor(result.sheets?.[0]?.svg ?? "", "i от 0 до 5");
    const polygons = [...loop.matchAll(/<polygon\b[^>]*\bpoints="([^"]+)"/g)];
    expect(polygons).toHaveLength(1);
    expect(polygons[0]?.[1]?.trim().split(/\s+/)).toHaveLength(6);
  });

  test("предопределённый процесс содержит две внутренние вертикали", async () => {
    const outline = outlineFor(await svgOf("y = inc(x)"), "y = inc(x)");
    const paths = [...outline.matchAll(/<path\b[^>]*\bd="([^"]+)"/g)].map((match) => match[1]);
    const sides = paths.flatMap((path) => [
      ...(path ?? "").matchAll(/M\s*([\d.]+)[\s,]+[\d.]+\s*(?:V\s*[\d.]+|L\s*\1[\s,]+[\d.]+)/g),
    ]);
    expect(new Set(sides.map((side) => side[1])).size).toBe(2);
  });

  test("две подпрограммы имеют отдельные терминаторы и уникальные блоки в одном SVG", async () => {
    const svg = await svgOf(pythonLoopsAndFunctionsExamples.subprograms);
    const labels = [...svg.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map((match) => match[1]);
    expect(labels.filter((label) => label === "Начало")).toHaveLength(3);
    expect(labels.filter((label) => label === "Конец")).toHaveLength(3);
    expect(labels).toContain("inc(x)");
    expect(labels).toContain("walk(x)");
    expect(labels).toContain("y = inc(x)");
    expect(labels).toContain("walk(x - 1)");
    const ids = [...svg.matchAll(/data-block-id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids).toHaveLength(new Set(ids).size);
  });
});

describe("SVG безопасен", () => {
  test("тег script в коде виден как текст", async () => {
    const svg = await svgOf('print("<script>alert(1)</script>")');
    expect(textContent(svg)).toContain("«&lt;script&gt;alert(1)&lt;/script&gt;»");
    expect(svg).not.toMatch(/<script/i);
  });

  test("попытка выйти из атрибута: нет on* и лишних элементов", async () => {
    const svg = await svgOf(
      's = "\\"><svg onload=alert(1)>"\nprint(s, "\\"><svg onload=alert(1)>")',
    );
    // Текст экранирован: `onload=` в тексте блока остаётся текстом, атрибутов on* нет.
    const attributes = [...svg.matchAll(/\s([\w:-]+)="/g)].map((m) => m[1] ?? "");
    expect(attributes.filter((name) => /^on/i.test(name))).toEqual([]);
    expect(svg.match(/<svg/g)).toHaveLength(1);
  });

  test.each([
    'print("<img src=x onerror=alert(1)>")',
    "x = '<foreignObject><a href=\"javascript:alert(1)\">x</a></foreignObject>'",
    'print("]]><![CDATA[<script>")',
  ])("только разрешённые элементы, без ссылок: %s", async (code) => {
    const svg = await svgOf(code);
    const tags = new Set([...svg.matchAll(/<\/?([A-Za-z][\w:-]*)/g)].map((m) => m[1]));
    for (const tag of tags) expect(allowedElements.has(tag ?? "")).toBe(true);
    // Текст экранирован, поэтому `<` и `"` в разметке — только настоящие теги и атрибуты.
    const attributes = new Set([...svg.matchAll(/\s([\w:-]+)="/g)].map((m) => m[1]));
    for (const name of attributes) expect(name).not.toMatch(/^on|href|^style$/i);
    expect(svg).not.toMatch(/url\(|<!|<\?/i);
  });

  test("символ U+202E в строке — видимая метка", async () => {
    const svg = await svgOf('print("ab\u202Ecd")');
    expect(svg).toContain("ab⟨U+202E⟩cd");
    expect(svg).not.toContain("\u202E");
  });
});

describe("параметр comments", () => {
  const withComments = [
    "# сумма чисел",
    "s = 0  # начальное значение",
    "for i in range(3):  # три раза",
    "    s = s + i",
    "if s > 0:  # проверка",
    "    print(s)  # вывод",
  ].join("\n");
  const plain = [
    "",
    "s = 0",
    "for i in range(3):",
    "    s = s + i",
    "if s > 0:",
    "    print(s)",
  ].join("\n");

  test("без параметра SVG совпадает с SVG кода без комментариев байт в байт", async () => {
    const root = await parsePython(withComments);
    expect(flowchart(root).sheets?.[0]?.svg).toBe(await svgOf(plain));
    expect(flowchart(root, { comments: false }).sheets?.[0]?.svg).toBe(await svgOf(plain));
  });

  test("с параметром в SVG есть комментарии", async () => {
    const svg =
      flowchart(await parsePython(withComments), { comments: true }).sheets?.[0]?.svg ?? "";
    expect(textContent(svg)).toContain("начальное значение");
    expect(svg.match(/data-comment-for=/g)?.length).toBe(4);
  });
});

describe("параметр splitSheets", () => {
  const long = [
    `print("${"широкая строка ".repeat(5)}")`,
    ...Array.from({ length: 58 }, (_, i) => `x${i} = ${i}`),
  ].join("\n");

  test("без параметра — один лист, SVG прежний байт в байт, размер в мм чертежа", async () => {
    const root = await parsePython(long);
    const result = flowchart(root);
    expect(result.sheets).toHaveLength(1);
    const structure = convertPython(root);
    if (!structure.ok) throw new Error("ошибка разбора");
    const drawing = layout(structure.program);
    expect(result.sheets?.[0]?.svg).toBe(renderSvg(drawing));
    expect(flowchart(root, { splitSheets: false })).toEqual(result);
    expect(result.sheets?.[0]?.height).toBeCloseTo(drawing.height, 2);
  });

  test("с параметром — листы в размере отчёта, viewBox 1:1", async () => {
    const result = flowchart(await parsePython(long), { splitSheets: true });
    expect(result.sheets?.length).toBe(2);
    for (const sheet of result.sheets ?? []) {
      expect(sheet.width).toBeLessThanOrEqual(165);
      expect(sheet.height).toBeLessThanOrEqual(257);
      expect(sheet.svg).toContain(`width="${sheet.width}mm"`);
      const viewBox = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(sheet.svg);
      expect(Number(viewBox?.[1])).toBeGreaterThan(sheet.width);
    }
  });

  test("повторная генерация с разбиением даёт те же листы", async () => {
    const root = await parsePython(long);
    expect(flowchart(root, { splitSheets: true })).toEqual(flowchart(root, { splitSheets: true }));
  });
});
