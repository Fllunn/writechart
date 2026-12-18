interface Point {
  readonly x: number;
  readonly y: number;
}

// Ядро рисует соединения отрезками M x y L x y, в том числе после стрелок.
// Линии — в первой группе SVG; у линий со стрелкой ещё и свой stroke-linecap.
const flowLines = ":scope > g:first-child > path, path[stroke-linecap]";

function verticalStarts(svg: SVGSVGElement) {
  const starts = new Map<number, number[]>();
  for (const path of svg.querySelectorAll(flowLines)) {
    const commands = path.getAttribute("d") ?? "";
    for (const match of commands.matchAll(/M ([\d.-]+) ([\d.-]+) L ([\d.-]+) ([\d.-]+)/g)) {
      const [, x, y, endX, endY] = match;
      if (x !== endX || Number(endY) <= Number(y)) continue;
      const row = Math.round(Number(y) * 100);
      const columns = starts.get(row) ?? [];
      columns.push(Number(x));
      starts.set(row, columns);
    }
  }
  return starts;
}

/** Координаты в системе viewBox. Контур измеряем отдельно от надписи внутри блока. */
export function gridAnchor(svg: SVGSVGElement): Point | undefined {
  const blocks = Array.from(svg.querySelectorAll<SVGGElement>("[data-block-id] > g:first-child"))
    .filter((outline) => typeof outline.getBBox === "function")
    .map((outline) => outline.getBBox())
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const starts = verticalStarts(svg);
  let fallback: Point | undefined;
  for (const block of blocks) {
    const x = block.x + block.width / 2;
    const y = block.y + block.height;
    fallback ??= { x, y };
    // Контур и координаты линии округлены при записи SVG независимо.
    const row = Math.round(y * 100);
    for (const delta of [0, -1, 1]) {
      const column = starts.get(row + delta)?.find((value) => Math.abs(value - x) < 0.02);
      if (column !== undefined) return { x: column, y: (row + delta) / 100 };
    }
  }
  return fallback;
}
