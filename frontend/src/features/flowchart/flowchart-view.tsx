import type { FlowchartSheet } from "@writechart/core/flowchart";
import DOMPurify from "dompurify";
import { useMemo } from "react";
import { cn } from "@/lib/utils";

interface FlowchartViewProps {
  readonly preparing: boolean;
  /** Листы схемы из ядра; `null` — схемы ещё нет. */
  readonly sheets: readonly FlowchartSheet[] | null;
  /** Схема от прежнего кода: в текущем ошибка. */
  readonly stale: boolean;
}

const sanitize = (svg: string) =>
  DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true },
    FORBID_TAGS: ["a", "image", "use", "feimage", "style"],
    FORBID_ATTR: ["href", "xlink:href", "src", "style"],
  });

/**
 * Схема на странице: листы один под другим. SVG ядра проходит DOMPurify — второй слой к белому
 * списку строителя. Все листы в одном масштабе: самый широкий ужимается по области, не крупнее 100 %.
 */
export function FlowchartView({ sheets, stale, preparing }: FlowchartViewProps) {
  const clean = useMemo(
    () => (sheets ?? []).map((sheet) => ({ ...sheet, svg: sanitize(sheet.svg) })),
    [sheets],
  );
  const widest = Math.max(0, ...clean.map((sheet) => sheet.width));

  return (
    <figure
      aria-label="Блок-схема"
      className="relative min-h-80 overflow-auto rounded-md border bg-white p-4"
    >
      {preparing ? (
        <output className="block text-sm text-muted-foreground">
          Подготавливаем построение схемы…
        </output>
      ) : null}
      {stale && (
        <figcaption className="absolute top-2 right-2 z-10 rounded-sm bg-amber-100 px-2 py-1 text-sm font-medium text-amber-900">
          схема устарела
        </figcaption>
      )}
      <div
        data-testid="flowchart-svg"
        className={cn("flex flex-col gap-6 transition-opacity", stale && "opacity-40")}
        // Ширина в мм самого широкого листа: на широкой области листы в размере 100 %.
        style={{ maxWidth: `${widest}mm` }}
      >
        {clean.map((sheet, index) => (
          <section
            key={index}
            aria-label={clean.length > 1 ? `Лист ${index + 1}` : undefined}
            data-testid="flowchart-sheet"
            className="flex flex-col gap-1"
            // Доля ширины самого широкого листа: все листы уменьшаются в одно и то же число раз.
            style={{ width: `${(sheet.width / widest) * 100}%` }}
          >
            {clean.length > 1 && <p className="text-sm text-muted-foreground">Лист {index + 1}</p>}
            <div
              className="[&_svg]:h-auto [&_svg]:w-full"
              // Очищено DOMPurify выше.
              dangerouslySetInnerHTML={{ __html: sheet.svg }}
            />
          </section>
        ))}
      </div>
    </figure>
  );
}
