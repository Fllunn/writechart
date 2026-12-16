import type { ReactNode } from "react";
import { ZoomControls } from "./zoom-controls";
import { useZoom, keepVisible } from "./use-zoom";

interface Props {
  paperWidth: number;
  count: number;
  children: ReactNode;
}

export function ZoomViewport({ paperWidth, count, children }: Props) {
  const { viewport, percent, zoom, fit } = useZoom(count, children);
  if (!count) return children;
  return (
    <div className="relative">
      <section
        ref={viewport}
        onScroll={(e) => keepVisible(e.currentTarget)}
        data-flowchart-viewport=""
        aria-label="Область просмотра схемы"
        className="flex h-[clamp(20rem,64dvh,80rem)] flex-col overflow-auto p-2 [scrollbar-width:thin] [overflow-anchor:none] touch-none"
      >
        <div
          className="m-auto shrink-0"
          style={{
            maxWidth: `${paperWidth}mm`,
            // Сохраняем естественный предел бумаги и разрешаем его превысить при увеличении.
            minWidth: `calc(${paperWidth}mm * var(--zoom, 1))`,
            width: `calc(${paperWidth}mm * var(--zoom, 1))`,
          }}
        >
          {children}
        </div>
      </section>
      <ZoomControls percent={percent} count={count} zoom={zoom} fit={fit} />
    </div>
  );
}
