import { useCallback, useState } from "react";

export type WorkspaceTab = "code" | "chart";

/** Вкладка на телефоне и развёртывание схемы. */
export function useWorkspace() {
  const [tab, setTab] = useState<WorkspaceTab>("code");
  const [expanded, setExpanded] = useState(false);
  /** Открыть поле кода: свернуть схему и выбрать вкладку «Код». */
  const showCode = useCallback(() => {
    setExpanded(false);
    setTab("code");
  }, []);
  const toggleExpanded = useCallback(() => {
    setTab("chart");
    setExpanded((value) => !value);
  }, []);
  return { tab, setTab, expanded, setExpanded, showCode, toggleExpanded };
}
