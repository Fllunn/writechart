// Метки-заглушки языков вместо логотипов: единственное место их будущей замены.
import type { EditorLanguage } from "./editor-extensions";

const badges: Readonly<Record<EditorLanguage, string>> = {
  python: "Py",
  pascal: "Pas",
  cpp: "C++",
  csharp: "C#",
};

/**
 * Текст метки — через CSS `content`: он не входит в текст кнопки, поэтому доступное имя
 * «Язык: Python» содержит весь видимый текст (правило axe label-content-name-mismatch).
 */
export function LanguageBadge({ language }: { readonly language: EditorLanguage }) {
  return (
    <span
      aria-hidden="true"
      data-language-badge={badges[language]}
      className="inline-grid h-5 w-7 flex-none place-items-center rounded-[5px] border border-current/40 font-mono text-[10px] leading-none font-semibold tracking-tight before:content-[attr(data-language-badge)]"
    />
  );
}
