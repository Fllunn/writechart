// Программы-примеры: по одной на сценарий спеки flowchart-generation, где строится схема.
// Их проверяет gost-check, по ним сняты эталонные SVG (src/__snapshots__/).

import { sampleCode } from "../../src/sample-code.ts";
import { randomProgram } from "./random-program.ts";

export const pythonLoopsAndFunctionsExamples = {
  numericFor: "for i in range(6):\n    print(i)\nprint(7)",
  forElse: [
    "for name in names:",
    '    if name != "Маша":',
    "        continue",
    '    print("Нашли")',
    "    break",
    "else:",
    '    print("Не нашли")',
    'print("После")',
  ].join("\n"),
  subprograms: [
    "def inc(x):",
    "    return x + 1",
    "def walk(x):",
    "    if x < 0:",
    "        return",
    "    walk(x - 1)",
    "y = inc(x)",
  ].join("\n"),
};

export const scenarioExamples: Readonly<Record<string, string>> = {
  "empty-program": "",
  "simple-assignment": "s = s + i\n",
  "augmented-assignment": "count += 1\n",
  "function-call": "foo(x)\n",
  "input-number": 'n = int(input("Введите n: "))\n',
  "input-many": "a, b = map(int, input().split())\n",
  "print-text-and-variable": 'print("Сумма:", s)\n',
  "print-f-string": 'print(f"Сумма: {s}")\n',
  "print-variables": "print(a, b)\n",
  "if-without-else": "if x > 0:\n    print(x)\n",
  "if-elif-else": "if a:\n    x = 1\nelif b:\n    x = 2\nelse:\n    x = 3\n",
  "while-simple": "while i <= n:\n    i = i + 1\n",
  "while-nested": "while i < n:\n    j = 0\n    while j < n:\n        j += 1\n    i += 1\n",
  "condition-mod-logic": "if i % 2 == 0 and n != 0:\n    print(i)\n",
  "floor-division": "d = n // 10\n",
  power: "y = x ** (n + 1)\n",
  "comparison-in-assignment": "flag = a == b\n",
  "short-text": "x = 1\n",
  "long-text": 'print("Сумма элементов массива, которые делятся на три без остатка:", s)\n',
  "data-and-long-process":
    "n = int(input())\ns = 0\nvery_long_total_name = count_value + next_count_value\n",
  "straight-sequence": "x = 1\ny = very_long_total_name + next_count_value\n",
  "nested-long-condition":
    "while a:\n    if b:\n        x = 1\n    else:\n        if average_temperature > maximum_allowed_temperature:\n            x = 2\n",
  "starter-example": sampleCode,
  "numeric-for": pythonLoopsAndFunctionsExamples.numericFor,
  "for-else": pythonLoopsAndFunctionsExamples.forElse,
  subprograms: pythonLoopsAndFunctionsExamples.subprograms,
  "unsupported-for": "s = 0\nasync for i in items:\n    print(i)\nprint(s)\n",
  "script-tag": 'print("<script>alert(1)</script>")\n',
  "attribute-escape": 's = "\\"><svg onload=alert(1)>"\n',
  "direction-mark": 'print("ab\u202Ecd")\n',
};

// \u0422\u0438\u043F\u0438\u0447\u043D\u044B\u0435 \u043B\u0430\u0431\u043E\u0440\u0430\u0442\u043E\u0440\u043D\u044B\u0435 (\u043F\u043E \u043F\u0440\u043E\u0441\u044C\u0431\u0435 \u0447\u0435\u043B\u043E\u0432\u0435\u043A\u0430 22.11.2026): \u0447\u0435\u043B\u043E\u0432\u0435\u043A \u0441\u0432\u0435\u0440\u044F\u0435\u0442 \u044D\u0442\u0430\u043B\u043E\u043D\u044B \u0433\u043B\u0430\u0437\u0430\u043C\u0438 \u0441\u043E \u0441\u0432\u043E\u0438\u043C\u0438 \u0441\u0445\u0435\u043C\u0430\u043C\u0438.
export const labExamples: Readonly<Record<string, string>> = {
  "lab-digit-sum": `n = int(input("\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0447\u0438\u0441\u043B\u043E: "))
s = 0
while n > 0:
    s += n % 10
    n //= 10
print("\u0421\u0443\u043C\u043C\u0430 \u0446\u0438\u0444\u0440:", s)
`,
  "lab-gcd": `a, b = map(int, input().split())
while a != b:
    if a > b:
        a -= b
    else:
        b -= a
print(f"\u041D\u041E\u0414 = {a}")
`,
  "lab-quadratic": `import math

a = float(input("a = "))
b = float(input("b = "))
c = float(input("c = "))
d = b ** 2 - 4 * a * c
if d > 0:
    x1 = (-b + math.sqrt(d)) / (2 * a)
    x2 = (-b - math.sqrt(d)) / (2 * a)
    print("x1 =", x1, "x2 =", x2)
elif d == 0:
    x = -b / (2 * a)
    print("x =", x)
else:
    print("\u041A\u043E\u0440\u043D\u0435\u0439 \u043D\u0435\u0442")
`,
};

