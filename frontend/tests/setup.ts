import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Без `globals: true` React Testing Library не чистит DOM сама.
afterEach(() => {
  cleanup();
});

// В jsdom нет раскладки: у Range нет прямоугольников. CodeMirror замеряет строки при переносе
// (`EditorView.lineWrapping`) в таймерах — пустые прямоугольники вместо исключения.
const emptyRects = () => {
  const rects: DOMRect[] = [];
  return Object.assign(rects, { item: () => null }) as unknown as DOMRectList;
};
if (!("getClientRects" in Range.prototype)) {
  Object.defineProperty(Range.prototype, "getClientRects", { value: emptyRects });
}
if (!("getBoundingClientRect" in Range.prototype)) {
  Object.defineProperty(Range.prototype, "getBoundingClientRect", { value: () => new DOMRect() });
}
