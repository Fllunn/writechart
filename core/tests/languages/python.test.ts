import { describe, expect, test } from "vitest";
import { flowchart } from "../../src/flowchart.ts";
import { convertPython } from "../../src/languages/python.ts";
import type { Step } from "../../src/structure.ts";
import { parsePython } from "../test-support/parse-python.ts";
import { plainText } from "../test-support/plain-text.ts";

async function convert(code: string) {
  return convertPython(await parsePython(code));
}

async function body(code: string): Promise<readonly Step[]> {
  const result = await convert(code);
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
  return result.program.body;
}

/** Шаги без строк кода, текст одной строкой — так проще сравнивать. */
function outline(steps: readonly Step[]): unknown[] {
  return steps.map((step) => {
    switch (step.kind) {
      case "process":
      case "predefined":
      case "input":
      case "output":
        return { [step.kind]: plainText(step.text) };
      case "if":
        return {
          if: plainText(step.condition),
          then: outline(step.then),
          else: outline(step.else),
        };
      case "while":
        return { while: plainText(step.condition), body: outline(step.body) };
      case "for":
        return { for: plainText(step.text), body: outline(step.body), else: outline(step.else) };
      case "break":
      case "continue":
        return { [step.kind]: step.targetLine };
      case "return":
        return { return: plainText(step.text), targetLine: step.targetLine };
      case "unsupported":
        return { unsupported: step.firstLine };
    }
  });
}

const steps = async (code: string) => outline(await body(code));

describe("пустая программа", () => {
  test.each(["", "\n\n   \n"])("код %j — нет шагов", async (code) => {
    expect(await steps(code)).toEqual([]);
  });
});

describe("процесс", () => {
  test("простое присваивание", async () => {
    expect(await steps("s = s + i")).toEqual([{ process: "s = s + i" }]);
  });

  test.each([
    ["count += 1", "count = count + 1"],
    ["x -= a - b", "x = x - (a - b)"],
    ["x *= 2", "x = x · 2"],
    ["x /= 2", "x = x / 2"],
    ["x //= 10", "x = ⌊x / 10⌋"],
    ["q //= d * s", "q = ⌊q / (d · s)⌋"],
    ["x %= 3", "x = x mod 3"],
    ["x **= 2", "x = x^{2}"],
    ["s += i ** 2", "s = s + i^{2}"],
    ["x += a * b", "x = x + a · b"],
    ["x *= a + b", "x = x · (a + b)"],
  ])("составное %s → %s", async (code, text) => {
    expect(await steps(code)).toEqual([{ process: text }]);
  });

  test("простой вызов функции", async () => {
    expect(await steps("foo(x)")).toEqual([{ predefined: "foo(x)" }]);
  });

  test("строка кода у шага", async () => {
    const [step] = await body("\n\nx = 1");
    expect(step?.line).toBe(3);
  });
});

describe("ввод", () => {
  test("ввод числа", async () => {
    expect(await steps('n = int(input("Введите n: "))')).toEqual([{ input: "Ввод n" }]);
  });

  test("ввод нескольких переменных", async () => {
    expect(await steps("a, b = map(int, input().split())")).toEqual([{ input: "Ввод a, b" }]);
  });

  test("цепочка присваиваний при вводе сохраняет все переменные", async () => {
    expect(await steps('first = second = input("Подсказка")')).toEqual([
      { input: "Ввод first, second" },
    ]);
  });
});

describe("вывод", () => {
  test("текст и переменная", async () => {
    expect(await steps('print("Сумма:", s)')).toEqual([{ output: "Вывод: «Сумма:», s" }]);
  });

  test("f-строка", async () => {
    expect(await steps('print(f"Сумма: {s}")')).toEqual([{ output: "Вывод: «Сумма: », s" }]);
  });

  test("только переменные", async () => {
    expect(await steps("print(a, b)")).toEqual([{ output: "Вывод: a, b" }]);
  });

  test("именованные аргументы не показываются", async () => {
    expect(await steps('print(a, sep="", end="\n")')).toEqual([{ output: "Вывод: a" }]);
  });
});

