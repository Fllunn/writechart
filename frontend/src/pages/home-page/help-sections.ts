import { editorShortcuts } from "@/features/code-editor/editor-shortcuts";
import { canvasShortcuts } from "@/features/flowchart/canvas/canvas-shortcuts";
import type { ShortcutSection } from "@/features/workspace/help-dialog";

/** Разделы клавиш справки — из тех же таблиц, что обработчики поля и области схемы. */
export const helpSections: readonly ShortcutSection[] = [
  { title: "Поле кода", rows: editorShortcuts.map(({ label, keys }) => ({ label, keys })) },
  { title: "Область схемы", rows: canvasShortcuts.map(({ label, keys }) => ({ label, keys })) },
];
