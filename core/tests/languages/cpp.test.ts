import { expect, test } from "vitest";
import { flowchart } from "../../src/flowchart.ts";
import { convertCpp } from "../../src/languages/cpp.ts";
import { layout } from "../../src/layout/layout.ts";
import { joinText } from "../../src/text.ts";
import { parseCpp } from "../test-support/parse-cpp.ts";

test("WASM-грамматика разбирает пустой main", async () => {
  const root = await parseCpp("int main() {}");
  expect(root.type).toBe("translation_unit");
  expect(root.hasError).toBe(false);
  expect(root.namedChildren[0]?.type).toBe("function_definition");
});

async function program(code: string) {
  const result = convertCpp(await parseCpp(code));
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  expect(result.warnings).toEqual([]);
  return result.program;
}

test("потоки сохраняют порядок операндов, сдвиги остаются вычислениями", async () => {
  const { body } = await program(`int main() {
    int a, b;
    std::cin >> a >> b;
    a += b;
    int doubled = (a << 1) + 1;
    std::cout << "Ответ: " << a << (b << 1);
  }`);
  expect(body).toMatchObject([
    { kind: "process", text: joinText("int a, b") },
    { kind: "input", text: joinText("Ввод a, b") },
    { kind: "process", text: joinText("a += b") },
    { kind: "process", text: joinText("int doubled = (a << 1) + 1") },
    { kind: "output", text: joinText('Вывод "Ответ: ", a, (b << 1)') },
  ]);
});

test("else относится к ближайшему if", async () => {
  const { body } = await program("int main() { if (a) if (b) x = 1; else x = 2; }");
  expect(body).toMatchObject([
    {
      kind: "if",
      condition: joinText("a"),
      then: [{ kind: "if", condition: joinText("b"), else: [{ text: joinText("x = 2") }] }],
      else: [],
    },
  ]);
});

test("оба вида for и переходы во вложенном цикле", async () => {
  const { body } = await program(`int main() {
    while (n > 0) {
      for (int i = 0; i < n; ++i) {
        if (i == 1) continue;
        if (i == 2) break;
      }
      --n;
    }
    for (const int x : values) cout << x;
  }`);
  expect(body).toMatchObject([
    {
      kind: "while",
      line: 2,
      body: [
        {
          kind: "for",
          line: 3,
          text: joinText("int i = 0; i < n; ++i"),
          body: [
            { kind: "if", then: [{ kind: "continue", targetLine: 3 }] },
            { kind: "if", then: [{ kind: "break", targetLine: 3 }] },
          ],
          else: [],
        },
        { kind: "process", text: joinText("--n") },
      ],
    },
    { kind: "for", text: joinText("const int x : values"), body: [{ kind: "output" }] },
  ]);
});

test("ранний return направляется к концу текущей функции", async () => {
  const converted = await program(`int square(int);
int main() {
  if (n < 0) return 1;
  int y = square(n);
}
int square(int x) { return x * x; }
void reset() { return; }`);
  expect(converted).toMatchObject({
    line: 2,
    body: [
      { kind: "if", then: [{ kind: "return", targetLine: 2 }] },
      { kind: "predefined", text: joinText("int y = square(n)") },
    ],
    subprograms: [
      { signature: "int square(int x)", body: [{ kind: "return", targetLine: 6 }] },
      { signature: "void reset()", body: [{ kind: "return", targetLine: 7, text: [] }] },
    ],
  });
  const drawing = layout(converted);
  const end = drawing.shapes.find(({ role }) => role === "end");
  const early = drawing.shapes.find(
    ({ sourceLine, kind }) => sourceLine === 3 && kind === "process",
  );
  expect(end).toBeDefined();
  expect(early).toBeDefined();
  const exit = drawing.lines.find(({ from }) => from === early?.id);
  const incoming = drawing.lines.find(({ to }) => to === end?.id);
  const junction = exit?.points.at(-1);
  if (!junction || !incoming) throw new Error("На чертеже нет линии возврата");
  expect(junction.x).toBe(incoming.points[0]?.x);
  expect(junction.y).toBeGreaterThanOrEqual(incoming.points[0]?.y ?? Infinity);
  expect(junction.y).toBeLessThan(incoming.points.at(-1)?.y ?? 0);
});

