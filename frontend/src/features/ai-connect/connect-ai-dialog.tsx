// «Подключить ИИ»: адрес MCP-сервера сайта и шаги для Claude, ChatGPT и Cursor.
import { Bot, Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { mcpUrl } from "./mcp-url";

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
      onNotice("Браузер не разрешил копирование. Выделите адрес и нажмите Ctrl+C.");
    }
  }
  return { copied, copy };
}

function Step({ title, children }: { readonly title: string; readonly children: string }) {
  return (
    <section aria-label={title}>
      <h4 className="mb-0.5 text-[15px] font-semibold">{title}</h4>
      <p className="text-muted-foreground">{children}</p>
    </section>
  );
}

export interface ConnectAiDialogProps {
  /** Уведомление, если браузер не дал записать в буфер обмена. */
  readonly onNotice: (message: string) => void;
}

export function ConnectAiDialog({ onNotice }: ConnectAiDialogProps) {
  const url = mcpUrl();
  const { copied, copy } = useCopy(url, onNotice);
  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button size="lg" variant="ghost" aria-label="Подключить ИИ" className="h-9.5 px-3" />
        }
      >
        <Bot data-icon="inline-start" />
        <span className="max-[1000px]:hidden">Подключить ИИ</span>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-34px)] w-[min(480px,calc(100vw-28px))] gap-4.5 overflow-auto rounded-[18px] p-6 shadow-dialog sm:max-w-none">
        <DialogHeader>
          <DialogTitle className="text-[21px] font-semibold">Подключить ИИ</DialogTitle>
          <DialogDescription>
            Добавьте Writechart в ИИ-агента как MCP-сервер: агент сам построит блок-схему по коду.
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <code
            aria-label="Адрес MCP-сервера"
            className="min-w-0 flex-1 truncate rounded-[8px] border bg-[#f7f8fb] px-3 py-2 text-[13px]"
          >
            {url}
          </code>
          <Button variant="outline" onClick={() => void copy()}>
            {copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
            {copied ? "Скопировано" : "Копировать"}
          </Button>
        </div>
        <Step title="Claude">
          {`claude.ai и Claude Desktop: «Настройки» → «Коннекторы» → «Добавить свой коннектор», вставьте адрес. Claude Code: claude mcp add --transport http writechart ${url}`}
        </Step>
        <Step title="ChatGPT">
          «Настройки» → «Приложения» → включите режим разработчика → «Создать приложение», вставьте
          адрес, без авторизации.
        </Step>
        <Step title="Cursor">
          {`«Settings» → «MCP» → «Add new MCP server» или в ~/.cursor/mcp.json: {"mcpServers": {"writechart": {"url": "${url}"}}}`}
        </Step>
        <Separator />
        <p className="text-muted-foreground">
          Через MCP код обрабатывается на сервере и не сохраняется. На сайте код обрабатывается в
          браузере.
        </p>
      </DialogContent>
    </Dialog>
  );
}
