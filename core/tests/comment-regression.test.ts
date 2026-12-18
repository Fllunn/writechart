import { expect, test } from "vitest";
import { prepareFlowchart, renderFlowchart } from "../src/flowchart.ts";
import { parseCSharp } from "./test-support/parse-csharp.ts";
import { parsePython } from "./test-support/parse-python.ts";
import { parseCpp } from "./test-support/parse-cpp.ts";
import { parsePascal } from "./test-support/parse-pascal.ts";
import { gostCheck } from "../src/gost/gost-check.ts";

test("C# — комментарии Main и вспомогательных функций у начала каждой схемы", async () => {
  const root = await parseCSharp(`class Example {
  // Вход
  static void Main() {
    Console.WriteLine(Square(2));
  }
  // Квадрат
  static int Square(int x) => x*x;
}`);
  for (const comments of [true, false]) {
    const prepared = prepareFlowchart(root, { language: "csharp", comments });
    expect(prepared.errors).toEqual([]);
    const drawing = prepared.pages?.[0]?.drawing;
    const starts = drawing?.shapes.filter((s) => s.role === "start");
    expect(drawing?.comments.map((c) => c.target)).toEqual(
      comments ? starts?.map((s) => s.id) : [],
    );
    const svg = renderFlowchart(prepared).sheets?.[0]?.svg;
    for (const text of ["Вход", "Квадрат"]) expect(svg?.includes(text)).toBe(comments);
  }
});

const parsers = { python: parsePython, cpp: parseCpp, csharp: parseCSharp, pascal: parsePascal };
const cases = {
  python: `match x: # Выбор
    case 1: # Первый
        print(1)
    # Второй
    case 2:
        print(2)`,
  cpp: `int main(){
int x=1;
switch(x){ // Выбор
case 1: // Первый
 x++; break;
// Второй
case 2:
 x--; break;
}
}`,
  csharp: `int x=1;
switch(x){ // Выбор
case 1: // Первый
 x++; break;
// Второй
case 2:
 x--; break;
}`,
  pascal: `program Example;
var x: integer;
begin
case x of { Выбор }
1: { Первый }
 writeln(1);
{ Второй }
2:
 writeln(2);
end;
end.`,
};

test.each(Object.keys(cases) as (keyof typeof cases)[])(
  "%s — комментарии ветвей выбора у своих ромбов",
  async (language) => {
    const code = cases[language];
    const root = await parsers[language](code);
    for (const comments of [true, false]) {
      const prepared = prepareFlowchart(root, { language, comments });
      expect(prepared.errors).toEqual([]);
      expect(prepared.warnings).toEqual([]);
      const drawing = prepared.pages?.[0]?.drawing;
      if (!drawing) throw new Error("Нет схемы");
      const decisions = drawing.shapes.filter((s) => s.kind === "decision");
      expect(drawing.comments.map((c) => c.target)).toEqual(
        comments ? decisions.map((s) => s.id) : [],
      );
      expect(decisions[1]?.relatedLines).toContain(
        code.split("\n").findIndex((s) => s.includes("Второй")) + 1,
      );
      expect(gostCheck(drawing)).toEqual([]);
      const svg = renderFlowchart(prepared).sheets?.[0]?.svg;
      for (const text of ["Выбор", "Первый", "Второй"])
        expect(svg?.split(text).length).toBe(comments ? 2 : 1);
    }
  },
);
