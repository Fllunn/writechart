import { CircleAlert, FileCode2, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export type EmptyChartState =
  | { readonly kind: "building" }
  | { readonly kind: "error"; readonly message: string; readonly onFix: () => void }
  | { readonly kind: "empty"; readonly onSample: () => void };

const action = "mt-1.75 h-9.5 px-3.75";

/** Область схемы без схемы: строится, ошибка без прежней схемы или пустое поле. */
export function EmptyChart({ state }: { readonly state: EmptyChartState }) {
  return (
    <div className="relative flex min-h-0 flex-1 bg-canvas">
      <div className="absolute top-1/2 left-1/2 flex w-[min(90%,420px)] -translate-1/2 flex-col items-center gap-2.25 text-center text-muted-foreground">
        {state.kind === "building" && (
          <>
            <LoaderCircle
              aria-hidden="true"
              className="mb-1.25 size-8.5 animate-spin text-primary"
            />
            <output>Строим схему…</output>
          </>
        )}
        {state.kind === "error" && (
          <>
            <CircleAlert aria-hidden="true" className="mb-1.25 size-8.5 text-destructive" />
            <h3 className="text-xl font-semibold tracking-tight text-foreground">Ошибка в коде</h3>
            <p>{state.message}</p>
            <Button variant="outline" className={action} onClick={state.onFix}>
              Исправить
            </Button>
          </>
        )}
        {state.kind === "empty" && (
          <>
            <FileCode2 aria-hidden="true" className="mb-1.25 size-8.5 text-primary" />
            <h3 className="text-xl font-semibold tracking-tight text-foreground">
              Здесь появится схема
            </h3>
            <p>Введите код или откройте пример.</p>
            <Button variant="outline" className={action} onClick={state.onSample}>
              Открыть пример
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
