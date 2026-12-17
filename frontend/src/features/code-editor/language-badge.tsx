import type { EditorLanguage } from "./editor-extensions";

const badges = {
  python: { label: "Py", src: "/languages/python.svg" },
  pascal: { label: "Pas", src: "/languages/pascal.svg" },
  cpp: { label: "C++", src: "/languages/cplusplus.svg" },
  csharp: { label: "C#", src: "/languages/csharp.svg" },
} satisfies Record<EditorLanguage, { label: string; src: string }>;

export function LanguageBadge({ language }: { readonly language: EditorLanguage }) {
  return (
    <img
      src={badges[language].src}
      data-language-badge={badges[language].label}
      aria-hidden="true"
      alt=""
      draggable={false}
      className="size-5 flex-none object-contain"
    />
  );
}