test("комментарии относятся к соседнему блоку и включаются по запросу", async () => {
  const root = await parseCpp(`int main() {
  /* Шаг
   * цикла */
  x += 1; // Прибавляем один

  /* отдельная заметка */

  cout << x;
}`);
  const result = convertCpp(root, { comments: true });
  const plain = convertCpp(root);
  expect(result).toMatchObject({
    ok: true,
    program: { body: [{ comment: ["Шаг", "цикла", "Прибавляем один"] }, { kind: "output" }] },
  });
  if (!result.ok || !plain.ok) throw new Error("Проверяемая программа должна преобразоваться");
  expect(result.program.body[1]?.comment).toBeUndefined();
  expect(plain.program.body[0]?.comment).toBeUndefined();
});

test.each([
  ["int square(int x) { return x*x; }", "main"],
  ["int main() {\n  int x = 1\n}", "Строка 2"],
  ["int main() {\n  continue;\n}", "Строка 2: continue вне цикла"],
  ["int main() {" + " ".repeat(50_000) + "}", "Код слишком длинный"],
  ["int main() {" + "if (true) {".repeat(51) + "x++;" + "}".repeat(52), "Слишком глубокая"],
  ["int main() {" + "x++;".repeat(1999) + "}", "Схема слишком большая"],
])("диагностика останавливает генерацию %#", async (code, message) => {
  const result = flowchart(await parseCpp(code), { language: "cpp" });
  expect(result.sheets).toBeNull();
  expect(result.errors[0]?.message).toContain(message);
});

test("неподдерживаемая инструкция даёт одну заглушку, остальная схема строится", async () => {
  const result = convertCpp(
    await parseCpp(`#include <iostream>
using namespace std;
class Example {};
int main() {
  x = 1;
  switch (x) { case 1: break; }
  for (;;) break;
  cout << x;
}`),
  );
  expect(result).toMatchObject({
    ok: true,
    program: {
      body: [
        { kind: "process" },
        { kind: "unsupported" },
        { kind: "unsupported" },
        { kind: "output" },
      ],
    },
    warnings: [{ line: 3 }, { line: 6 }, { line: 7 }],
  });
});

test("конструкции вне учебного подмножества дают заглушки и предупреждения", async () => {
  const result = convertCpp(
    await parseCpp(`#define SQR(x) ((x) * (x))
template <typename T> T twice(T x) { return x + x; }
int main() {
  do { x++; } while (x < 3);
  try { x = 1; } catch (...) { x = 2; }
  goto done;
  cout << x;
}`),
  );
  expect(result).toMatchObject({
    ok: true,
    program: {
      body: [
        { kind: "unsupported", keyword: "do" },
        { kind: "unsupported", keyword: "try" },
        { kind: "unsupported", keyword: "goto" },
        { kind: "output" },
      ],
    },
    warnings: [
      { message: "Строка 1: #define пока не поддерживается" },
      { message: "Строка 2: template пока не поддерживается" },
      { message: "Строка 4: do пока не поддерживается" },
      { message: "Строка 5: try пока не поддерживается" },
      { message: "Строка 6: goto пока не поддерживается" },
    ],
  });
});

test("endl не попадает в блок вывода", async () => {
  const { body } = await program(`int main() {
    cout << x << endl;
    std::cout << "Итог: " << x << std::endl;
    cout << endl;
  }`);
  expect(body).toMatchObject([
    { kind: "output", text: joinText("Вывод x") },
    { kind: "output", text: joinText('Вывод "Итог: ", x') },
    { kind: "output", text: joinText("Вывод") },
  ]);
});

test("вызов функции внутри операнда делает формулу предопределённым процессом", async () => {
  const { body } = await program(`int square(int v) { return v * v; }
int main() {
  y = abs(square(x)) + 1;
  z = abs(x) + 1;
}`);
  expect(body).toMatchObject([
    { kind: "predefined", text: joinText("y = abs(square(x)) + 1") },
    { kind: "process", text: joinText("z = abs(x) + 1") },
  ]);
});
