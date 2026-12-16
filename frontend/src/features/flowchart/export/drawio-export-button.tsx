import { useState } from "react";
import type { ExportDrawio } from "../engine/use-flowchart";
import { downloadFile } from "./download-file";

export function DrawioExportButton({ prepare }: { readonly prepare: ExportDrawio | null }) {
  const [exporting, setExporting] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download(): Promise<void> {
    if (prepare === null || exporting) return;
    setExporting(true);
    setFailed(false);
    try {
      const xml = await prepare();
      if (xml !== null) {
        downloadFile(
          new Blob([xml], { type: "application/vnd.jgraph.mxfile" }),
          "writechart.drawio",
        );
      }
    } catch {
      setFailed(true);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="rounded-md border bg-background px-2 py-1 text-xs text-foreground enabled:hover:bg-accent disabled:opacity-50"
        disabled={prepare === null || exporting}
        onClick={() => void download()}
      >
        Скачать .drawio
      </button>
      {exporting && (
        <output className="text-sm text-muted-foreground">Подготавливаем .drawio…</output>
      )}
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          Не удалось скачать .drawio. Попробуйте ещё раз.
        </p>
      )}
    </div>
  );
}
