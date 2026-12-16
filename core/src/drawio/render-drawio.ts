import {
  labelRect,
  type Comment,
  type Drawing,
  type DrawingPage,
  type Label,
  type Point,
  type Rect,
  type Shape,
} from "../drawing.ts";
import { bracketArm, commentPaddingX } from "../layout/comments.ts";
import { mathFont } from "../layout/fonts/font-metrics.ts";
import { dataSkew, predefinedInset, preparationSkew } from "../layout/symbol-geometry.ts";
import { labelUsesMathFont, type TextLine } from "../layout/symbols.ts";
import { connectedVertex, flowEdges, type Edge, type Vertex } from "./flow-edges.ts";
import { richLabel } from "./labels.ts";
import { rounded, xml } from "./xml.ts";

type Pixels = (mm: number) => number;

function shapeOutline({ kind, height, width }: Shape, px: Pixels): string {
  switch (kind) {
    case "process":
      return "shape=rectangle;rounded=0;";
    case "terminator":
      return "shape=rectangle;rounded=1;arcSize=50;roundedPerimeter=1;";
    case "data":
      return `shape=parallelogram;perimeter=parallelogramPerimeter;size=${rounded(dataSkew(width) / width)};fixedSize=0;rounded=0;`;
    case "decision":
      return "shape=rhombus;perimeter=rhombusPerimeter;rounded=0;";
    case "preparation":
      return `shape=hexagon;perimeter=hexagonPerimeter2;size=${px(preparationSkew(height))};fixedSize=1;rounded=0;`;
    case "predefined":
      return `shape=process;size=${px(predefinedInset(height))};fixedSize=1;rounded=0;`;
  }
}

function rectGeometry({ x, y, width, height }: Rect, px: Pixels): string {
  return xml("mxGeometry", {
    x: px(x),
    y: px(y),
    width: px(width),
    height: px(height),
    as: "geometry",
  });
}

function vertexCell(
  { id, rect }: Vertex,
  style: string,
  value: string,
  px: Pixels,
  parent: string | number = 1,
): string {
  return xml("mxCell", { id, value, style, vertex: 1, parent }, [rectGeometry(rect, px)]);
}

function textStyle(size: number, color = "#222222", lines: readonly TextLine[] = []): string {
  const fallback = labelUsesMathFont(lines) ? `${mathFont},` : "";
  return `fontFamily=Tinos,${fallback}Times New Roman,serif;fontColor=${color};fontSize=${size};verticalAlign=middle;spacing=0;whiteSpace=nowrap;`;
}

function shapePaint(drawing: Drawing, px: Pixels): string {
  return `strokeColor=#000000;fillColor=#ffffff;strokeWidth=${px(2 * drawing.strokeWidth)};`;
}

function shapeCell(drawing: Drawing, shape: Shape, vertex: Vertex, px: Pixels): string {
  return vertexCell(
    vertex,
    [
      shapeOutline(shape, px),
      shapePaint(drawing, px),
      textStyle(px(drawing.style.size), undefined, shape.lines),
      "align=center;html=1;",
      shape.dashed ? dash(2, 1, 2 * drawing.strokeWidth) : "",
    ].join(""),
    richLabel(shape.lines, drawing.style),
    px,
  );
}

function dash(dashLength: number, gap: number, stroke: number): string {
  return `dashed=1;dashPattern=${rounded(dashLength / stroke)} ${rounded(gap / stroke)};`;
}

function labelCell(drawing: Drawing, label: Label, index: number, px: Pixels): string {
  return vertexCell(
    { id: `label-${index + 1}`, rect: labelRect(drawing, label) },
    `text;fillColor=none;strokeColor=none;${textStyle(px(drawing.style.size * drawing.labelScale), "#000000")}align=left;html=0;`,
    label.text,
    px,
  );
}

function commentCells(
  drawing: Drawing,
  comment: Comment,
  index: number,
  shape: Vertex | undefined,
  px: Pixels,
): string[] {
  const id = `comment-${index + 1}`;
  const text = vertexCell(
    { id, rect: comment },
    `shape=rectangle;fillColor=none;strokeColor=none;${textStyle(px(drawing.style.size), undefined, comment.lines)}align=left;html=1;spacingLeft=${px(commentPaddingX(drawing.rules))};`,
    richLabel(comment.lines, drawing.style),
    px,
  );
  const bracket = vertexCell(
    {
      id: `${id}-bracket`,
      rect: { x: 0, y: 0, width: bracketArm(drawing.style.size), height: comment.height },
    },
    `shape=partialRectangle;top=1;right=0;bottom=1;left=1;fillColor=none;strokeColor=#000000;strokeWidth=${px(drawing.strokeWidth)};`,
    "",
    px,
    id,
  );
  const from = comment.leader[0];
  const to = comment.leader.at(-1);
  if (!from || !to) return [text, bracket];
  const unit = drawing.style.size / 4;
  const leader = edgeCell(
    {
      from: { point: from, vertex: shape },
      to: { point: to, vertex: { id, rect: comment } },
      via: comment.leader.slice(1, -1),
      arrow: false,
    },
    `${id}-leader`,
    px(drawing.strokeWidth),
    px,
    dash(unit, unit, drawing.strokeWidth),
  );
  return [text, bracket, leader];
}

