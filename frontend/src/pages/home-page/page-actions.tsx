import { Rule } from "@/components/app-menu";
import { ConnectAiDialog } from "@/features/ai-connect/connect-ai-dialog";
import { TourCard } from "@/features/onboarding/tour-card";
import { ExportMenu } from "@/features/flowchart/export/export-menu";
import { SettingsDialog } from "@/features/settings/settings-dialog";
import { HelpDialog } from "@/features/workspace/help-dialog";
import { helpSections } from "./help-sections";
import type { HomePageModel } from "./use-home-page";

/** Кнопки шапки: «Подключить ИИ», «Справка», «Настройки», «Экспорт». */
export function PageActions({ page }: { readonly page: HomePageModel }) {
  const { settings, flowchart, notice, tour } = page;
  const actions =
    "step" in tour.progress
      ? [
          { label: "Продолжить обучение", run: tour.resume },
          { label: "Начать заново", run: tour.start },
        ]
      : [
          {
            label:
              tour.progress.status === "completed" ? "Пройти обучение заново" : "Пройти обучение",
            run: tour.start,
          },
        ];
  return (
    <>
      <ConnectAiDialog onNotice={(message) => notice.notify(message, { tone: "error" })} />
      <HelpDialog sections={helpSections} actions={actions} />
      <Rule className="mx-1.5 max-[760px]:hidden" />
      <SettingsDialog
        key={tour.active?.step === "settings" ? "guided" : "normal"}
        guide={
          tour.active?.step === "settings" && (
            <div className="tour-bubble tour-settings">
              <TourCard tour={tour} phone={page.phone} />
            </div>
          )
        }
        onVisibilityChange={tour.setDialogOpen}
        settings={settings.settings}
        onChange={settings.update}
        onReset={settings.reset}
      />
      <ExportMenu
        guided={tour.active?.step === "export"}
        onSuccess={() => tour.move("export-succeeded")}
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
