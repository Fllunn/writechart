import { useCallback, useState } from "react";
import { blockAtLine, type FlowchartSourceBlock } from "../engine/flowchart-source";

interface CodePosition {
  readonly document: string;
  readonly line: number;
}

export function useCodeNavigation(
  document: string,
  blocks: readonly FlowchartSourceBlock[] | undefined,
) {
  const [caret, setCaret] = useState<CodePosition>();
  const [selection, setSelection] = useState<{ readonly range: FlowchartSourceBlock }>();

  const activate = useCallback((block: FlowchartSourceBlock) => setSelection({ range: block }), []);
  function moveCaret(line: number) {
    setSelection(undefined);
    setCaret((previous) =>
      previous?.document === document && previous.line === line ? previous : { document, line },
    );
  }
  function clearSelection() {
    setSelection(undefined);
    setCaret(undefined);
  }
  const currentSelection = selection && blocks?.includes(selection.range) ? selection : undefined;
  const active =
    currentSelection?.range ??
    (blocks && caret?.document === document ? blockAtLine(blocks, caret.line) : undefined);

  return {
    selection: currentSelection,
    moveCaret,
    clearSelection,
    navigation: blocks ? { blocks, active, onActivate: activate } : undefined,
  };
}
