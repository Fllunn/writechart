import { describe, expect, test } from "vitest";
import { flowchart } from "../../src/flowchart.ts";
import { parsePython } from "../test-support/parse-python.ts";

async function svgOf(code: string): Promise<string> {
  const result = flowchart(await parsePython(code), { comments: true });
  if (result.sheets === null) throw new Error(result.errors.map((e) => e.message).join("\n"));
  return result.sheets[0]?.svg ?? "";
}

const commentGroups = (svg: string) => [
  ...svg.matchAll(/<g data-comment-for="([^"]+)">(.*?<\/g>)(<g [^>]+>.*?<\/g>)<\/g>/g),
];
const textContent = (svg: string) =>
  Array.from(svg.matchAll(/>([^<>]+)</g), ([, text]) => text).join("");
const allowedElements = new Set(["svg", "g", "rect", "path", "polygon", "text", "tspan"]);

describe("SVG комментария", () => {
  test("скобка и пунктир — два path без стрелок, текст по левому краю", async () => {
    const svg = await svgOf("x = 1  # начальное значение");
    const [group] = commentGroups(svg);
    expect(group?.[1]).toMatch(/^b\d+$/);
    const outline = group?.[2] ?? "";
    expect(outline).toMatch(/^<g fill="none" stroke-width="0\.29"/);
    const paths = [...outline.matchAll(/<path ([^>]*?)\/>/g)].map((m) => m[1] ?? "");
    expect(paths).toHaveLength(2);
    // Скобка «[»: ус вправо, вниз, ус вправо.
    expect(paths[0]).toMatch(/^d="M [\d.]+ [\d.]+ H [\d.]+ V [\d.]+ H [\d.]+"$/);
    // Пунктир `3 3` в пикселях draw.io: 3 × 3,5 / 12 мм.
    expect(paths[1]).toMatch(/stroke-dasharray="0\.88 0\.88"/);
    expect(outline).not.toContain("polygon");
    const text = group?.[3] ?? "";
    expect(text).toContain(">начальное значение</text>");
    expect(text).toMatch(/^<g [^>]*text-anchor="start"/);
    expect(text).not.toContain('text-anchor="middle"');
  });

  test("подпись комментария идёт после фигур: фигура не закрывает текст", async () => {
    const svg = await svgOf("x = 1  # один");
    expect(svg.indexOf("data-comment-for")).toBeGreaterThan(svg.lastIndexOf("data-block-id"));
  });
});

describe("SVG комментария безопасен", () => {
  test("тег script в комментарии виден как текст", async () => {
    const svg = await svgOf("x = 1  # <script>alert(1)</script>");
    expect(textContent(svg)).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(svg).not.toMatch(/<script/i);
  });

  test("попытка выйти из атрибута: нет on* и лишних элементов", async () => {
    const svg = await svgOf('x = 1  # "><svg onload=alert(1)><foreignObject>');
    const attributes = [...svg.matchAll(/\s([\w:-]+)="/g)].map((m) => m[1] ?? "");
    expect(attributes.filter((name) => /^on|href|^style$/i.test(name))).toEqual([]);
    expect(svg.match(/<svg/g)).toHaveLength(1);
    const tags = new Set([...svg.matchAll(/<\/?([A-Za-z][\w:-]*)/g)].map((m) => m[1]));
    for (const tag of tags) expect(allowedElements.has(tag ?? "")).toBe(true);
  });

  test("символ U+202E в комментарии — видимая метка", async () => {
    const svg = await svgOf("x = 1  # ab‮cd");
    expect(svg).toContain("ab⟨U+202E⟩cd");
    expect(svg).not.toContain("‮");
  });
});
