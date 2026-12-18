import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Tour } from "./use-tour";
export function Invitation({ tour }: { readonly tour: Tour }) {
  if (!tour.invitation) return null;
  const resume = tour.progress.status === "active";
  return (
    <aside
      aria-label="Знакомство с Writechart"
      className="fixed bottom-20 right-4 z-30 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border bg-white p-4 text-sm text-foreground shadow-dialog max-[760px]:bottom-3"
    >
      <div className="flex items-center justify-between">
        <strong>Знакомство с Writechart</strong>
        <Button variant="ghost" size="icon" aria-label="Закрыть приглашение" onClick={tour.close}>
          <X />
        </Button>
      </div>
      <p className="mb-3 text-muted-foreground">
        {resume
          ? "Вы можете продолжить обучение с того места, где остановились."
          : "Узнайте, как построить, оформить и скачать блок-схему по коду."}
      </p>
      <Button className="ml-auto flex" onClick={tour.resume}>
        {resume ? "Продолжить обучение" : "Начать обучение"}
      </Button>
    </aside>
  );
}
