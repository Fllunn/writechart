import { describe, expect, test } from "vitest";
import { renderDrawio } from "../../src/drawio/render-drawio.ts";
import { labelRect, type Drawing, type Point, type Shape } from "../../src/drawing.ts";
import { convertPython } from "../../src/languages/python.ts";
import { layout, layoutParts } from "../../src/layout/layout.ts";
import { defaultLayoutOptions } from "../../src/layout/options.ts";
import { splitSheets } from "../../src/sheets/sheets.ts";
import { parsePython } from "../test-support/parse-python.ts";

const px = (value: number, scale = 1) => (value * scale * 96) / 25.4;

function attributes(xml: string): Record<string, string> {
  return Object.fromEntries(
    [...xml.matchAll(/([A-Za-z]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]),
  );
}

function pages(xml: string) {
  return [...xml.matchAll(/<diagram\s([^>]+)>([\s\S]*?)<\/diagram>/g)].map(([, attrs, body]) => {
    const { id, name } = attributes(attrs ?? "");
    return {
      id,
      name,
      body: body ?? "",
      model: attributes(body?.match(/<mxGraphModel\s([^>]+)/)?.[1] ?? ""),
    };
  });
}

type Cell = Partial<
  Record<"id" | "parent" | "vertex" | "value" | "style" | "source" | "target", string>
> & {
  content: string;
  geometry: Record<string, string>;
};

function cells(body: string): Cell[] {
  return [...body.matchAll(/<mxCell\s([^>]+?)(?:\s*\/>|>([\s\S]*?)<\/mxCell>)/g)].map(
    ([, attrs, content]) => ({
      ...attributes(attrs ?? ""),
      content: content ?? "",
      geometry: attributes(content?.match(/<mxGeometry\s([^>]+)/)?.[1] ?? ""),
    }),
  );
}

function pointGeometry(xml: string, role?: string) {
  const points = [...xml.matchAll(/<mxPoint\s([^>]+)/g)].map(([, attrs]) =>
    attributes(attrs ?? ""),
  );
  return points.filter((point) => point.as === role);
}

function expectPoint(attrs: Record<string, string> | undefined, { x, y }: Point, scale = 1): void {
  expect(Number(attrs?.x)).toBeCloseTo(px(x, scale), 4);
  expect(Number(attrs?.y)).toBeCloseTo(px(y, scale), 4);
}

async function program(code: string) {
  const parsed = convertPython(await parsePython(code), { comments: true });
  if (!parsed.ok) throw new Error(parsed.errors.map(({ message }) => message).join("\n"));
  return parsed.program;
}

function present<T>(object: T | undefined): T {
  if (object === undefined) throw new Error("нет объекта для проверки");
  return object;
}

const base: Drawing = {
  width: 120,
  height: 100,
  shapes: [],
  lines: [],
  labels: [],
  comments: [],
  connectors: [],
  ...defaultLayoutOptions,
};

const shape = (kind: Shape["kind"], index = 0, label = kind): Shape => ({
  id: `shape ${index}`,
  kind,
  x: 8 + index * 3,
  y: 6 + index * 7,
  width: 36,
  height: 12,
  lines: [[{ kind: "text", text: label }]],
  dashed: false,
});

describe("renderDrawio", () => {
  test("создаёт несжатый документ с отдельными слоями и масштабом каждого листа", () => {
    const first = { ...base, shapes: [shape("terminator")] };
    const second = { ...base, width: 150, height: 80, shapes: [shape("process")] };
    const input = [
      { drawing: first, scale: 1 },
      { drawing: second, scale: 0.8 },
    ];

    const xml = renderDrawio(input);
    expect(xml).toContain("<mxfile");
    expect(renderDrawio(input)).toBe(xml);
    const document = pages(xml);
    expect(document.map((page) => page.name)).toEqual(["Лист 1", "Лист 2"]);
    expect(new Set(document.map((page) => page.id)).size).toBe(2);
    const [page1, page2] = document;
    expect(Number(page1?.model.pageWidth)).toBeCloseTo(px(120), 4);
    expect(Number(page1?.model.pageHeight)).toBeCloseTo(px(100), 4);
    expect(Number(page2?.model.pageWidth)).toBeCloseTo(px(150, 0.8), 4);
    expect(Number(page2?.model.pageHeight)).toBeCloseTo(px(80, 0.8), 4);
    const secondCells = cells(page2?.body ?? "");
    expect(secondCells.slice(0, 2).map(({ id, parent }) => [id, parent])).toEqual([
      ["0", undefined],
      ["1", "0"],
    ]);
    expect(secondCells.find((cell) => cell.vertex === "1")?.value).toBe("process");
  });

  test("сохраняет геометрию, кегль и встроенные стили всех шести символов", () => {
    const kinds = [
      "process",
      "data",
      "decision",
      "terminator",
      "preparation",
      "predefined",
    ] as const;
    const shapes = kinds.map((kind, index) => ({ ...shape(kind, index), dashed: index === 0 }));
    const page = pages(renderDrawio([{ drawing: { ...base, shapes }, scale: 0.73 }]))[0];
    const vertices = cells(page?.body ?? "").filter((cell) => cell.vertex === "1");

    expect(vertices.map((vertex) => vertex.value)).toEqual(kinds);
    expect(vertices.map((vertex) => vertex.style?.match(/shape=([^;]+)/)?.[1])).toEqual([
      "rectangle",
      "parallelogram",
      "rhombus",
      "rectangle",
      "hexagon",
      "process",
    ]);
    for (const [index, vertex] of vertices.entries()) {
      const original = shapes[index];
      expect(original).toBeDefined();
      expect(vertex.parent).toBe("1");
      for (const key of ["x", "y", "width", "height"] as const) {
        expect(Number(vertex.geometry[key])).toBeCloseTo(px(original?.[key] ?? 0, 0.73), 4);
      }
      expect(Number(vertex.style?.match(/fontSize=([^;]+)/)?.[1])).toBeCloseTo(px(3.5, 0.73), 4);
      expect(Number(vertex.style?.match(/strokeWidth=([^;]+)/)?.[1])).toBeCloseTo(
        px(base.strokeWidth * 2, 0.73),
        4,
      );
    }
    expect(vertices[0]?.style).toContain("dashed=1;");
    expect(vertices[1]?.style).toContain("size=0.23;");
    expect(vertices[3]?.style).toContain("arcSize=50;");
    expect(vertices[4]?.style).toContain("fixedSize=1;");
    expect(vertices[5]?.style).toContain("fixedSize=1;");
  });

  test("сохраняет привязки и поворот ветки, положение подписей и пунктир комментария", async () => {
    const drawing = layout(
      await program(
        [
          "x = int(input())",
          "if x % 2: # нечётное число",
          "    print(x)",
          "else:",
          "    print(0)",
        ].join("\n"),
      ),
    );
    const document = present(pages(renderDrawio([{ drawing, scale: 1 }]))[0]);
    const objects = cells(document.body);
    const decision = present(objects.find((cell) => cell.value === "x mod 2"));
    const otherwise = present(objects.find((cell) => cell.value === "Вывод: 0"));
    const side = present(
      objects.find((cell) => cell.source === decision.id && cell.target === otherwise.id),
    );
    const route = present(drawing.lines.find((line) => line.from && line.exit === "нет"));

    expect(side.style).toContain("exitX=1;exitY=0.5;exitPerimeter=0;");
    expect(side.style).toContain("entryX=0.5;entryY=0;entryPerimeter=0;");
    expect(side.style).toContain("noEdgeStyle=1;");
    expect(pointGeometry(side.content)).toHaveLength(1);
    expectPoint(pointGeometry(side.content)[0], present(route.points[1]));
    for (const label of drawing.labels) {
      const object = present(objects.find((cell) => cell.value === label.text));
      expect(object.vertex).toBe("1");
      expectPoint(object.geometry, labelRect(drawing, label));
    }

    const comment = present(objects.find((cell) => cell.value === "нечётное число"));
    const original = present(drawing.comments[0]);
    expectPoint(comment.geometry, original);
    expect(objects.find((cell) => cell.parent === comment.id)?.style).toContain(
      "shape=partialRectangle;",
    );
    const leader = present(
      objects.find((cell) => cell.source === decision.id && cell.target === comment.id),
    );
    expect(leader.style).toContain("startArrow=none;endArrow=none;");
    expect(leader.style).toContain("dashPattern=3 3;");
    expect(leader.style).toContain("entryX=0;entryY=0.5;entryPerimeter=0;");
  });

  test("возврат while разделён у стрелок и соединён с линией над ромбом", async () => {
    const drawing = layout(await program("x = 10\nwhile x > 0:\n    x -= 1\nprint(x)"));
    const document = present(pages(renderDrawio([{ drawing, scale: 1 }]))[0]);
    const objects = cells(document.body);
    const block = present(objects.find((cell) => cell.value === "x = x - 1"));
    const returnLine = present(drawing.lines.find((line) => line.arrows.length === 2));
    const first = present(objects.find((cell) => cell.source === block.id));
    const firstCorner = present(objects.find((cell) => cell.id === first.target));
    const second = present(objects.find((cell) => cell.source === firstCorner.id));
    const secondCorner = present(objects.find((cell) => cell.id === second.target));
    const final = present(objects.find((cell) => cell.source === secondCorner.id));
    const join = present(objects.find((cell) => cell.id === final.target));
    const decision = present(objects.find((cell) => cell.value === "x &amp;gt; 0"));

    expect(first.style).toContain("endArrow=classic;");
    expect(second.style).toContain("endArrow=classic;");
    expect(final.style).toContain("endArrow=none;");
    expectPoint(pointGeometry(first.content)[0], present(returnLine.points[1]));
    expectPoint(firstCorner.geometry, present(returnLine.points[2]));
    expectPoint(secondCorner.geometry, present(returnLine.points[3]));
    expectPoint(join.geometry, present(returnLine.points[4]));
    expect(objects.find((cell) => cell.source === join.id)?.target).toBe(decision.id);
  });

  test("стык в середине отрезка связывает линии, свободный конец сохраняет точку", () => {
    const lines: Drawing["lines"] = [
      {
        points: [
          { x: 10, y: 10 },
          { x: 10, y: 30 },
        ],
        arrows: [],
      },
      {
        points: [
          { x: 30, y: 20 },
          { x: 10, y: 20 },
        ],
        arrows: [1],
      },
    ];
    const page = present(pages(renderDrawio([{ drawing: { ...base, lines }, scale: 1 }]))[0]);
    const objects = cells(page.body);
    const junction = present(objects.find((cell) => cell.vertex === "1"));
    expectPoint(junction.geometry, { x: 10, y: 20 });
    expect(objects.filter((cell) => cell.target === junction.id)).toHaveLength(2);
    const outgoing = present(objects.find((cell) => cell.source === junction.id));
    expectPoint(pointGeometry(outgoing.content, "targetPoint")[0], { x: 10, y: 30 });
  });

  test("на реальных листах круги стоят у разрезов и имеют связь и парные метки", async () => {
    const code = Array.from({ length: 135 }, (_, index) => `x${index} = ${index}`).join("\n");
    const input = splitSheets(layoutParts(await program(code))).sheets;
    const document = pages(renderDrawio(input));
    expect(document.length).toBeGreaterThan(1);
    const first = present(input[0]);
    const second = present(input[1]);
    const incoming = present(
      second.drawing.connectors.find((connector) => connector.role === "in"),
    );
    const outgoing = present(
      first.drawing.connectors.find((connector) => connector.label === incoming.label),
    );

    function expectConnector(sheet: typeof first, index: number, connector: typeof incoming) {
      const objects = cells(present(document[index]).body);
      const circle = present(
        objects.find(
          (cell) => cell.value === connector.label && cell.style?.includes("shape=ellipse;"),
        ),
      );
      expectPoint(
        circle.geometry,
        {
          x: connector.x - connector.diameter / 2,
          y: connector.y - connector.diameter / 2,
        },
        sheet.scale,
      );
      expect(Number(circle.geometry.width)).toBeCloseTo(px(connector.diameter, sheet.scale), 4);
      expect(Number(circle.geometry.height)).toBeCloseTo(px(connector.diameter, sheet.scale), 4);
      const edgeEnd = connector.role === "in" ? "source" : "target";
      const port = connector.role === "in" ? "exit" : "entry";
      const edge = present(objects.find((cell) => cell[edgeEnd] === circle.id));
      expect(edge.style).toContain(`${port}X=0.5;${port}Y=`);
    }

    expectConnector(first, 0, outgoing);
    expectConnector(second, 1, incoming);
  });

  test("создаёт только разметку переносов и надстрочного текста, экранирует пользовательские строки", () => {
    const text = `Кириллица 🙂 <img src="https://invalid.test/image">&' <script>text</script>`;
    const controls = [0, 0x202e, 0x2066, 0xd800, 0xffff].map((code) => String.fromCodePoint(code));
    const original: Shape = {
      ...shape("process"),
      id: '" user= "',
      lines: [
        [
          { kind: "text", text: "x" },
          { kind: "sup", text: "2 < 3" },
        ],
        [{ kind: "text", text: text + controls.join("") }],
      ],
    };
    const xml = renderDrawio([{ drawing: { ...base, shapes: [original] }, scale: 1 }]);
    const object = present(cells(present(pages(xml)[0]).body).find((cell) => cell.vertex === "1"));
    expect(object.style).toContain("html=1;");
    expect(object.value).toBe(
      "x&lt;sup style=&quot;font-size:70%;line-height:0&quot;&gt;2 &amp;lt; 3&lt;/sup&gt;&lt;br&gt;" +
        "Кириллица 🙂 &amp;lt;img src=&amp;quot;https://invalid.test/image&amp;quot;&amp;gt;&amp;amp;&amp;#39;" +
        " &amp;lt;script&amp;gt;text&amp;lt;/script&amp;gt;⟨U+0000⟩⟨U+202E⟩⟨U+2066⟩⟨U+D800⟩⟨U+FFFF⟩",
    );
    expect(xml).not.toMatch(/<(?:img|script|a)\b|\b(?:link|href|src)="/);
    expect(xml).not.toContain("user=");
  });
});
