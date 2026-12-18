import { act, renderHook } from "@testing-library/react";
import { sampleDocuments, starterTemplates } from "@writechart/core/sample-code";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { defaultSettings, type Settings } from "@/features/settings/settings-model";
import { languageOf, useCodeDocuments } from "@/pages/home-page/use-code-documents";
import { useHomePage } from "@/pages/home-page/use-home-page";
import { usePageFlowchart } from "@/pages/home-page/use-page-flowchart";
import { lastWorker, replyReady, stubWorker, textSheet } from "../../support/fake-worker";
import { clearStorageAroundTests } from "../../support/memory-storage";

clearStorageAroundTests();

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

  test("набор ГОСТ не передаёт оформление, C# поддерживает комментарии", () => {
    const settings = { ...defaultSettings, comments: true };
    renderHook(() => usePageFlowchart("csharp", "int x = 1;", settings));
    replyReady();
    expect(request()?.comments).toBe(true);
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
    expect(result.current.errorLine).toBe(3);
    expect(result.current.state).toBe("error");
    expect(result.current.exportable).toBe(false);
  });

  test("состояние построения: обновление, замечания, всё в порядке, нет кода", () => {
    const { result, rerender } = renderHook(
      ({ code }) => usePageFlowchart("python", code, defaultSettings),
      { initialProps: { code: "x = 1" } },
    );
    expect(result.current.state).toBe("updating");
    replyReady();
    lastWorker().reply({
      type: "result",
      sheets: [textSheet("x")],
      warnings: [{ message: "for", line: 1 }],
      errors: [],
    });
    expect(result.current.state).toBe("warning");
    expect(result.current.exportable).toBe(true);
    rerender({ code: "x = 2" });
    expect(result.current.state).toBe("updating");
    lastWorker().reply({ type: "result", sheets: [textSheet("x")], warnings: [], errors: [] });
    expect(result.current.state).toBeNull();
    rerender({ code: "  " });
    expect(result.current.state).toBe("empty");
    expect(result.current.exportable).toBe(false);
  });
});

describe("useHomePage", () => {
  test("пример заменяет текст через поле кода и даёт название схемы", () => {
    const { result } = renderHook(() => useHomePage());
    const replace = vi.fn();
    result.current.code.editorRef.current = {
      replace,
      undo: vi.fn(),
      redo: vi.fn(),
      goToLine: vi.fn(),
    };
    const [template] = starterTemplates;
    if (!template) throw new Error("нет шаблонов");
    act(() => result.current.loadExample({ ...template, label: template.title }));
    expect(replace).toHaveBeenCalledWith(template.code);
    expect(result.current.document).toEqual({ title: template.title, base: template.code });
    act(() => result.current.clearCode());
    expect(replace).toHaveBeenLastCalledWith("");
    expect(result.current.document).toEqual({ title: "Блок-схема", base: "" });
  });

  test("смена языка снимает выделение и переключает схему", () => {
    const { result } = renderHook(() => useHomePage());
    act(() => result.current.changeLanguage("pascal"));
    expect(result.current.code.language).toBe("pascal");
    expect(result.current.selection.selection).toBeUndefined();
    expect(result.current.selection.active).toBeUndefined();
    expect(lastWorker().init?.language).toBe("pascal");
  });
});
