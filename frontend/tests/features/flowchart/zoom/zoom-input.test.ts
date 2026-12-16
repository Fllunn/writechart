import { afterEach, expect, test, vi } from "vitest";
import { listenToCanvas } from "@/features/flowchart/zoom/zoom-input";
import { bounded } from "@/features/flowchart/zoom/zoom-geometry";

afterEach(() => document.body.replaceChildren());

function setup() {
  const node = document.createElement("div");
  document.body.append(node);
  const capture = vi.fn();
  node.setPointerCapture = capture;
  let percent = 100;
  const zoom = vi.fn((value: number) => {
    percent = bounded(value);
  });
  const stop = listenToCanvas(node, () => percent, zoom);
  function pointer(type: string, x: number, y: number, id = 1, button = 2) {
    node.dispatchEvent(
      new PointerEvent(type, {
        pointerId: id,
        clientX: x,
        clientY: y,
        button,
        pointerType: button === 0 ? "touch" : "mouse",
      }),
    );
  }
  return { capture, node, zoom, stop, pointer, percent: () => percent };
}
test("обычная прокрутка остаётся нативной, Shift двигает по горизонтали", () => {
  const { node } = setup();
  expect(node.dispatchEvent(new WheelEvent("wheel", { deltaY: 55, cancelable: true }))).toBe(true);
  node.dispatchEvent(new WheelEvent("wheel", { shiftKey: true, deltaY: 3, deltaMode: 1 }));
  expect(node.scrollLeft).toBe(48);
  expect(node.scrollTop).toBe(0);
});
test("Ctrl действует только на полотно, сохраняет курсор и шаг", () => {
  const { node, zoom, stop } = setup();
  const wheel = () =>
    new WheelEvent("wheel", {
      ctrlKey: true,
      deltaY: -100,
      clientX: 35,
      clientY: 45,
      cancelable: true,
    });
  expect(document.body.dispatchEvent(wheel())).toBe(true);
  expect(node.dispatchEvent(wheel())).toBe(false);
  expect(zoom).toHaveBeenCalledExactlyOnceWith(110, { x: 35, y: 45 });
  stop();
  expect(node.dispatchEvent(wheel())).toBe(true);
});
test("правый клик и перетаскивание за пределы различаются", () => {
  const { node, pointer, capture } = setup();
  const menu = () => node.dispatchEvent(new MouseEvent("contextmenu", { cancelable: true }));
  pointer("pointerdown", 30, 90);
  pointer("pointermove", 31, 91);
  pointer("pointerup", 31, 91);
  expect(menu()).toBe(true);
  pointer("pointerdown", 30, 90);
  expect(capture).toHaveBeenCalledWith(1);
  pointer("pointermove", -10, -10);
  pointer("pointerup", -10, -10);
  pointer("pointermove", 0, 0);
  expect([node.scrollLeft, node.scrollTop]).toEqual([40, 100]);
  expect(menu()).toBe(false);
});
test("отмена и средняя кнопка не продолжают перемещение", () => {
  const { node, pointer } = setup();
  pointer("pointerdown", 30, 30);
  pointer("pointercancel", 30, 30);
  pointer("pointermove", 0, 0);
  pointer("pointerdown", 50, 50, 2, 1);
  pointer("pointermove", 10, 10, 2, 1);
  expect(node.scrollLeft).toBe(0);
});
test("после щипка один палец продолжает перенос без скачка", () => {
  const { pointer, node, percent, zoom } = setup();
  pointer("pointerdown", 20, 20, 1, 0);
  pointer("pointermove", 10, 20, 1, 0);
  expect(node.scrollLeft).toBe(10);
  pointer("pointerdown", 30, 20, 2, 0);
  pointer("pointermove", 110, 20, 2, 0);
  expect(percent()).toBe(400);
  pointer("pointermove", 11, 20, 2, 0);
  expect(percent()).toBe(20);
  pointer("pointerup", 11, 20, 2, 0);
  pointer("pointermove", 10, 10, 1, 0);
  expect(node.scrollTop).toBe(10);
  expect(zoom).toHaveBeenCalledTimes(2);
});
