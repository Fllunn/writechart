export type Mode = "waiting" | "document" | "empty" | "invalid";
export function chooseMode(code: string, pending: boolean, available: boolean): Mode {
  if (!code.trim()) return "empty";
  if (pending) return "waiting";
  return available ? "document" : "invalid";
}
export const explanations = {
  waiting: "Ждём завершения построения схемы…",
  document: "",
  empty: "На время обучения открыт пример кода.",
  invalid: "На время обучения открыт пример кода. Ваш код останется без изменений.",
};
