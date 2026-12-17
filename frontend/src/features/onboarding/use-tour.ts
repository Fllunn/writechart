import { useState, useRef } from "react";
import { readProgress, saveProgress, type Progress } from "./progress";
import { steps, transition, type ActiveStep, type StepAction, type StepId } from "./steps";

interface View {
  progress: Progress;
  active?: ActiveStep;
  finished?: boolean;
  dialogOpen?: boolean;
}
export function useTour() {
  const [view, setView] = useState<View>(() => ({ progress: readProgress() }));
  const { progress, active, finished } = view;
  const current = useRef(view);
  const invitation = !active && (progress.status === "new" || progress.status === "active");
  function show(next: View) {
    if (current.current !== view) return;
    current.current = next;
    saveProgress(next.progress);
    setView(next);
  }
  function start(step: StepId = steps[0].id) {
    show({
      progress: { status: "active", step },
      active: { step },
      dialogOpen: step === "settings",
    });
  }
  function close() {
    if (finished) {
      show({ progress });
      return;
    }
    show({
      progress:
        "step" in progress ? { status: "paused", step: progress.step } : { status: "dismissed" },
    });
  }
  function move(action: StepAction) {
    if (!active || !current.current.active) return;
    const next = transition(current.current.active, active, action, "user");
    if (next) start(next.step);
    else show({ progress: { status: "completed" }, finished: true });
  }
  function setDialogOpen(open: boolean) {
    if (active?.step === "settings") show({ ...view, dialogOpen: open });
  }
  return {
    progress,
    active,
    finished,
    invitation,
    dialogOpen: view.dialogOpen,
    setDialogOpen,
    start: () => start(),
    resume: () => start("step" in progress ? progress.step : "code"),
    close,
    move,
    onInput: invitation ? close : undefined,
  };
}
export type Tour = ReturnType<typeof useTour>;
