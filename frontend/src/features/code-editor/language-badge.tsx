import cplusplusIcon from "@/assets/languages/cplusplus.svg?no-inline";
import csharpIcon from "@/assets/languages/csharp.svg?no-inline";
import pascalIcon from "@/assets/languages/pascal.svg?no-inline";
import pythonIcon from "@/assets/languages/python.svg?no-inline";

import type { EditorLanguage } from "./editor-extensions";

const badges = {
  python: { label: "Py", src: pythonIcon },
  pascal: { label: "Pas", src: pascalIcon },
  cpp: { label: "C++", src: cplusplusIcon },
  csharp: { label: "C#", src: csharpIcon },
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
