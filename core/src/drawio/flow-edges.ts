import type { Connector, Drawing, FlowLine, Point, Rect } from "../drawing.ts";
import { rounded } from "./xml.ts";

export interface Vertex {
  readonly id: string;
  readonly rect: Rect;
}

interface Junction extends Vertex {
  edges: number;
}

interface Endpoint {
  readonly point: Point;
  readonly vertex?: Vertex;
  readonly junction?: Junction;
}

export interface Edge {
  readonly from: Endpoint;
  readonly to: Endpoint;
  readonly via: readonly Point[];
  readonly arrow: boolean;
}

const pointKey = ({ x, y }: Point) => `${rounded(x)},${rounded(y)}`;
const connectorKey = (role: Connector["role"], point: Point) => `${role}:${pointKey(point)}`;

type PositionedLine = {
  readonly line: FlowLine;
  readonly from?: Vertex;
  readonly to?: Vertex;
};

function findTerminals(
  drawing: Drawing,
  shapes: ReadonlyMap<string, Vertex>,
  connectors: readonly Vertex[],
): PositionedLine[] {
  const byEnd = new Map<string, Vertex>();
  for (const [index, connector] of drawing.connectors.entries()) {
    const vertex = connectors[index];
    if (!vertex) continue;
    const { x, y, diameter, role } = connector;
    // У разрезов линии вертикальны, но направление потока через них может быть любым.
    byEnd.set(connectorKey(role, { x, y: y - diameter / 2 }), vertex);
    byEnd.set(connectorKey(role, { x, y: y + diameter / 2 }), vertex);
  }
  return drawing.lines.map((line) => {
    const first = line.points[0];
    const last = line.points.at(-1);
    return {
      line,
      from: (line.from && shapes.get(line.from)) || (first && byEnd.get(connectorKey("in", first))),
      to: (line.to && shapes.get(line.to)) || (last && byEnd.get(connectorKey("out", last))),
    };
  });
}

/** Углы со стрелкой и стыки разделяют линии; свободный конец остаётся точкой геометрии ребра. */
class Junctions {
  readonly all: Junction[] = [];
  readonly #byPoint = new Map<string, Junction>();
  readonly #byX = new Map<number, Junction[]>();
  readonly #byY = new Map<number, Junction[]>();

  at(point: Point): Junction | undefined {
    return this.#byPoint.get(pointKey(point));
  }

  create(point: Point): Junction {
    const junction = {
      id: `junction-${this.all.length + 1}`,
      rect: { ...point, width: 0, height: 0 },
      edges: 0,
    };
    this.all.push(junction);
    return junction;
  }

  addEndpoint(point: Point | undefined): void {
    if (!point || this.at(point)) return;
    const junction = this.create(point);
    this.#byPoint.set(pointKey(point), junction);
    this.#addToAxis(this.#byX, point.x, junction);
    this.#addToAxis(this.#byY, point.y, junction);
  }

  #addToAxis(axis: Map<number, Junction[]>, coordinate: number, junction: Junction): void {
    const key = rounded(coordinate);
    const existing = axis.get(key);
    if (existing) existing.push(junction);
    else axis.set(key, [junction]);
  }

  within(start: Point, end: Point): Junction[] {
    const dx = rounded(end.x - start.x);
    const dy = rounded(end.y - start.y);
    if (!dx && !dy) return [];
    if (!dx) return onAxis(this.#byX.get(rounded(start.x)) ?? [], start.y, end.y, "y");
    if (!dy) return onAxis(this.#byY.get(rounded(start.y)) ?? [], start.x, end.x, "x");
    // Чертежи ядра ортогональны; диагонали тоже допустимы в переданном извне чертеже.
    return onAxis(
      [...this.#byPoint.values()].filter(
        ({ rect }) => rounded(dx * (rect.y - start.y) - dy * (rect.x - start.x)) === 0,
      ),
      start.x,
      end.x,
      "x",
    );
  }
}

function onAxis(
  candidates: readonly Junction[],
  start: number,
  end: number,
  axis: "x" | "y",
): Junction[] {
  const low = rounded(Math.min(start, end));
  const high = rounded(Math.max(start, end));
  const direction = Math.sign(end - start);
  return candidates
    .filter(({ rect }) => rounded(rect[axis]) > low && rounded(rect[axis]) < high)
    .sort((a, b) => direction * (a.rect[axis] - b.rect[axis]));
}

export function connectedVertex({ vertex, junction }: Endpoint): Vertex | undefined {
  return junction && junction.edges >= 2 ? junction : vertex;
}

function endpoint(point: Point, vertex: Vertex | undefined, junctions: Junctions): Endpoint {
  return vertex ? { point, vertex } : { point, junction: junctions.at(point) };
}

function connect(from: Endpoint, to: Endpoint, via: readonly Point[], arrow: boolean): Edge {
  if (from.junction) from.junction.edges++;
  if (to.junction) to.junction.edges++;
  return { from, to, via, arrow };
}

function routeLine(
  { line, from: source, to: target }: PositionedLine,
  junctions: Junctions,
): Edge[] {
  const [first, ...rest] = line.points;
  if (!first) return [];

  const edges: Edge[] = [];
  const arrows = new Set(line.arrows);
  let from = endpoint(first, source, junctions);
  let via: Point[] = [];
  let previous = first;
  for (const [index, point] of rest.entries()) {
    for (const junction of junctions.within(previous, point)) {
      const to = { point: junction.rect, junction };
      edges.push(connect(from, to, via, false));
      from = to;
      via = [];
    }

    const arrow = arrows.has(index + 1);
    const last = index === rest.length - 1;
    const to = endpoint(point, last ? target : undefined, junctions);
    if (last || arrow || to.junction) {
      const end = last || to.junction ? to : { point, junction: junctions.create(point) };
      edges.push(connect(from, end, via, arrow));
      from = end;
      via = [];
    } else {
      via.push(point);
    }
    previous = point;
  }
  return edges;
}

export function flowEdges(
  drawing: Drawing,
  shapes: ReadonlyMap<string, Vertex>,
  connectors: readonly Vertex[],
): { edges: readonly Edge[]; junctions: readonly Vertex[] } {
  const lines = findTerminals(drawing, shapes, connectors);
  const junctions = new Junctions();
  for (const { line, from, to } of lines) {
    if (!from) junctions.addEndpoint(line.points[0]);
    if (!to) junctions.addEndpoint(line.points.at(-1));
  }
  const edges = lines.flatMap((line) => routeLine(line, junctions));
  return { edges, junctions: junctions.all.filter(({ edges }) => edges >= 2) };
}
