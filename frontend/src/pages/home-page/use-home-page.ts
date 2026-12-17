import { starterTemplates } from "@/features/flowchart/sample-code";
import { useCodeNavigation } from "@/features/flowchart/navigation/use-code-navigation";
import type { Settings } from "@/features/settings/settings-model";
import { useCodeDocuments } from "./use-code-documents";
import { usePageFlowchart } from "./use-page-flowchart";

/**
 * Связка фич страницы: поле кода ↔ схема (курсор, выделение, ошибки), настройки → параметры
 * схемы. Фичи не импортируют друг друга, поэтому связь живёт на странице.
 */
export function useHomePage(settings: Settings) {
  const { language, selectLanguage, code, changeCode, editor } = useCodeDocuments();
  const flowchart = usePageFlowchart(language, code, settings);
  const { selection, moveCaret, clearSelection, navigation } = useCodeNavigation(
    language,
    flowchart.sourceBlocks,
  );

  const changeLanguage = (value: string) => {
    clearSelection();
    selectLanguage(value);
  };
  const loadTemplate = (id: string) => {
    const template = starterTemplates.find((candidate) => candidate.id === id);
    if (!template) return;
    clearSelection();
    editor.current?.replace(template.code);
  };

  return {
    language,
    flowchart,
    navigation,
    editorRef: editor,
    editor: { selection, onCaretLine: moveCaret, onChange: changeCode },
    changeLanguage,
    loadTemplate,
  };
}
