// Имя скачиваемого файла из названия схемы (спека flowchart-export, «Имя файла из названия схемы»).

export const defaultTitle = "Блок-схема";

const maxLength = 80;

/** Основа имени: запрещённые символы → «-», без точек и пробелов в конце, до 80 символов. */
export function fileBase(title: string): string {
  const trimEnd = (value: string) => value.replace(/[. ]+$/u, "");
  const safe = trimEnd(title.trim().replace(/[\\/:*?"<>|]/gu, "-"));
  return trimEnd(Array.from(safe).slice(0, maxLength).join("")) || defaultTitle;
}

/** Имя с расширением; номер листа добавляет «-лист-N». */
export function fileName(title: string, extension: string, sheet?: number): string {
  const suffix = sheet === undefined ? "" : `-лист-${sheet}`;
  return `${fileBase(title)}${suffix}.${extension}`;
}
