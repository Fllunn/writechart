// Выделенный блок: из строки курсора или нажатием на схеме; сброс и повтор анимации
// (design, решение 6). Объединяет прежние `use-code-navigation.ts` и правила сброса.
import { useCallback, useState } from "react";
import { blockAtLine, type FlowchartSourceBlock } from "../engine/flowchart-source";

interface CodePosition {
  readonly document: string;
  readonly line: number;
}

interface Picked {
  readonly block: FlowchartSourceBlock;
  /** Строки блока выделяются в поле кода; на телефоне — только по «Показать в коде». */
  readonly selection?: { readonly range: FlowchartSourceBlock };
}

export function useBlockSelection(
  document: string,
  blocks: readonly FlowchartSourceBlock[] | undefined,
) {
  const [caret, setCaret] = useState<CodePosition>();
  const [picked, setPicked] = useState<Picked>();
  const [replay, setReplay] = useState(0);

  const currentPick = picked && blocks?.includes(picked.block) ? picked : undefined;
  const active =
    currentPick?.block ??
    (blocks && caret?.document === document ? blockAtLine(blocks, caret.line) : undefined);

  /** Нажатие на блок. `reveal: false` — выделить только на схеме (телефон). */
  const pick = useCallback(
    (block: FlowchartSourceBlock, reveal = true) => {
      if (block === active) setReplay((count) => count + 1);
      setPicked({ block, selection: reveal ? { range: block } : undefined });
    },
    [active],
  );
  /** Показать строки выбранного блока в поле кода. */
  const reveal = useCallback(() => {
    setPicked((previous) => previous && { ...previous, selection: { range: previous.block } });
  }, []);
  /** Строка курсора после действия пользователя в поле. */
  const moveCaret = useCallback(
    (line: number) => {
      setPicked(undefined);
      setCaret((previous) =>
        previous?.document === document && previous.line === line ? previous : { document, line },
      );
    },
    [document],
  );
  const clear = useCallback(() => {
    setPicked(undefined);
    setCaret(undefined);
  }, []);

  return {
    active,
    selection: currentPick?.selection,
    replay,
    pick,
    reveal,
    moveCaret,
    clear,
  };
}
