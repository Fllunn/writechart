import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Example } from "./catalog";

interface ReplaceDialogProps {
  /** Пример для загрузки; `null` с `clearing` — очистка; без обоих диалог закрыт. */
  readonly candidate: Example | null;
  readonly clearing: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** «Заменить текущий код?» или «Очистить редактор?» перед потерей правок. */
export function ReplaceDialog({ candidate, clearing, onConfirm, onCancel }: ReplaceDialogProps) {
  const open = candidate !== null || clearing;
  return (
    <AlertDialog open={open} onOpenChange={(value) => !value && onCancel()}>
      <AlertDialogContent className="rounded-[18px] p-6 shadow-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-[21px] font-semibold">
            {candidate ? "Заменить текущий код?" : "Очистить редактор?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {candidate
              ? `Пример «${candidate.label}» заменит ваши изменения.`
              : "Все строки будут удалены."}{" "}
            Вернуть код можно через Ctrl+Z.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Отмена</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            {candidate ? "Заменить" : "Очистить"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
