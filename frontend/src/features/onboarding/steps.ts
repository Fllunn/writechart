export const steps = [
  {
    id: "code",
    title: "Редактор кода",
    text: "Введите код. Блок-схема построится автоматически.",
    advance: null,
  },
  {
    id: "language",
    title: "Выбор языка",
    text: "Выберите язык программирования, на котором написан ваш код.",
    advance: "language-selected",
  },
  {
    id: "examples",
    title: "Примеры",
    text: "Вы можете выбрать готовый пример кода, чтобы увидеть, как строится блок-схема.",
    advance: "example-loaded",
  },
  {
    id: "chart",
    title: "Блок-схема",
    text: "Здесь отображается блок-схема вашего алгоритма. Она обновляется при изменении кода.",
    advance: null,
  },
  {
    id: "zoom",
    title: "Масштаб",
    text: "Используйте кнопки «−» и «+» или Ctrl и колёсико мыши, чтобы изменить масштаб. Кнопка «Вписать» автоматически подберёт масштаб.",
    phone:
      "Используйте кнопки «−» и «+», чтобы изменить масштаб. Кнопка «Вписать» автоматически подберёт масштаб.",
    advance: "zoom-finished",
  },
  {
    id: "link",
    title: "Связь кода и схемы",
    text: "Нажмите на блок, и связанные с ним строки кода подсветятся в редакторе.",
    phone: "Нажмите на блок и выберите «Показать в коде», чтобы перейти к нужной строке.",
    advance: "lines-shown",
  },
  {
    id: "settings",
    title: "Настройки оформления",
    text: "Настройте оформление блок-схемы. Выберите оформление по ГОСТ или задайте собственные параметры. Здесь можно включить разбиение схемы на листы.",
    advance: "settings-closed",
  },
  {
    id: "export",
    title: "Экспорт",
    text: "Сохраните блок-схему как изображение PNG или SVG. Для дальнейшего редактирования скачайте её в формате draw.io.",
    advance: "export-succeeded",
  },
] as const;

export type StepId = (typeof steps)[number]["id"];
export interface ActiveStep {
  readonly step: StepId;
}
export type StepAction = "next" | "back" | NonNullable<(typeof steps)[number]["advance"]>;

// Событие принадлежит конкретному показу шага, даже после возврата «Назад».
export function transition(
  current: ActiveStep,
  from: ActiveStep,
  action: StepAction,
  origin: "user" | "tour",
) {
  if (current !== from || origin === "tour") return current;
  const index = steps.findIndex((item) => item.id === current.step);
  if (action === "back") return index === 0 ? current : { step: steps[index - 1]!.id };
  if (action !== "next" && steps[index]?.advance !== action) return current;
  const next = steps[index + 1];
  return next ? { step: next.id } : null;
}