/** Примеры с комментариями `#`: схемы строятся с параметром `comments` (спека, требования о комментариях). */
export const commentExamples: Readonly<Record<string, string>> = {
  "comment-trailing": [
    "s = 0  # сумма",
    "n = int(input())  # сколько чисел",
    "print(s)  # выводим сумму",
  ].join("\n"),
  "comment-above": ["a = 1", "# выводим", "# результат", "print(a)"].join("\n"),
  "comment-decision": [
    "x = int(input())",
    "if x > 0:  # положительное",
    "    print(x)",
    "else:",
    "    y = -x  # модуль",
    "    print(y)",
    "while x > 0:  # пока есть цифры",
    "    x = x // 10",
  ].join("\n"),
  "comment-for": [
    "s = 0",
    "for i in range(5):  # пять чисел",
    "    x = int(input())  # читаем число",
    "    s = s + x",
    "print(s)",
  ].join("\n"),
  "comment-function": [
    "# площадь круга по радиусу",
    "def area(r):",
    "    return 3.14 * r * r  # формула",
    "",
    "print(area(2))",
  ].join("\n"),
  "comment-long": [
    "x = 1  # это очень длинный комментарий, который должен переноситься по словам, потому что он шире шестидесяти миллиметров",
  ].join("\n"),
  "comment-tall": [
    "a = 1",
    "# первая строка пояснения",
    "# вторая строка",
    "# третья строка",
    "# четвёртая строка",
    "b = 2",
    "c = 3  # короткий",
    "d = 4",
  ].join("\n"),
};

/** Программа ровно из `lines` строк (или чуть короче) от генератора с фиксированным seed. */
function programOfLines(seed: number, lines: number): string {
  for (let statements = lines; statements > 0; statements--) {
    const code = randomProgram(seed, { statements, functions: true });
    if (code.trimEnd().split("\n").length <= lines) return code;
  }
  return "";
}

/** Цикл с телом выше колонки листа и вложенным for. */
const deepLoop = [
  "n = int(input())",
  "s = 0",
  "i = 0",
  "while i < n:",
  ...Array.from({ length: 30 }, (_, k) =>
    k % 10 === 5
      ? "    for j in range(n):\n        s = s + j\n        print(s)"
      : `    s = s + ${k}`,
  ),
  "    i += 1",
  "print(s)",
].join("\n");

// Разбиение на листы (spec «Длинная схема режется на колонки и листы»): эталоны каждого листа.
export const sheetExamples: Readonly<Record<string, string>> = {
  "sheets-40": programOfLines(40, 40),
  "sheets-80": programOfLines(80, 80),
  "sheets-150": programOfLines(150, 150),
  "sheets-wide": labExamples["lab-quadratic"] ?? "",
  "sheets-deep-loop": deepLoop,
};

// Программы C++ (spec «Сквозная генерация C++»): эталон и проверка ГОСТ, как у примеров Python.
export const cppExamples: Readonly<Record<string, string>> = {
  "cpp-sum": `#include <iostream>
int main() {
  int n;
  std::cin >> n;
  int sum = 0;
  for (int i = 0; i < n; ++i) {
    if (i % 2 == 0) sum += i;
  }
  std::cout << sum;
  return 0;
}`,
};