function port(point: Point, { rect }: Vertex, prefix: "entry" | "exit"): string {
  const x = rect.width === 0 ? 0.5 : rounded((point.x - rect.x) / rect.width);
  const y = rect.height === 0 ? 0.5 : rounded((point.y - rect.y) / rect.height);
  return `${prefix}X=${x};${prefix}Y=${y};${prefix}Perimeter=0;`;
}

function edgeCell(edge: Edge, id: string, stroke: number, px: Pixels, extraStyle = ""): string {
  const source = connectedVertex(edge.from);
  const target = connectedVertex(edge.to);
  const point = ({ x, y }: Point, as?: "sourcePoint" | "targetPoint") =>
    xml("mxPoint", { x: px(x), y: px(y), ...(as ? { as } : {}) });
  const geometry = xml("mxGeometry", { relative: 1, as: "geometry" }, [
    ...(source ? [] : [point(edge.from.point, "sourcePoint")]),
    ...(target ? [] : [point(edge.to.point, "targetPoint")]),
    ...(edge.via.length
      ? [
          xml(
            "Array",
            { as: "points" },
            edge.via.map((item) => point(item)),
          ),
        ]
      : []),
  ]);
  const style = [
    `noEdgeStyle=1;rounded=0;strokeColor=#000000;strokeWidth=${stroke};`,
    `startArrow=none;endArrow=${edge.arrow ? "classic" : "none"};`,
    edge.arrow ? `endFill=1;endSize=${rounded(6 * stroke)};` : "",
    source ? port(edge.from.point, source, "exit") : "",
    target ? port(edge.to.point, target, "entry") : "",
    extraStyle,
  ].join("");
  return xml(
    "mxCell",
    {
      id,
      edge: 1,
      parent: 1,
      style,
      ...(source ? { source: source.id } : {}),
      ...(target ? { target: target.id } : {}),
    },
    [geometry],
  );
}

function renderPage({ drawing, scale }: DrawingPage, index: number): string {
  const px: Pixels = (mm) => rounded((mm * scale * 96) / 25.4);
  const shapes = new Map(
    drawing.shapes.map((shape, i) => [shape.id, { id: `shape-${i + 1}`, rect: shape }]),
  );
  const connectors = drawing.connectors.map(({ x, y, diameter }, i) => ({
    id: `connector-${i + 1}`,
    rect: { x: x - diameter / 2, y: y - diameter / 2, width: diameter, height: diameter },
  }));
  const { edges, junctions } = flowEdges(drawing, shapes, connectors);
  const root = xml("root", {}, [
    xml("mxCell", { id: 0 }),
    xml("mxCell", { id: 1, parent: 0 }),
    ...drawing.shapes.map((shape, i) =>
      shapeCell(drawing, shape, { id: `shape-${i + 1}`, rect: shape }, px),
    ),
    ...connectors.map((vertex, i) =>
      vertexCell(
        vertex,
        `shape=ellipse;perimeter=ellipsePerimeter;aspect=fixed;${shapePaint(drawing, px)}${textStyle(px(drawing.style.size))}align=center;html=0;`,
        drawing.connectors[i]?.label ?? "",
        px,
      ),
    ),
    ...junctions.map((vertex) =>
      vertexCell(
        vertex,
        "shape=rectangle;fillColor=none;strokeColor=none;perimeter=none;resizable=0;rotatable=0;",
        "",
        px,
      ),
    ),
    ...edges.map((edge, i) => edgeCell(edge, `edge-${i + 1}`, px(drawing.strokeWidth), px)),
    ...drawing.comments.flatMap((comment, i) =>
      commentCells(drawing, comment, i, shapes.get(comment.target), px),
    ),
    ...drawing.labels.map((label, i) => labelCell(drawing, label, i, px)),
  ]);
  const model = xml(
    "mxGraphModel",
    {
      grid: 0,
      page: 1,
      pageScale: 1,
      pageWidth: px(drawing.width),
      pageHeight: px(drawing.height),
      background: "#ffffff",
    },
    [root],
  );
  return xml("diagram", { id: `page-${index + 1}`, name: `Лист ${index + 1}` }, [model]);
}

/** Несжатый документ draw.io с одной редактируемой страницей на лист чертежа. */
export function renderDrawio(pages: readonly DrawingPage[]): string {
  return xml("mxfile", { compressed: "false" }, pages.map(renderPage));
}
