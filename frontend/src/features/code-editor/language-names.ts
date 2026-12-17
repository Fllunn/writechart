import type { EditorLanguage } from "./editor-extensions";

export const languageNames: Readonly<Record<EditorLanguage, string>> = {
  python: "Python",
  pascal: "Pascal",
  cpp: "C++",
  csharp: "C#",
};

/** Расширение файла кода по языку. */
export const codeExtensions: Readonly<Record<EditorLanguage, string>> = {
  python: "py",
  pascal: "pas",
  cpp: "cpp",
  csharp: "cs",
};
