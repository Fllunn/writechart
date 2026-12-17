import { useCallback } from "react";
import type { FlowchartSourceBlock } from "@/features/flowchart/engine/flowchart-source";
import { useBlockSelection } from "@/features/flowchart/canvas/use-block-selection";
import type { Notify } from "@/features/workspace/use-notice";

interface SelectionOptions {
  readonly language: string;
  readonly blocks: readonly FlowchartSourceBlock[] | undefined;
  readonly phone: boolean;
  readonly animate: boolean;
  readonly notify: Notify;
  /** Открыть вкладку «Код» (телефон, развёрнутая схема). */
  readonly showCode: () => void;
}

/**
 * Выделение блока: из поля кода и со схемы. На телефоне нажатие на блок только выделяет его
 * и предлагает «Показать в коде» (design, решение 9).
 */
export function usePageSelection(options: SelectionOptions) {
  const { phone, notify, showCode } = options;
  const selection = useBlockSelection(options.language, options.blocks);
  const { pick, reveal } = selection;
  const activate = useCallback(
    (block: FlowchartSourceBlock) => {
      if (!phone) return pick(block);
      pick(block, false);
      notify(`Строка ${block.startLine}`, {
        action: {
          label: "Показать в коде",
          run: () => {
            showCode();
            reveal();
          },
        },
      });
    },
    [notify, phone, pick, reveal, showCode],
  );
  const navigation = options.blocks
    ? {
        blocks: options.blocks,
        active: selection.active,
        onActivate: activate,
        replay: selection.replay,
        animate: options.animate,
      }
    : undefined;
  return { ...selection, navigation };
}
