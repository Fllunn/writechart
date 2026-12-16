import { expect, test } from "vitest";
import { renderDrawio } from "../../src/drawio/render-drawio.ts";
import { prepareFlowchart, renderFlowchart } from "../../src/flowchart.ts";
import { parsePython } from "../test-support/parse-python.ts";

test("предпросмотр и draw.io отображают оба индекса и экранируют текст", async () => {
  const expression = [
    "import math",
    "res = math.sqrt(pow(x, 2)) + math.log(y, a + b)",
    "print('<note>', math.log(x, a < b))",
  ].join("\n");
  const diagram = prepareFlowchart(await parsePython(expression));
  if (!diagram.pages) throw new Error(diagram.errors[0]?.message);
  const svg = renderFlowchart(diagram).sheets?.[0]?.svg ?? "";
  expect(svg).toMatch(/font-family="Noto Sans Math[^"]*">√<\/tspan>\(x/);
  expect(svg).toMatch(/baseline-shift="super"[^>]*>2<\/tspan>/);
  expect(svg).toMatch(/baseline-shift="sub"[^>]*>a \+ b<\/tspan>/);
  expect(svg).toContain("&lt;note&gt;");

  const drawio = renderDrawio(diagram.pages);
  expect(drawio).toContain("√(x");
  expect(drawio).toMatch(/&lt;sup[^>]*?&gt;2&lt;\/sup&gt;/);
  expect(drawio).toMatch(/&lt;sub[^>]*?&gt;a \+ b&lt;\/sub&gt;/);
  expect(drawio).toContain("&amp;lt;note&amp;gt;");
  expect(drawio).toContain("a &amp;lt; b");
});