describe("ветвление", () => {
  test("if без else", async () => {
    expect(await steps("if x > 0:\n    print(x)")).toEqual([
      { if: "x > 0", then: [{ output: "Вывод: x" }], else: [] },
    ]);
  });

  test("if, elif, else — elif вложен в ветку «нет»", async () => {
    const code = "if a:\n    x = 1\nelif b:\n    x = 2\nelse:\n    x = 3";
    expect(await steps(code)).toEqual([
      {
        if: "a",
        then: [{ process: "x = 1" }],
        else: [{ if: "b", then: [{ process: "x = 2" }], else: [{ process: "x = 3" }] }],
      },
    ]);
  });

  test("elif получает свою строку кода", async () => {
    const [step] = await body("if a:\n    x = 1\nelif b:\n    x = 2");
    expect(step?.kind === "if" && step.else[0]?.line).toBe(3);
  });
});

describe("цикл", () => {
  test("простой цикл", async () => {
    expect(await steps("while i <= n:\n    i = i + 1")).toEqual([
      { while: "i ≤ n", body: [{ process: "i = i + 1" }] },
    ]);
  });

  test("вложенный цикл", async () => {
    const code = "while i < n:\n    while j < n:\n        j += 1\n    i += 1";
    expect(await steps(code)).toEqual([
      {
        while: "i < n",
        body: [{ while: "j < n", body: [{ process: "j = j + 1" }] }, { process: "i = i + 1" }],
      },
    ]);
  });
});

describe("цикл for", () => {
  test("сохраняет тело цикла и соседние шаги", async () => {
    const result = await convert("s = 0\nfor i in range(n):\n    print(i)\nprint(s)");
    if (!result.ok) throw new Error("ошибка");
    expect(outline(result.program.body)).toEqual([
      { process: "s = 0" },
      { for: "i от 0 до n − 1", body: [{ output: "Вывод: i" }], else: [] },
      { output: "Вывод: s" },
    ]);
  });

  test("сохраняет распаковку, выражение, тело и else", async () => {
    const [step] = await body(
      "for key, value in settings.items():\n    print(key)\nelse:\n    print(0)",
    );
    expect(step).toMatchObject({
      kind: "for",
      target: "key, value",
      iterable: "settings.items()",
    });
    if (step?.kind !== "for") throw new Error("ожидается for");
    expect(outline([step])).toEqual([
      {
        for: "key, value in settings.items()",
        body: [{ output: "Вывод: key" }],
        else: [{ output: "Вывод: 0" }],
      },
    ]);
  });

  test.each([
    ["a", "i in a"],
    ["range(6)", "i от 0 до 5"],
    ["((range)(6))", "i от 0 до 5"],
    ["range(2, 8, 1)", "i от 2 до 7, шаг 1"],
    ["range(2, 8, 2)", "i от 2 до 6, шаг 2"],
    ["range(6, -1, -2)", "i от 6 до 0, шаг −2"],
    ["range(10, 0, -3)", "i от 10 до 1, шаг −3"],
    ["range((-0x3), +2, 0b10)", "i от −3 до 1, шаг 2"],
    [
      "range(9_007_199_254_740_993, 9_007_199_254_740_996, 2)",
      "i от 9007199254740993 до 9007199254740995, шаг 2",
    ],
    ["range(0)", "i от 0 до −1"],
    ["range(1)", "i от 0 до 0"],
    ["range(2, 8, -2)", "i in range(2, 8, -2)"],
    ["range(2, 8, 0)", "i in range(2, 8, 0)"],
    ["range(n)", "i от 0 до n − 1"],
    ["range(a, b)", "i от a до b − 1"],
    ["range(2, n + 1)", "i от 2 до n"],
    ["range(n - 1)", "i от 0 до n − 2"],
    ["range(n + 3)", "i от 0 до n + 2"],
    ["range(n - -1)", "i от 0 до n"],
    ["range(-2, n)", "i от −2 до n − 1"],
    ["range(a - b)", "i от 0 до (a - b) − 1"],
    ["range(a, b & mask)", "i от a до (b & mask) − 1"],
    ["range(*bounds)", "i in range(*bounds)"],
    ["range(stop=n)", "i in range(stop=n)"],
    ["range(i for i in items)", "i in range(i for i in items)"],
    ["sequence.range(6)", "i in sequence.range(6)"],
  ])("%s → %s", async (iterable, heading) => {
    expect(await steps(`for i in ${iterable}:\n    pass`)).toEqual([
      { for: heading, body: [], else: [] },
    ]);
  });

  test("сохраняет вызов при переопределении range", async () => {
    expect(
      await steps("from helpers import values as range\nfor i in range(6):\n    pass"),
    ).toEqual([{ for: "i in range(6)", body: [], else: [] }]);
  });
});

