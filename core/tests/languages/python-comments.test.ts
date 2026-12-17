import { describe, expect, test } from "vitest";
import { convertPython } from "../../src/languages/python.ts";
import type { Program, Step } from "../../src/structure.ts";
import { parsePython } from "../test-support/parse-python.ts";

async function program(code: string, comments = true): Promise<Program> {
  const result = convertPython(await parsePython(code), { comments });
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
  return result.program;
}

/** Комментарии шагов по порядку обхода: `[вид шага, строка шага, текст]`. */
function commentsOf(steps: readonly Step[]): [string, number, readonly string[]][] {
  return steps.flatMap((step): [string, number, readonly string[]][] => {
    const own: [string, number, readonly string[]][] = step.comment
      ? [[step.kind, step.line, step.comment]]
      : [];
    switch (step.kind) {
      case "if":
        return [...own, ...commentsOf(step.then), ...commentsOf(step.else)];
      case "while":
        return [...own, ...commentsOf(step.body)];
      case "for":
        return [...own, ...commentsOf(step.body), ...commentsOf(step.else)];
      default:
        return own;
    }
  });
}

/** Структура без связанных строк: их привязка выполняется и без параметра `comments`. */
function withoutRelatedLines(value: Program): unknown {
  return JSON.parse(
    JSON.stringify(value, (key, item: unknown) => (key === "relatedLines" ? undefined : item)),
  );
}

const comments = async (code: string) => commentsOf((await program(code)).body);

describe("комментарий в конце строки", () => {
  test("относится к блоку этой строки", async () => {
    expect(await comments("s = 0\ns = s + x  # накапливаем сумму")).toEqual([
      ["process", 2, ["накапливаем сумму"]],
    ]);
  });

  test("несколько инструкций на строке — у первой", async () => {
    expect(await comments("a = 1; b = 2  # начальные значения")).toEqual([
      ["process", 1, ["начальные значения"]],
    ]);
  });

  test("текст без #, одного пробела и пробелов в конце, без математической записи", async () => {
    expect(await comments("x = a ** 2  #  квадрат a, a != 0   ")).toEqual([
      ["process", 1, [" квадрат a, a != 0"]],
    ]);
  });

  test("пустой комментарий пропускается", async () => {
    expect(await comments("x = 1  #")).toEqual([]);
  });
});

describe("комментарии над инструкцией", () => {
  test("две строки над инструкцией — один комментарий", async () => {
    expect(await comments("s = 1\n# выводим\n# результат\nprint(s)")).toEqual([
      ["output", 4, ["выводим", "результат"]],
    ]);
  });

  test("пустая строка разрывает связь", async () => {
    expect(await comments("# заметка\n\nx = 1")).toEqual([]);
  });

  test("другой отступ — не рисуется", async () => {
    expect(await comments("while x:\n    x = x - 1\n    # конец тела\ny = 2")).toEqual([]);
  });

  test("пустая строка-комментарий внутри не разрывает связь и пропускается", async () => {
    expect(await comments("# первая\n#\n# вторая\nx = 1")).toEqual([
      ["process", 4, ["первая", "вторая"]],
    ]);
  });

  test("сначала текст сверху, потом из конца строки", async () => {
    expect(await comments("# сверху\nx = 1  # справа")).toEqual([
      ["process", 2, ["сверху", "справа"]],
    ]);
  });

  test("над первой инструкцией тела", async () => {
    expect(await comments("while x:\n    # уменьшаем\n    x = x - 1")).toEqual([
      ["process", 3, ["уменьшаем"]],
    ]);
  });
});

describe("комментарии у составных инструкций", () => {
  test("if, elif, while — у ромба", async () => {
    const code = [
      "if d < 0:  # корней нет",
      "    print(0)",
      "elif d == 0:  # один корень",
      "    print(1)",
      "while d > 0:  # пока положительно",
      "    d = d - 1",
    ].join("\n");
    expect(await comments(code)).toEqual([
      ["if", 1, ["корней нет"]],
      ["if", 3, ["один корень"]],
      ["while", 5, ["пока положительно"]],
    ]);
  });

  test("for — у шестиугольника", async () => {
    expect(await comments("for i in range(3):  # три раза\n    print(i)")).toEqual([
      ["for", 1, ["три раза"]],
    ]);
  });

  test("def — у подпрограммы", async () => {
    const result = await program("# площадь круга\ndef area(r):\n    return 3.14 * r * r\n");
    expect(result.subprograms?.[0]?.comment).toEqual(["площадь круга"]);
  });

  test("def с декоратором — комментарий над декоратором", async () => {
    const result = await program("# обёрнутая\n@cache\ndef f(x):\n    return x\n");
    expect(result.subprograms?.[0]?.comment).toEqual(["обёрнутая"]);
  });

  test("else, pass, import — не рисуются", async () => {
    const code = [
      "import math  # модуль",
      "if x:",
      "    y = 1",
      "else:  # иначе",
      "    pass  # ничего",
    ].join("\n");
    expect(await comments(code)).toEqual([]);
  });

  test("комментарий над else не уходит в тело else", async () => {
    expect(await comments("if x:\n    y = 1\n# про else\nelse:\n    y = 2")).toEqual([]);
  });

  test("break и continue получают комментарий, но блока у них нет", async () => {
    expect(await comments("while x:\n    break  # выход")).toEqual([["break", 2, ["выход"]]]);
  });

  test("заголовок на нескольких строках", async () => {
    expect(await comments("if (a and\n        b):  # оба\n    print(a)")).toEqual([
      ["if", 1, ["оба"]],
    ]);
  });

  test("однострочный if — комментарий у ромба", async () => {
    expect(await comments("if x: y = 1  # коротко")).toEqual([["if", 1, ["коротко"]]]);
  });

  test("docstring не комментарий", async () => {
    const result = await program('def f():\n    """Описание."""\n    return 1\n');
    expect(result.subprograms?.[0]?.comment).toBeUndefined();
    expect(commentsOf(result.subprograms?.[0]?.body ?? [])).toEqual([]);
  });
});

describe("без параметра comments", () => {
  test("структура совпадает с кодом без комментариев", async () => {
    const withComments = "# начало\nx = 1  # один\nif x:  # проверка\n    print(x)  # вывод\n";
    const plain = "\nx = 1\nif x:\n    print(x)\n";
    expect(withoutRelatedLines(await program(withComments, false))).toEqual(
      withoutRelatedLines(await program(plain, false)),
    );
  });
});
