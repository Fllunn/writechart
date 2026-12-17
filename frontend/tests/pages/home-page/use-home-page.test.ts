import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { sampleDocuments, starterTemplates } from "@/features/flowchart/sample-code";
import { defaultSettings, type Settings } from "@/features/settings/settings-model";
import { languageOf, useCodeDocuments } from "@/pages/home-page/use-code-documents";
import { useHomePage } from "@/pages/home-page/use-home-page";
import { usePageFlowchart } from "@/pages/home-page/use-page-flowchart";
import { lastWorker, replyReady, stubWorker } from "../../support/fake-worker";

beforeEach(() => {
  stubWorker();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const custom: Settings["appearance"] = {
  preset: "custom",
  custom: { arrows: "all", branchLabels: "signs", startLabel: "Пуск", endLabel: "Стоп" },
};

describe("useCodeDocuments", () => {
  test("незнакомый язык из списка — Python", () => {
    expect(languageOf("pascal")).toBe("pascal");
    expect(languageOf("cobol")).toBe("python");
  });

  test("правка меняет текст только активного языка", () => {
    const { result } = renderHook(() => useCodeDocuments());
    expect(result.current.code).toBe(sampleDocuments.python);
    act(() => result.current.changeCode("x = 1"));
    act(() => result.current.selectLanguage("cpp"));
    expect(result.current.language).toBe("cpp");
    expect(result.current.code).toBe(sampleDocuments.cpp);
    act(() => result.current.selectLanguage("python"));
    expect(result.current.code).toBe("x = 1");
  });
});

describe("usePageFlowchart", () => {
  const request = () => lastWorker().requests.at(-1);

  test("настройки становятся параметрами схемы", () => {
    const settings = { ...defaultSettings, comments: true, splitSheets: false, appearance: custom };
    renderHook(() => usePageFlowchart("python", "x = 1", settings));
    replyReady();
    expect(request()).toMatchObject({
      code: "x = 1",
      comments: true,
      splitSheets: false,
      appearance: custom.custom,
    });
  });

  test("набор ГОСТ не передаёт оформление, C# — без комментариев", () => {
    const settings = { ...defaultSettings, comments: true };
    renderHook(() => usePageFlowchart("csharp", "int x = 1;", settings));
    replyReady();
    expect(request()?.comments).toBe(false);
    expect(request()).not.toHaveProperty("appearance");
  });

  test("строки ошибок — номера строк из ошибок с номером", () => {
    const { result } = renderHook(() => usePageFlowchart("python", "x = (", defaultSettings));
    replyReady();
    lastWorker().reply({
      type: "result",
      sheets: null,
      warnings: [],
      errors: [{ message: "a", line: 3 }, { message: "b" }, { message: "c", line: 3 }],
    });
    expect([...result.current.errorLines]).toEqual([3]);
  });
});

describe("useHomePage", () => {
  test("шаблон заменяет текст через поле кода, незнакомый — ничего", () => {
    const { result } = renderHook(() => useHomePage(defaultSettings));
    const replace = vi.fn();
    result.current.editorRef.current = { replace };
    const [template] = starterTemplates;
    if (!template) throw new Error("нет шаблонов");
    act(() => result.current.loadTemplate("нет такого"));
    expect(replace).not.toHaveBeenCalled();
    act(() => result.current.loadTemplate(template.id));
    expect(replace).toHaveBeenCalledWith(template.code);
  });

  test("смена языка снимает выделение и переключает схему", () => {
    const { result } = renderHook(() => useHomePage(defaultSettings));
    act(() => result.current.changeLanguage("pascal"));
    expect(result.current.language).toBe("pascal");
    expect(result.current.editor.selection).toBeUndefined();
    expect(lastWorker().init?.language).toBe("pascal");
  });
});
