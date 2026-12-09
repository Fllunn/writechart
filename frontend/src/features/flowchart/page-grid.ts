interface Size {
  readonly width: number;
  readonly height: number;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

const portrait = { width: 210, height: 297 };
const landscape = { width: 297, height: 210 };
const cellMm = 4.9;
const topCells = 5;

export function pageSize(image: Size, splitSheets: boolean): Size {
  if (splitSheets) return image.width > portrait.width ? landscape : portrait;
  return {
    width: Math.max(portrait.width, image.width),
    height: Math.max(portrait.height, image.height),
  };
}

/** Все величины в мм листа. Коэффициент вписывания в окно применяет браузер. */
export function gridGeometry(
  page: Size,
  image: Size,
  viewWidth: number,
  anchor?: Point,
  firstBlockY = 0,
) {
  const scale = viewWidth > 0 ? image.width / viewWidth : 1;
  const step = cellMm * scale;
  // Поле внутри SVG уже входит в пять клеток. Не обрезаем соединители над блоком.
  const top = Math.max(0, topCells * step - firstBlockY * scale);
  return {
    step,
    top,
    height: Math.max(page.height, top + image.height),
    x: anchor ? ((page.width - image.width) / 2 + anchor.x * scale) % step : 0,
    y: anchor ? (top + anchor.y * scale) % step : 0,
  };
}
