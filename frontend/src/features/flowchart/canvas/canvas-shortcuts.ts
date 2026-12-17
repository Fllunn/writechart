// Клавиши области схемы: одна таблица даёт обработчик и раздел справки (design, решение 7).

export interface CanvasActions {
  /** Шаг масштаба кнопок: +1 — увеличить, −1 — уменьшить. */
  readonly zoomStep: (direction: 1 | -1) => void;
  readonly fitPage: () => void;
  readonly nextSheet: () => void;
  readonly previousSheet: () => void;
  readonly scroll: (dx: number, dy: number) => void;
}

export interface CanvasShortcut {
  readonly label: string;
  /** Клавиши для справки. */
  readonly keys: readonly string[];
  /** Значения `KeyboardEvent.key`. */
  readonly match: readonly string[];
  readonly run?: (actions: CanvasActions, key: string) => void;
}

const scrollStep = 40;
const arrows: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-scrollStep, 0],
  ArrowRight: [scrollStep, 0],
  ArrowUp: [0, -scrollStep],
  ArrowDown: [0, scrollStep],
};

/** Клавиши блока: обрабатывает сам блок (`use-block-navigation.ts`). */
export const blockKeys = ["Enter", " "] as const;

export const canvasShortcuts: readonly CanvasShortcut[] = [
  { label: "Увеличить", keys: ["+"], match: ["+", "="], run: (a) => a.zoomStep(1) },
  { label: "Уменьшить", keys: ["−"], match: ["-", "−"], run: (a) => a.zoomStep(-1) },
  { label: "Вписать лист", keys: ["0"], match: ["0"], run: (a) => a.fitPage() },
  { label: "Следующий лист", keys: ["PgDn"], match: ["PageDown"], run: (a) => a.nextSheet() },
  { label: "Предыдущий лист", keys: ["PgUp"], match: ["PageUp"], run: (a) => a.previousSheet() },
  {
    label: "Прокрутить схему",
    keys: ["←", "↑", "→", "↓"],
    match: Object.keys(arrows),
    run: (a, key) => a.scroll(...(arrows[key] ?? [0, 0])),
  },
  { label: "Перейти к строкам блока", keys: ["Enter"], match: blockKeys },
  { label: "Свернуть схему", keys: ["Esc"], match: [] },
];

interface KeyLike {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly metaKey: boolean;
}

/** Выполнить клавишу области; `true` — клавиша обработана. Ctrl, Alt и Meta не перехватываются. */
export function runCanvasKey(event: KeyLike, actions: CanvasActions): boolean {
  if (event.ctrlKey || event.altKey || event.metaKey) return false;
  const shortcut = canvasShortcuts.find(({ match, run }) => run && match.includes(event.key));
  if (!shortcut?.run) return false;
  shortcut.run(actions, event.key);
  return true;
}
