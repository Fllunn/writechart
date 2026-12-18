// «Подключить AI»: промпт, по которому агент сам подключит MCP-сервер сайта, пример промпта для работы
// и шаги для людей.
import { Bot, Check, Copy } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { manualSteps } from "./manual-steps";
import { agentPrompt, mcpUrl, newChatNote, usageHint, usagePrompt } from "./mcp-url";

const copiedMs = 1400;

function useCopy(text: string, onNotice: ConnectAiDialogProps["onNotice"]) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), copiedMs);
    return () => clearTimeout(timer);
  }, [copied]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      onNotice("Браузер не разрешил копирование. Выделите текст и нажмите Ctrl+C.");
    }
  }
  return { copied, copy };
}

function ManualSteps({ url }: { readonly url: string }) {
  return (
    <details>
      <summary className="cursor-pointer text-[15px] font-semibold">Подключить вручную</summary>
      <div className="mt-2 flex flex-col gap-2">
        {manualSteps(url).map(({ service, text }) => (
          <section key={service} aria-label={service}>
            <h4 className="mb-0.5 font-semibold">{service}</h4>
            <p className="text-muted-foreground break-words">{text}</p>
          </section>
        ))}
        <p className="text-muted-foreground">{newChatNote}</p>
      </div>
    </details>
  );
}

interface PromptBlockProps {
  readonly title: string;
  readonly text: string;
  readonly onNotice: ConnectAiDialogProps["onNotice"];
  readonly children?: ReactNode;
}

/** Промпт с заголовком и своей кнопкой «Копировать». */
function PromptBlock({ title, text, onNotice, children }: PromptBlockProps) {
  const { copied, copy } = useCopy(text, onNotice);
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[15px] font-semibold">{title}</h4>
        <Button variant="outline" onClick={() => void copy()}>
          {copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
          {copied ? "Скопировано" : "Копировать"}
        </Button>
      </div>
      <pre className="rounded-[8px] border bg-[#f7f8fb] px-3 py-2 text-[13px] whitespace-pre-wrap">
        {text}
      </pre>
      {children}
    </section>
  );
}

export interface ConnectAiDialogProps {
  /** Уведомление, если браузер не дал записать в буфер обмена. */
  readonly onNotice: (message: string) => void;
}

export function ConnectAiDialog({ onNotice }: ConnectAiDialogProps) {
  const url = mcpUrl();
  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button size="lg" variant="ghost" aria-label="Подключить AI" className="h-9.5 px-3" />
        }
      >
        <Bot data-icon="inline-start" />
        <span className="max-[1000px]:hidden">Подключить AI</span>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-34px)] w-[min(480px,calc(100vw-28px))] gap-4.5 overflow-auto rounded-[18px] p-6 shadow-dialog sm:max-w-none">
        <DialogHeader>
          <DialogTitle className="text-[21px] font-semibold">Подключить AI</DialogTitle>
          <DialogDescription>
            Добавьте Writechart в AI-агента как MCP-сервер: агент сам построит блок-схему по коду.
          </DialogDescription>
        </DialogHeader>
        <PromptBlock title="Промпт для агента" text={agentPrompt(url)} onNotice={onNotice}>
          <p className="text-muted-foreground">{newChatNote}</p>
        </PromptBlock>
        <PromptBlock title="Как пользоваться" text={usagePrompt} onNotice={onNotice}>
          <p className="text-muted-foreground">{usageHint}</p>
        </PromptBlock>
        <ManualSteps url={url} />
      </DialogContent>
    </Dialog>
  );
}
