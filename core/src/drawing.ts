// Чертёж: фигуры и линии с координатами в мм. Его рисует render-svg и проверяет gost-check.
import { textWidth } from "./layout/fonts/font-metrics.ts";
import type { SymbolKind, SymbolRules } from "./layout/symbol-geometry.ts";
import type { TextLine, TextStyle } from "./layout/symbols.ts";
import type { SourceRange } from "./source-range.ts";

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Shape {
  readonly id: string;
  readonly kind: SymbolKind;
  /** Вертикальная ось, по которой согласованы ширины прямоугольников, данных и терминаторов. */
  readonly axisId?: number;
  /** Левый верхний угол описанного прямоугольника, мм. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly lines: readonly TextLine[];
  /** Пунктирный контур — неподдерживаемая конструкция. */
  readonly dashed: boolean;
  /** Терминатор «Начало» или «Конец». */
  readonly role?: "start" | "end";
  /** Строка кода, с 1. */
  readonly sourceLine?: number;
  readonly sourceRange?: SourceRange;
  /** Связанные строки шага: по возрастанию, без повторов и без строк диапазона. */
  readonly relatedLines?: readonly number[];
}

export type ExitLabel = "да" | "нет";

export interface FlowLine {
  /** Линия между шагами верхнего уровня программы или подпрограммы. */
  readonly betweenSteps?: boolean;
  readonly points: readonly Point[];
  /** Номера точек (с 1), где стоит остриё стрелки: конец отрезка `points[i - 1]` → `points[i]`. */
  readonly arrows: readonly number[];
  /** Фигура, из которой линия выходит. */
  readonly from?: string;
  /** Фигура, в которую линия входит; нет — линия входит в другую линию. */
  readonly to?: string;
  /** Выход ромба. */
  readonly exit?: ExitLabel;
}

/** Комментарий ГОСТ: скобка «[» с текстом и пунктир к фигуре. */
export interface Comment {
  /** Фигура, к которой ведёт пунктир. */
  readonly target: string;
  /** Левый верхний угол; по левому краю стоит скобка, мм. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly lines: readonly TextLine[];
  /** Пунктир: от контура фигуры к середине скобки, без стрелок. */
  readonly leader: readonly Point[];
}

/** Подпись выхода ромба; `x`, `y` — левый край и базовая линия текста. */
export interface Label {
  readonly x: number;
  readonly y: number;
  readonly text: string;
}

/**
 * Соединитель ГОСТ: окружность с меткой там, где линия разорвана разрезом листа.
 * `out` — линия по направлению потока входит в соединитель, `in` — выходит из него.
 */
export interface Connector {
  /** Центр окружности, мм. */
  readonly x: number;
  readonly y: number;
  readonly diameter: number;
  readonly label: string;
  readonly role: "out" | "in";
}

export interface Drawing {
  readonly width: number;
  readonly height: number;
  readonly shapes: readonly Shape[];
  readonly lines: readonly FlowLine[];
  readonly labels: readonly Label[];
  readonly comments: readonly Comment[];
  /** Соединители разрезов; без разбиения на листы список пуст. */
  readonly connectors: readonly Connector[];
  readonly style: TextStyle;
  /** Правила размеров, по которым построен чертёж: их проверяет gost-check. */
  readonly rules: SymbolRules;
  /** Толщина линий, мм. */
  readonly strokeWidth: number;
  /** Кегль подписей «да»/«нет» относительно основного. */
  readonly labelScale: number;
}

/** Чертёж листа и коэффициент масштаба, с которым он показывается. */
export interface DrawingPage {
  readonly drawing: Drawing;
  readonly scale: number;
}

/** Прямоугольник на чертеже, мм. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Прямоугольник подписи «да»/«нет»: от верха заглавной до низа строки. */
export function labelRect(drawing: Drawing, label: Label): Rect {
  const size = drawing.style.size * drawing.labelScale;
  return {
    x: label.x,
    y: label.y - 0.75 * size,
    width: textWidth(drawing.style.font, label.text, size),
    height: size,
  };
}

const epsilon = 0.001;

/** Отрезок проходит через внутренность фигуры (касание края не считается). */
export function segmentThroughShape([p, q]: readonly [Point, Point], shape: Shape): boolean {
  const [left, right] = [shape.x + epsilon, shape.x + shape.width - epsilon];
  const [top, bottom] = [shape.y + epsilon, shape.y + shape.height - epsilon];
  const [x1, x2] = [Math.min(p.x, q.x), Math.max(p.x, q.x)];
  const [y1, y2] = [Math.min(p.y, q.y), Math.max(p.y, q.y)];
  return x2 > left && x1 < right && y2 > top && y1 < bottom;
}

/** Правило стрелок: ставить ли стрелку в конце отрезка `from` → `to`. */
export type ArrowRule = (from: Point, to: Point) => boolean;

/** По умолчанию: стрелка на каждом отрезке влево или вверх (спека «Линии и стрелки»). */
export const arrowOnLeftOrUp: ArrowRule = (from, to) => to.x < from.x || to.y < from.y;

export const arrowOnEverySegment: ArrowRule = (from, to) => from.x !== to.x || from.y !== to.y;

/** Где по правилу стоят стрелки линии: номера точек-концов отрезков. */
export function arrowsOf(points: readonly Point[], rule: ArrowRule): number[] {
  return points.flatMap((point, i) => {
    const previous = points[i - 1];
    return previous !== undefined && rule(previous, point) ? [i] : [];
  });
}
