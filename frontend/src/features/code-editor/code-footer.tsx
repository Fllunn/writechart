// Под полем кода: ошибки и замечания (нажатие ведёт к строке) и строка состояния.
import { CircleAlert, Info, LoaderCircle } from "lucide-react";
import type { EditorCursor } from "./editor-cursor";

export interface CodeMessage {
  readonly message: string;
  readonly line?: number;
}

/** Состояние построения для строки состояния; `null` — всё в порядке. */
export type CodeStatus = "empty" | "updating" | "error" | "warning" | null;

interface CodeFooterProps {
  readonly status: CodeStatus;
  readonly errors: readonly CodeMessage[];
  readonly warnings: readonly CodeMessage[];
  readonly cursor: EditorCursor;
  readonly onGoTo: (line: number) => void;
}

const statusText = {
  empty: "Нет кода",
  updating: "Обновление…",
  error: "Есть ошибки",
  warning: "Есть замечания",
} as const;

function StatusIcon({ status }: { readonly status: CodeStatus }) {
  if (status === "updating")
    return <LoaderCircle className="size-3.75 animate-spin text-[#9ab4ff]" />;
  if (status === "error") return <CircleAlert className="size-3.75 text-[#ff97a8]" />;
  if (status === "warning") return <Info className="size-3.75 text-[#ffd69c]" />;
  return null;
}

function Messages({ errors, warnings, onGoTo, status }: Omit<CodeFooterProps, "cursor">) {
  // Ошибки видны и во время нового построения: их сменит следующий результат.
  const failed = status === "error" || (status === "updating" && errors.length > 0);
  const messages = failed ? errors : status === "warning" ? warnings : [];
  if (messages.length === 0) return null;
  const Icon = failed ? CircleAlert : Info;
  return (
    <ul
      aria-label={failed ? "Ошибки" : "Предупреждения"}
      className={`max-h-[30%] flex-none overflow-y-auto py-1.5 ${failed ? "bg-[#392633] text-[#ffb6c4]" : "bg-[#362f26] text-[#ffd69c]"}`}
    >
      {messages.map((item, index) => (
        <li key={`${index}-${item.message}`}>
          <button
            type="button"
            disabled={item.line === undefined}
            className="flex w-full items-start gap-2.5 px-5.5 py-2.25 text-left text-sm leading-5.25 enabled:hover:bg-white/5 focus-visible:-outline-offset-3"
            onClick={() => item.line !== undefined && onGoTo(item.line)}
          >
            <Icon aria-hidden="true" className="mt-0.5 size-4 flex-none" />
            {item.message}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function CodeFooter(props: CodeFooterProps) {
  const { status, cursor } = props;
  return (
    <>
      <Messages {...props} />
      <div className="flex h-10.75 flex-none items-center border-t border-ink-line bg-ink-footer pr-4.25 pl-6 text-[12.5px] font-[450] text-[#abb7ce] tabular-nums select-none max-[760px]:h-11 max-[760px]:pl-4">
        <output className="flex items-center gap-2">
          <StatusIcon status={status} />
          {status && statusText[status]}
        </output>
        <span className="ml-auto">
          Строка {cursor.line}, позиция {cursor.column}
        </span>
      </div>
    </>
  );
}
