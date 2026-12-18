import { useState, useRef, useLayoutEffect } from "react";
import { explanations, type Mode } from "./mode";
import { readProgress, saveProgress, type Progress } from "./progress";
import { steps, transition, type ActiveStep, type StepAction, type StepId } from "./steps";

interface View {
  pending?: ActiveStep | null;
  mode?: Mode;
  first?: boolean;
  progress: Progress;
  active?: ActiveStep;
  finished?: boolean;
  dialogOpen?: boolean;
}
function stepView(step: StepId, mode: Mode, first: boolean): View {
  return {
    mode,
    first,
    progress: { status: "active", step },
    active: { step },
    dialogOpen: step === "settings",
  };
}
function advance(next: ActiveStep | null, mode: Mode): View {
  return next
    ? stepView(next.step, mode, false)
    : { progress: { status: "completed" }, finished: true };
}
export function useTour(mode: Mode) {
  const [view, setView] = useState<View>(() => ({ progress: readProgress() }));
  const { progress, active, finished } = view;
  const current = useRef(view);
  useLayoutEffect(() => {
    if (view.mode === "waiting" && mode !== "waiting" && current.current === view) {
      const next = view.pending === undefined ? { ...view, mode } : advance(view.pending, mode);
      current.current = next;
      saveProgress(next.progress);
      setView(next);
    }
  }, [mode, view]);
  const invitation = !active && (progress.status === "new" || progress.status === "active");
  function show(next: View) {
    if (current.current !== view) return;
    current.current = next;
    saveProgress(next.progress);
    setView(next);
  }
  function start(step: StepId = steps[0].id) {
    show(stepView(step, mode, true));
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
    if (next === current.current.active) return;
    // Первое нажатие до ответа воркера выполняем один раз после выбора режима.
    if (view.mode === "waiting") {
      if (view.pending === undefined) show({ ...view, pending: next });
      return;
    }
    show(advance(next, view.mode ?? mode));
  }
  function setDialogOpen(open: boolean) {
    if (active?.step === "settings" && !open) move("settings-closed");
  }
  return {
    demo: view.mode === "empty" || view.mode === "invalid",
    waiting: view.pending !== undefined,
    explanation: view.first && view.mode ? explanations[view.mode] : "",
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
