import { editorShortcuts } from "@/features/code-editor/editor-shortcuts";
import { canvasShortcuts } from "@/features/flowchart/canvas/canvas-shortcuts";
import type { ShortcutRow, ShortcutSection } from "@/features/workspace/help-dialog";

function shortcut(table: readonly ShortcutRow[], action: string, label = action): ShortcutRow {
  const match = table.find((row) => row.label === action);
  if (!match) throw new Error(`Не найдена команда: ${action}`);
  return { label, keys: match.keys };
}

const canvas = (action: string, label?: string) => shortcut(canvasShortcuts, action, label);
const redo = editorShortcuts.filter((row) => row.label === "Повторить правку");

export const helpSections: readonly ShortcutSection[] = [
  {
    title: "Поле кода",
    rows: [
      shortcut(editorShortcuts, "Отменить правку"),
      {
        ...shortcut(redo, "Повторить правку", "Вернуть отменённую правку"),
        alternatives: redo.slice(1).map(({ keys }) => keys),
      },
    ],
  },
  {
    title: "Область схемы",
    description: "Чтобы использовать эти клавиши, сначала нажмите на область схемы.",
    rows: [
      canvas("Увеличить", "Увеличить масштаб"),
      canvas("Уменьшить", "Уменьшить масштаб"),
      canvas("Вписать лист", "Вписать лист в окно"),
      canvas("Следующий лист"),
      canvas("Предыдущий лист"),
      // Между доступными блоками фокус перемещает сам браузер.
      { label: "Следующий блок", keys: ["Tab"] },
      { label: "Предыдущий блок", keys: ["Shift", "Tab"] },
      canvas("Перейти к строкам блока", "Перейти к коду выбранного блока"),
    ],
  },
];
