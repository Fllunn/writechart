import { Rule } from "@/components/app-menu";
import { ExportMenu } from "@/features/flowchart/export/export-menu";
import { SettingsDialog } from "@/features/settings/settings-dialog";
import { HelpDialog } from "@/features/workspace/help-dialog";
import { helpSections } from "./help-sections";
import type { HomePageModel } from "./use-home-page";

/** Кнопки шапки: «Справка», «Настройки», «Экспорт». */
export function PageActions({ page }: { readonly page: HomePageModel }) {
  const { settings, flowchart, notice } = page;
  return (
    <>
      <HelpDialog sections={helpSections} />
      <Rule className="mx-1.5 max-[760px]:hidden" />
      <SettingsDialog
        settings={settings.settings}
        onChange={settings.update}
        onReset={settings.reset}
        commentsUnavailable={page.code.language === "csharp"}
      />
      <ExportMenu
        sheets={flowchart.sheets}
        current={page.sheets.current}
        available={flowchart.exportable}
        exportDrawio={flowchart.exportDrawio}
        title={page.document.title}
        onRename={page.rename}
        onNotice={(message, tone) => notice.notify(message, { tone: tone ?? "info" })}
      />
    </>
  );
}
