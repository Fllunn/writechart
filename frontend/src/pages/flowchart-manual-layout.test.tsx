import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { flowchart, type SyntaxNode } from "@writechart/core/flowchart";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { FlowchartRequest, FlowchartResponse } from "@/features/flowchart/flowchart-protocol";
import { sampleCode } from "@/features/flowchart/sample-code";
import { HomePage } from "./home-page";

const source = "a = 1\nb = 2\nc = 3";
const broken = "if a\n    a = 1";
const [a, b, c] = ["a = 1", "b = 2", "c = 3"] as const;
const shift = 18;

interface Point {
  readonly x: number;
  readonly y: number;
}

function node(
  type: string,
  text: string,
  row: number,
  children: readonly SyntaxNode[] = [],
  fields: Readonly<Record<string, SyntaxNode>> = {},
): SyntaxNode {
  return {
    type,
    text,
    children,
    namedChildren: children,
    childForFieldName: (name) => fields[name] ?? null,
    startPosition: { row, column: 0 },
    isMissing: false,
    hasError: type === "ERROR" || children.some((child) => child.hasError),
  };
}

/** У тестового воркера простой ввод, раскладку и SVG строит настоящее ядро. */
function parsingFixture(code: string): SyntaxNode {
  if (code === broken) return node("module", code, 0, [node("ERROR", code, 0)]);
  const statements = code.split("\n").flatMap((line, row) => {
    if (line.trim() === "") return [];
    const [identifier, integer] = line.split("=").map((part) => part.trim());
    if (!identifier || !integer || !/^[a-z]$/.test(identifier) || !/^\d+$/.test(integer)) {
      throw new Error(`Нет тестового дерева разбора для «${line}»`);
    }
    const left = node("identifier", identifier, row);
    const right = node("integer", integer, row);
    const assignment = node("assignment", line, row, [left, right], { left, right });
    return [node("expression_statement", line, row, [assignment])];
  });
  return node("module", code, 0, statements);
}