describe("подпрограммы и переходы", () => {
  test("сохраняет отдельные тела и привязывает возвраты к своим функциям", async () => {
    const result = await convert(
      [
        "s = 0",
        "def outer(a):",
        "    def inner(b):",
        "        return b + 1",
        "    if a:",
        "        return",
        "    return a + 1",
        "y = outer(s)",
      ].join("\n"),
    );
    if (!result.ok) throw new Error("ожидается результат разбора");
    expect(outline(result.program.body)).toEqual([
      { process: "s = 0" },
      { predefined: "y = outer(s)" },
    ]);
    expect(
      result.program.subprograms?.map((part) => ({
        ...part,
        body: outline(part.body),
      })),
    ).toEqual([
      {
        line: 2,
        signature: "outer(a)",
        body: [
          { if: "a", then: [{ return: "", targetLine: 2 }], else: [] },
          { return: "a + 1", targetLine: 2 },
        ],
      },
      { line: 3, signature: "inner(b)", body: [{ return: "b + 1", targetLine: 3 }] },
    ]);
    expect(result.warnings).toEqual([]);
  });

  test("выделяет тело функции с декоратором", async () => {
    const result = await convert("@decorate\ndef inc(x=1):\n    return x + 1");
    if (!result.ok) throw new Error("ожидается результат разбора");
    expect(result.program.body).toEqual([]);
    expect(result.program.subprograms).toMatchObject([{ line: 2, signature: "inc(x=1)" }]);
    expect(result.warnings).toEqual([]);
  });

  test("привязывает переходы к ближайшему циклу, в том числе из else внутреннего цикла", async () => {
    const code = [
      "while ready:",
      "    for item in items:",
      "        if item:",
      "            break",
      "        continue",
      "    else:",
      "        break",
      "    continue",
    ].join("\n");
    expect(await steps(code)).toEqual([
      {
        while: "ready",
        body: [
          {
            for: "item in items",
            body: [{ if: "item", then: [{ break: 2 }], else: [] }, { continue: 2 }],
            else: [{ break: 1 }],
          },
          { continue: 1 },
        ],
      },
    ]);
  });

  test("для допустимых break и continue строится SVG без предупреждений", async () => {
    const root = await parsePython("while ready:\n    if done:\n        break\n    continue");
    const result = flowchart(root);
    expect(result.sheets?.[0]?.svg).toContain("<svg");
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  test.each([
    ["break", 1, "break вне цикла"],
    ["\ncontinue", 2, "continue вне цикла"],
    ["x = 1\nreturn x", 2, "return вне функции"],
    ["while ready:\n    def inner():\n        break", 3, "break вне цикла"],
    [
      "def outer():\n    while ready:\n        def inner():\n            continue",
      4,
      "continue вне цикла",
    ],
    ["for x in xs:\n    pass\nelse:\n    break", 4, "break вне цикла"],
    ["def outer():\n    class Inner:\n        return", 3, "return вне функции"],
    ["with lock:\n    continue", 2, "continue вне цикла"],
  ])("%j → построчная ошибка без SVG", async (code, line, message) => {
    const result = flowchart(await parsePython(code));
    expect(result).toEqual({
      sheets: null,
      warnings: [],
      errors: [{ line, message: `Строка ${line}: ${message}` }],
    });
  });
});

describe("неподдерживаемые конструкции", () => {
  test.each([
    ["class A:\n    pass", "class"],
    ["try:\n    x = 1\nexcept E:\n    x = 2", "try"],
    ["with open(f) as g:\n    x = 1", "with"],
    ["match x:\n    case 1 if flag:\n        y = 1", "match"],
    ["while a:\n    x = 1\nelse:\n    x = 2", "while … else"],
    ["async def f():\n    return 1", "async def"],
    ["async for item in items:\n    x = 1", "async for"],
  ])("%j → предупреждение про %s", async (code, keyword) => {
    const result = await convert(code);
    if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
    expect(result.warnings.map((w) => w.message)).toContain(
      `Строка 1: ${keyword} пока не поддерживается`,
    );
  });

  test("async def — заглушка без отдельной схемы подпрограммы", async () => {
    const result = await convert("async def load():\n    return 1\nx = 2");
    if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
    expect(result.program.subprograms).toBeUndefined();
    expect(outline(result.program.body)[0]).toMatchObject({
      unsupported: "async def load():",
    });
  });
});

describe("вызовы функций", () => {
  test.each([
    ["def inc(x):\n    return x + 1\ny = inc(x)", "y = inc(x)"],
    ["from helpers import load as read\ny = read(x)", "y = read(x)"],
    ["obj.method(x)", "obj.method(x)"],
    ["y = foo(x)", "y = foo(x)"],
    ["def len(items):\n    return 0\nn = len(items)", "n = len(items)"],
  ])("%j рисуется предопределённым процессом", async (code, text) => {
    expect(await body(code)).toMatchObject([
      { kind: "predefined", text: [{ kind: "text", text }] },
    ]);
  });

  test("встроенные вызовы сохраняют обычные блоки процесса и данных", async () => {
    expect(
      await steps('n = len(items)\nx = int(text)\nvalue = int(input("Число: "))\nprint(value)'),
    ).toEqual([
      { process: "n = len(items)" },
      { process: "x = int(text)" },
      { input: "Ввод value" },
      { output: "Вывод: value" },
    ]);
  });

  test.each([
    ["import math", "y = 1 + math.sqrt(x)", "y = 1 + √x"],
    ["import math as m", "y = m.sin(x) + m.cos(x)", "y = sin(x) + cos(x)"],
    ["from math import sqrt as root", "y = root(x)", "y = √x"],
    ["from math import sqrt", "y = sqrt(x)", "y = √x"],
  ])(
    "формула с математической функцией при %s занимает один блок",
    async (imports, formula, expected) => {
      expect(await steps(imports + "\n" + formula)).toEqual([{ process: expected }]);
    },
  );

  test.each([
    ["import math\nprint(math.sqrt(5))", { output: "Вывод: √5" }],
    [
      "from math import sqrt as root\nif root(x) > 3:\n    pass",
      { if: "√x > 3", then: [], else: [] },
    ],
    ["if f(input()) > 0:\n    pass", { if: "f(input()) > 0", then: [], else: [] }],
    ["while ready() and check(x):\n    pass", { while: "ready() И check(x)", body: [] }],
    [
      "if left() < middle() < right():\n    pass",
      { if: "left() < middle() < right()", then: [], else: [] },
    ],
    ["y = 1 + f(x)", { predefined: "y = 1 + f(x)" }],
    ["y = f(x) + 1", { predefined: "y = f(x) + 1" }],
    ["y += f(x)", { predefined: "y = y + f(x)" }],
    ["y = f(g(x))", { predefined: "y = f(g(x))" }],
    ["import math\ny = math.sqrt(f(x))", { predefined: "y = √(f(x))" }],
    ["y = len(f(x))", { predefined: "y = len(f(x))" }],
    ["y = print(f(x))", { output: "Вывод: y = print(f(x))" }],
    ["print(transform(read_value(x)))", { output: "Вывод: transform(read_value(x))" }],
    ["print(input())", { output: "Вывод: input()" }],
    ["y = f(input())", { input: "Ввод: y = f(input())" }],
    ["y = f(int(input()))", { input: "Ввод: y = f(int(input()))" }],
    ['y = f(input("Имя: "))', { input: "Ввод: y = f(input())" }],
    ["y = f(input(prompt()))", { input: "Ввод: y = f(input()) | Приглашение: prompt()" }],
    ["x += f(input())", { input: "Ввод: x = x + f(input())" }],
    ["name = input(prompt())", { input: "Ввод name | Приглашение: prompt()" }],
    ["n = int(input(prompt()))", { input: "Ввод n | Приглашение: prompt()" }],
    ["input(prompt())", { input: "Ввод | Приглашение: prompt()" }],
  ] as const)("%s занимает один блок", async (code, expected) => {
    expect(await steps(code)).toEqual([expected]);
  });

  test("возврат содержит вызов целиком", async () => {
    const result = await convert("def outer(x):\n    return f(x)");
    if (!result.ok) throw new Error("ожидается разбор подпрограммы");
    expect(outline(result.program.subprograms?.[0]?.body ?? [])).toEqual([
      { return: "f(x)", targetLine: 1 },
    ]);
  });

  test.each([
    ["def sqrt(x):\n    return x\nfrom math import sqrt\ny = sqrt(x)", { process: "y = √x" }],
    ["def math():\n    return 0\nimport math\ny = math.sqrt(x)", { process: "y = √x" }],
    [
      "from math import sqrt\ndef sqrt(x):\n    return x\ny = sqrt(x)",
      { predefined: "y = sqrt(x)" },
    ],
    ["n = len(items)\ndef len(items):\n    return 0", { process: "n = len(items)" }],
    ["from math import sqrt\nfrom helpers import *\ny = sqrt(x)", { predefined: "y = sqrt(x)" }],
    ["from math import sqrt\nsqrt = sqrt(4)", { process: "sqrt = √4" }],
  ] as const)("тип блока решает последняя привязка имени до вызова: %j", async (code, expected) => {
    expect((await steps(code)).at(-1)).toEqual(expected);
  });

  test("в функции имя с присваиванием локально и до него, а вызов из функции видит последнюю привязку", async () => {
    const local = await convert("def f(items):\n    n = len(items)\n    len = 0");
    if (!local.ok) throw new Error("ожидается разбор подпрограммы");
    expect(outline(local.program.subprograms?.[0]?.body ?? [])[0]).toEqual({
      predefined: "n = len(items)",
    });
    const late = await convert(
      "def f(x):\n    y = sqrt(x)\ndef sqrt(x):\n    return x\nfrom math import sqrt",
    );
    if (!late.ok) throw new Error("ожидается разбор подпрограммы");
    expect(outline(late.program.subprograms?.[0]?.body ?? [])).toEqual([{ process: "y = √x" }]);
  });

  test("импорт из builtins сохраняет тип блока, а параметр функции переопределяет встроенное имя", async () => {
    expect(
      await steps(
        "import builtins as py\nfrom builtins import print as show\nn = py.len(items)\nshow(n)",
      ),
    ).toEqual([{ process: "n = py.len(items)" }, { output: "Вывод: n" }]);
    const result = await convert("def f(len):\n    n = len(items)");
    if (!result.ok) throw new Error("ожидается разбор подпрограммы");
    expect(outline(result.program.subprograms?.[0]?.body ?? [])).toEqual([
      { predefined: "n = len(items)" },
    ]);
  });
});

describe("не шаги алгоритма", () => {
  test("import, from … import, комментарии и pass не рисуются и не дают предупреждений", async () => {
    const result = await convert(
      "import math\nfrom os import path\n# комментарий\npass\nx = 1  # ещё\n",
    );
    if (!result.ok) throw new Error("ошибка");
    expect(outline(result.program.body)).toEqual([{ process: "x = 1" }]);
    expect(result.warnings).toEqual([]);
  });
});

describe("ошибки разбора", () => {
  const errors = async (code: string) => {
    const result = await convert(code);
    if (result.ok) throw new Error("ждали ошибку");
    return result.errors.map((e) => e.message);
  };

  test("забыто двоеточие после if в строке 4", async () => {
    expect(await errors("n = 1\ns = 0\ni = 1\nif x > 0\n    print(x)\n")).toEqual([
      "Строка 4: не хватает «:»",
    ]);
  });

  test.each([
    ["while i <= n\n    i = i + 1", "Строка 1: не хватает «:»"],
    ["if a:\n    x = 1\nelse\n    x = 2", "Строка 3: не хватает «:»"],
    ["def f()\n    pass", "Строка 1: не хватает «:»"],
  ])("двоеточие: %j", async (code, message) => {
    expect(await errors(code)).toEqual([message]);
  });

  test("без двоеточия у while перед вложенным if — строка while, а не if", async () => {
    const code =
      "n = 1\ns = 0\ni = 1\nwhile i <= n\n    if i % 2 == 0:\n        s += i\n    i += 1\n";
    expect(await errors(code)).toEqual(["Строка 4: не хватает «:»"]);
  });

  test("заголовок на нескольких строках в скобках — не ошибка двоеточия", async () => {
    expect((await convert("if (a and\n        b):\n    x = 1\n")).ok).toBe(true);
  });

  test("двоеточие называется и при другой ошибке ниже", async () => {
    expect(await errors("while i <= n\n    i += 1\nx = (1 +\n")).toContain(
      "Строка 1: не хватает «:»",
    );
  });

  test("незакрытая скобка — ошибка с номером строки", async () => {
    const messages = await errors("x = 1\ny = (1 + 2\nz = 3\n");
    expect(messages.length).toBeGreaterThan(0);
    expect(messages[0]).toMatch(/^Строка \d+: /);
  });

  test("при ошибке схемы нет", async () => {
    const result = await convert("if x > 0\n    print(x)");
    expect(result.ok).toBe(false);
    expect("program" in result).toBe(false);
  });

  test.each([
    ["if True:", 1],
    ["while x:\n    # ещё нет команды", 1],
    ["if x:\n    pass\nelse:", 3],
  ])("находит пустое тело в %j", async (code, line) => {
    expect(await errors(code)).toEqual([`Строка ${line}: ожидается команда с отступом`]);
  });
});

describe("лимиты", () => {
  test("код длиннее 50 000 символов", async () => {
    const code = "x = 1\n".repeat(8400);
    expect(code.length).toBeGreaterThan(50_000);
    const result = await convert(code);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors[0]?.message).toMatch(/^Код слишком длинный/);
  });

  const nested = (levels: number) =>
    Array.from({ length: levels }, (_, i) => `${"    ".repeat(i)}if x${i}:`).join("\n") +
    `\n${"    ".repeat(levels)}y = 1`;

  test("60 вложенных if — ошибка о глубокой вложенности", async () => {
    const result = await convert(nested(60));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors[0]?.message).toMatch(/вложенность/);
  });

  test("50 вложенных if — схема строится", async () => {
    expect((await convert(nested(50))).ok).toBe(true);
  });

  test("больше 2000 блоков", async () => {
    const result = await convert("x = 1\n".repeat(2000));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors[0]?.message).toMatch(/больше 2000 блоков/);
  });

  test("ромб elif входит в тот же лимит, что остальные блоки", async () => {
    const condition = "if x:\n    pass\nelif y:\n    pass";
    expect((await convert("x = 1\n".repeat(1996) + condition)).ok).toBe(true);
    expect(await convert("x = 1\n".repeat(1997) + condition)).toMatchObject({
      ok: false,
      errors: [{ message: expect.stringContaining("больше 2000 блоков") }],
    });
  });

  test("1998 шагов и «Начало», «Конец» — ровно 2000 блоков, схема строится", async () => {
    expect((await convert("x = 1\n".repeat(1998))).ok).toBe(true);
  });

  test("break, continue и return без значения не входят в лимит, return со значением входит", async () => {
    // Терминаторы подпрограммы, ромбы while и if, 1994 шага, «Начало» и «Конец» — 2000 блоков.
    const program = (exit: string) =>
      "def f():\n    while x:\n        if a:\n            continue\n        break\n" +
      `    ${exit}\n` +
      "x = 1\n".repeat(1994);
    expect((await convert(program("return"))).ok).toBe(true);
    expect(await convert(program("return 1"))).toMatchObject({
      ok: false,
      errors: [{ message: expect.stringContaining("больше 2000 блоков") }],
    });
  });
});
