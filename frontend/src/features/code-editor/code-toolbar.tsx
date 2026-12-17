// Панель над полем кода: язык, примеры (слот), отмена, повтор, копирование, «Действия с кодом».
import { CheckCheck, Copy, Download, Ellipsis, Redo2, Undo2 } from "lucide-react";
import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { AppMenu, IconButton, menuItemClass, Rule } from "@/components/app-menu";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { downloadFile } from "@/lib/download-file";
import { fileName } from "@/lib/file-name";
import type { CodeEditorHandle } from "./code-editor";
import type { EditorCursor } from "./editor-cursor";
import type { EditorLanguage } from "./editor-extensions";
import { LanguageMenu } from "./language-menu";
import { codeExtensions } from "./language-names";

const copiedMs = 1350;

interface CodeToolbarProps {
  readonly guideLanguage?: boolean;
  readonly language: EditorLanguage;
  readonly onLanguage: (language: EditorLanguage) => void;
  /** Меню «Примеры» (фича `examples`). */
  readonly examples: ReactNode;
  readonly editorRef: RefObject<CodeEditorHandle | null>;
  readonly cursor: EditorCursor;
  readonly code: string;
  /** Название схемы: из него имя скачиваемого файла. */
  readonly title: string;
  readonly onNotice: (message: string, tone?: "error") => void;
}

const toolClass =
  "w-8 text-[#c3ccde] hover:bg-white/10 hover:text-white disabled:opacity-47 max-[760px]:h-10";

function useCopy(code: string, onNotice: CodeToolbarProps["onNotice"]) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), copiedMs);
    return () => clearTimeout(timer);
  }, [copied]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      onNotice("Браузер не разрешил копирование. Выделите текст и нажмите Ctrl+C.", "error");
    }
  }
  return { copied, copy };
}

export function CodeToolbar(props: CodeToolbarProps) {
  const { language, editorRef, cursor, code, title, onNotice } = props;
  const { copied, copy } = useCopy(code, onNotice);
  const saveCode = () =>
    downloadFile(
      new Blob([code], { type: "text/plain;charset=utf-8" }),
      fileName(title, codeExtensions[language]),
    );
  return (
    <div
      role="toolbar"
      aria-label="Код"
      className="flex h-14.5 flex-none items-center border-b border-ink-line bg-ink-bar pr-3.75 pl-4.25 select-none max-[480px]:px-2.25 max-[760px]:h-13"
    >
      <LanguageMenu language={language} onChange={props.onLanguage} guided={props.guideLanguage} />
      <Rule className="bg-[#3b4255] max-[389px]:hidden" />
      {props.examples}
      <div className="ml-auto flex items-center gap-0.5">
        <IconButton
          label="Отменить правку"
          className={toolClass}
          disabled={!cursor.canUndo}
          onClick={() => editorRef.current?.undo()}
        >
          <Undo2 />
        </IconButton>
        <IconButton
          label="Повторить правку"
          className={toolClass}
          disabled={!cursor.canRedo}
          onClick={() => editorRef.current?.redo()}
        >
          <Redo2 />
        </IconButton>
        <Rule className="mx-1.25 bg-[#3b4255] max-[480px]:hidden" />
        <IconButton
          label={copied ? "Скопировано" : "Копировать код"}
          className={toolClass}
          disabled={code === ""}
          onClick={() => void copy()}
        >
          {copied ? <CheckCheck /> : <Copy />}
        </IconButton>
        <AppMenu
          name="Действия с кодом"
          align="end"
          trigger={
            <IconButton label="Действия с кодом" className={toolClass}>
              <Ellipsis />
            </IconButton>
          }
        >
          <DropdownMenuItem className={menuItemClass} disabled={code === ""} onClick={saveCode}>
            <Download />
            Скачать код (.{codeExtensions[language]})
          </DropdownMenuItem>
        </AppMenu>
      </div>
    </div>
  );
}