class FixtureWorker extends EventTarget {
  static current: FixtureWorker | undefined;
  readonly pending: FlowchartRequest[] = [];
  onmessage: ((event: MessageEvent<FlowchartResponse>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;

  constructor() {
    super();
    FixtureWorker.current = this;
  }

  postMessage(request: FlowchartRequest) {
    this.pending.push(request);
  }

  terminate() {}

  notify(data: FlowchartResponse) {
    const event = new MessageEvent("message", { data });
    act(() => {
      this.onmessage?.(event);
      this.dispatchEvent(event);
    });
  }

  takeRequest(): FlowchartRequest {
    const request = this.pending.shift();
    if (!request) throw new Error("Редактор не запросил построение схемы");
    return request;
  }

  answer(request: FlowchartRequest) {
    this.notify({ ...request, ...flowchart(parsingFixture(request.code)), type: "result" });
  }

  finishPending() {
    for (let count = 0; this.pending.length !== 0; count += 1) {
      if (count === 10) throw new Error("Редактор постоянно запрашивает построение");
      this.answer(this.takeRequest());
    }
  }
}

class SvgPoint {
  x: number;
  y: number;

  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }

  matrixTransform() {
    return { x: this.x, y: this.y };
  }
}

// В jsdom нет преобразования координат SVG и захвата указателя.
const identityMatrix = {
  a: 1,
  b: 0,
  c: 0,
  d: 1,
  e: 0,
  f: 0,
  inverse() {
    return this;
  },
};

const svgMethods = {
  getScreenCTM: () => identityMatrix,
  createSVGPoint: () => new SvgPoint(),
};

let pointerCapture = new WeakMap<Element, number>();
const pointerMethods = {
  setPointerCapture(this: Element, id: number) {
    pointerCapture.set(this, id);
  },
  hasPointerCapture(this: Element, id: number) {
    return pointerCapture.get(this) === id;
  },
  releasePointerCapture(this: Element) {
    pointerCapture.delete(this);
  },
};

beforeEach(() => {
  localStorage.clear();
  FixtureWorker.current = undefined;
  pointerCapture = new WeakMap();
  vi.stubGlobal("Worker", FixtureWorker);
  vi.stubGlobal("DOMPoint", SvgPoint);
  for (const [name, method] of Object.entries(svgMethods)) {
    Object.defineProperty(SVGSVGElement.prototype, name, { value: method, configurable: true });
  }
  for (const [name, method] of Object.entries(pointerMethods)) {
    Object.defineProperty(Element.prototype, name, { value: method, configurable: true });
  }
  vi.spyOn(SVGSVGElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: SVGSVGElement,
  ) {
    const [x = 0, y = 0, width = 300, height = 300] =
      this.getAttribute("viewBox")?.trim().split(/\s+/).map(Number) ?? [];
    return new DOMRect(x, y, width, height);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const name of Object.keys(svgMethods)) Reflect.deleteProperty(SVGSVGElement.prototype, name);
  for (const name of Object.keys(pointerMethods)) Reflect.deleteProperty(Element.prototype, name);
  localStorage.clear();
});

const editor = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Код программы" });
const changeCode = (code: string) => fireEvent.change(editor(), { target: { value: code } });

function openPage(code?: string) {
  const view = render(<HomePage />);
  const worker = FixtureWorker.current;
  if (!worker) throw new Error("Воркер редактора не создан");
  if (code !== undefined) changeCode(code);
  worker.notify({ type: "ready" });
  return { ...view, worker };
}

function builtPage(code = source) {
  const page = openPage(code);
  page.worker.finishPending();
  return page;
}

function svg(): SVGSVGElement {
  const diagram = screen.getByRole("figure", { name: "Блок-схема" }).querySelector("svg");
  if (!diagram) throw new Error("Схема ещё не построена");
  return diagram;
}

function block(text: string): SVGGElement {
  const group = screen.getByText(text).closest<SVGGElement>("g[data-block-id]");
  if (!group) throw new Error(`Нет фигуры «${text}»`);
  return group;
}

function rect(text: string): DOMRect {
  const outline = block(text).querySelector("rect");
  if (!outline) throw new Error(`У «${text}» нет прямоугольника`);
  const attributes = ["x", "y", "width", "height"].map((name) =>
    Number(outline.getAttribute(name)),
  );
  return new DOMRect(...attributes);
}

function center(text: string): Point {
  const { x, y, width, height } = rect(text);
  return { x: x + width / 2, y: y + height / 2 };
}

type Modifier = "ctrlKey" | "metaKey";

function setModifierPlatform(modifier: Modifier) {
  vi.spyOn(navigator, "platform", "get").mockReturnValue(
    modifier === "metaKey" ? "MacIntel" : "Win32",
  );
}

function pointer(point: Point, buttons: number, modifier?: Modifier) {
  return {
    clientX: point.x,
    clientY: point.y,
    button: 0,
    buttons,
    pointerId: 1,
    pointerType: "mouse",
    isPrimary: true,
    ...(modifier ? { [modifier]: true } : {}),
  };
}

function click(element: Element, point: Point, modifier?: Modifier) {
  fireEvent.pointerDown(element, pointer(point, 1, modifier));
  fireEvent.pointerUp(element, pointer(point, 0, modifier));
  fireEvent.click(element, pointer(point, 0, modifier));
}

function clickBlock(text: string, modifier?: Modifier) {
  click(block(text), center(text), modifier);
}

function startDrag(text: string): Point {
  const point = center(text);
  fireEvent.pointerDown(block(text), pointer(point, 1));
  return point;
}

function movePointer(point: Point) {
  fireEvent.pointerMove(svg(), pointer(point, 1));
}

function releasePointer(point: Point) {
  fireEvent.pointerUp(svg(), pointer(point, 0));
}

function selectRectangle(from: Point, to: Point, modifier?: Modifier) {
  fireEvent.pointerDown(svg(), pointer(from, 1, modifier));
  fireEvent.pointerMove(svg(), pointer(to, 1, modifier));
  fireEvent.pointerUp(svg(), pointer(to, 0, modifier));
}

function frame() {
  return act(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}

function expectHorizontalPosition(text: string, x: number) {
  return waitFor(() => expect(center(text).x).toBeCloseTo(x, 2), { timeout: 500 });
}

async function dragRight(text: string, dx = shift) {
  const from = startDrag(text);
  const to = { x: from.x + dx, y: from.y };
  movePointer(to);
  await expectHorizontalPosition(text, to.x);
  releasePointer(to);
  await frame();
}

describe("результаты построения", () => {
  test("запоздалая схема пропускается, пока строится последняя версия кода", () => {
    const { worker } = builtPage();
    changeCode("a = 4");
    const older = worker.takeRequest();
    changeCode("a = 5");
    worker.answer(older);

    expect(editor()).toHaveValue("a = 5");
    expect(screen.queryByText("a = 4")).not.toBeInTheDocument();
    expect(screen.getByText(a)).toBeInTheDocument();
    worker.finishPending();
    expect(screen.getByText("a = 5")).toBeInTheDocument();
  });

  test("повторный ответ для прежнего кода не стирает свежий текст и ручную позицию", async () => {
    const { worker } = openPage(source);
    const older = worker.takeRequest();
    worker.answer(older);
    changeCode("a = 4\nb = 2\nc = 3");
    worker.finishPending();
    await dragRight(b);
    const moved = center(b);

    worker.answer(older);

    expect(editor()).toHaveValue("a = 4\nb = 2\nc = 3");
    expect(screen.getByText("a = 4")).toBeInTheDocument();
    expect(center(b)).toEqual(moved);
  });

  test("при ошибке видна последняя схема, перенос возобновляется после исправления", async () => {
    const { worker } = builtPage();
    await dragRight(a);
    const moved = center(a);
    changeCode(broken);
    worker.finishPending();

    expect(screen.getByRole("list", { name: "Ошибки" })).toBeVisible();
    expect(screen.getByText("схема устарела")).toBeVisible();
    const from = startDrag(a);
    const to = { x: from.x + shift, y: from.y };
    movePointer(to);
    await frame();
    releasePointer(to);
    expect(center(a)).toEqual(moved);

    changeCode(source);
    worker.finishPending();
    expect(screen.queryByText("схема устарела")).not.toBeInTheDocument();
    await dragRight(a);
  });
});

describe("перетаскивание и выделение", () => {
  test("схема меняется на ходу, отклоняет наложение и снова следует за курсором", async () => {
    builtPage();
    const initialPath = svg().querySelector("g > path")?.getAttribute("d");
    const from = startDrag(a);
    const first = { x: from.x + shift, y: from.y };
    movePointer(first);
    await expectHorizontalPosition(a, first.x);
    expect(svg().querySelector("g > path")?.getAttribute("d")).not.toBe(initialPath);

    const collision = center(b);
    movePointer(collision);
    await frame();
    expect(center(a).x).toBeCloseTo(first.x, 2);
    expect(center(a).y).toBeCloseTo(first.y, 2);

    const second = { x: from.x - shift, y: from.y };
    movePointer(second);
    await expectHorizontalPosition(a, second.x);
    releasePointer(second);
    expect(center(a).x).toBeCloseTo(second.x, 2);
  });

  test("отпускание недопустимого переноса оставляет всю группу в последней допустимой позиции", async () => {
    builtPage();
    const [beforeB, fixed] = [center(b), center(c)];
    clickBlock(a);
    clickBlock(b, "ctrlKey");
    const from = startDrag(a);
    const valid = { x: from.x + shift, y: from.y };
    movePointer(valid);
    await expectHorizontalPosition(a, valid.x);
    expect(center(b).x).toBeCloseTo(beforeB.x + shift, 2);
    const lastPositions = [center(a), center(b)];

    const invalid = { x: from.x, y: from.y + fixed.y - beforeB.y };
    movePointer(invalid);
    await frame();
    releasePointer(invalid);
    await frame();

    expect([center(a), center(b)]).toEqual(lastPositions);
    expect(center(c)).toEqual(fixed);
  });

  test("обычный клик по другому блоку заменяет выделение", async () => {
    builtPage();
    const oldA = center(a);
    const oldB = center(b);
    clickBlock(a);
    clickBlock(b);

    await dragRight(b);

    expect(center(a)).toEqual(oldA);
    expect(center(b).x).toBeCloseTo(oldB.x + shift, 2);
  });

  test.each(["ctrlKey", "metaKey"] as const)(
    "модификатор %s добавляет и убирает блоки",
    async (modifier) => {
      setModifierPlatform(modifier);
      builtPage();
      const [beforeA, beforeB, beforeC] = [center(a), center(b), center(c)];
      clickBlock(a);
      clickBlock(b, modifier);
      clickBlock(c, modifier);
      clickBlock(b, modifier);

      await dragRight(a);

      expect(center(a).x).toBeCloseTo(beforeA.x + shift, 2);
      expect(center(c).x).toBeCloseTo(beforeC.x + shift, 2);
      expect(center(b)).toEqual(beforeB);
    },
  );

  test("рамка заменяет выделение и захватывает только полностью охваченные блоки", async () => {
    builtPage();
    const [beforeB, beforeC] = [center(b), center(c)];
    const { x, y, right } = rect(a);
    clickBlock(c);
    selectRectangle({ x: x - 1, y: y - 1 }, { x: right + 1, y: beforeC.y });

    await dragRight(a);

    expect(center(b).x).toBeCloseTo(beforeB.x + shift, 2);
    expect(center(c)).toEqual(beforeC);
  });

  test.each(["ctrlKey", "metaKey"] as const)(
    "рамка с %s дополняет выделение, группа сохраняется после переноса",
    async (modifier) => {
      setModifierPlatform(modifier);
      builtPage();
      const [beforeB, beforeC] = [center(b), center(c)];
      const { x, y, right, bottom } = rect(b);
      clickBlock(a);
      selectRectangle({ x: x - 1, y: y - 1 }, { x: right + 1, y: bottom + 1 }, modifier);

      await dragRight(a);
      await dragRight(a);

      expect(center(b).x).toBeCloseTo(beforeB.x + 2 * shift, 2);
      expect(center(b).y).toBeCloseTo(beforeB.y, 2);
      expect(center(c)).toEqual(beforeC);
    },
  );

  test.each(["Esc", "клик по пустому месту"])("%s снимает выделение с группы", async (action) => {
    builtPage();
    const beforeB = center(b);
    clickBlock(a);
    clickBlock(b, "ctrlKey");
    if (action === "Esc") {
      fireEvent.keyDown(block(a), { key: "Escape", code: "Escape" });
    } else {
      click(svg(), { x: 1, y: 1 });
    }

    await dragRight(a);

    expect(center(b)).toEqual(beforeB);
  });
});

describe("локальный черновик", () => {
  test("в новом сеансе без черновика редактор показывает пример", () => {
    const { worker } = openPage();
    expect(editor()).toHaveValue(sampleCode);
    expect(worker.takeRequest().code).toBe(sampleCode);
  });

  test("при повторном открытии восстанавливаются введённый код и ручная позиция", async () => {
    const page = builtPage();
    await dragRight(a);
    const moved = center(a);
    page.unmount();

    const reopened = openPage();
    expect(editor()).toHaveValue(source);
    reopened.worker.finishPending();
    await expectHorizontalPosition(a, moved.x);
    expect(center(a).y).toBeCloseTo(moved.y, 2);
  });

  test("пустой редактор остаётся пустым после повторного открытия", () => {
    const page = builtPage("");
    page.unmount();

    const reopened = openPage();
    expect(editor()).toHaveValue("");
    reopened.worker.finishPending();
    expect(screen.getByText("Начало")).toBeVisible();
    expect(screen.getByText("Конец")).toBeVisible();
  });

  test("при ошибке после повторного открытия видны набранный текст и последняя ручная схема", async () => {
    const page = builtPage();
    await dragRight(a);
    const moved = center(a);
    changeCode(broken);
    page.worker.finishPending();
    page.unmount();

    const reopened = openPage();
    expect(editor()).toHaveValue(broken);
    reopened.worker.finishPending();
    expect(screen.getByText("схема устарела")).toBeVisible();
    expect(screen.getByRole("list", { name: "Ошибки" })).toBeVisible();
    await expectHorizontalPosition(a, moved.x);
    expect(center(a).y).toBeCloseTo(moved.y, 2);

    changeCode(source);
    reopened.worker.finishPending();
    expect(screen.queryByText("схема устарела")).not.toBeInTheDocument();
    await dragRight(a);
  });

  test("сброс восстанавливает автоматические позиции и удаляет сохранённые ручные", async () => {
    const page = builtPage();
    const automatic = [center(a), center(b), center(c)];
    clickBlock(a);
    clickBlock(b, "ctrlKey");
    await dragRight(a);

    fireEvent.click(screen.getByRole("button", { name: "Сбросить раскладку" }));
    await waitFor(() => expect([center(a), center(b), center(c)]).toEqual(automatic));
    expect(editor()).toHaveValue(source);
    page.unmount();

    const reopened = openPage();
    reopened.worker.finishPending();
    expect(editor()).toHaveValue(source);
    expect([center(a), center(b), center(c)]).toEqual(automatic);
    await dragRight(a);
  });
});
