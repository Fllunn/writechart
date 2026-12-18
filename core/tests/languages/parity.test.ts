import { gostCheck } from "../../src/gost/gost-check.ts";
import { prepareFlowchart } from "../../src/flowchart.ts";
import { parsePython } from "../test-support/parse-python.ts";
import { parsePascal } from "../test-support/parse-pascal.ts";
import { expect, test } from "vitest";
import { flowchart } from "../../src/flowchart.ts";
import { parseCSharp } from "../test-support/parse-csharp.ts";
import { parseCpp } from "../test-support/parse-cpp.ts";

test.each(["cpp", "csharp"] as const)("%s: выбор и цикл с постусловием", async (language) => {
  const body =
    "int i=0; do { i++; } while(i<3); switch(i){case 3: i=4; break; default: i=0; break;}";
  const root =
    language === "cpp" ? await parseCpp("int main(){" + body + "}") : await parseCSharp(body);
  const result = flowchart(root, { language });
  expect(result.errors).toEqual([]);
  expect(result.warnings).toEqual([]);
  expect(result.sheets?.[0]?.svg).toMatch(/i\s*=\s*4/u);
});
test("C#: точка входа с аргументами, цикл и метод", async () => {
  const root = await parseCSharp(`class Program {
static void Main(string[] args) {
// Счёт
for(int i=1;i<=10;i++) {
int a=Square(i);
Console.WriteLine(a);
}
}
static int Square(int x){return x*x;}
}`);
  const result = flowchart(root, { language: "csharp", comments: true });
  expect(result.errors).toEqual([]);
  expect(result.warnings).toEqual([]);
  expect(result.sheets?.[0]?.svg).toContain("Счёт");
});

test("Python: match с константами и ветвью по умолчанию", async () => {
  const root = await parsePython(`match n:
    case 1:
        print(1)
    case 2:
        print(2)
    case _:
        print(0)`);
  const result = flowchart(root);
  expect(result.errors).toEqual([]);
  expect(result.warnings).toEqual([]);
  expect(result.sheets?.[0]?.svg).toContain("n = 2");
});

test("Pascal: выход из цикла и переход к следующей итерации", async () => {
  const root = await parsePascal(
    "program P; var i:integer; begin for i:=1 to 10 do begin if i=2 then continue; if i=5 then break; writeln(i); end; end.",
  );
  const result = flowchart(root, { language: "pascal" });
  expect(result.errors).toEqual([]);
  expect(result.warnings).toEqual([]);
  expect(result.sheets?.[0]?.svg).not.toMatch(/break|continue/iu);
});

test.each([
  "int n=2; if(n<0)return; Console.WriteLine(n);",
  "int i=0; do { i++; if(i==2)continue; if(i>4)break; }while(i<10);",
  "int[] a = {1,2,3}; foreach(int x in a) Console.WriteLine(x);",
  "int Square(int x)=>x*x; Console.WriteLine(Square(3));",
  "int[] a = new int[3]; for(int i=0;i<a.Length;i++) a[i]=int.Parse(Console.ReadLine());",
])("C#: %s", async (code) => {
  const root = await parseCSharp(code);
  const result = flowchart(root, { language: "csharp" });
  const drawing = prepareFlowchart(root, { language: "csharp" }).pages?.[0]?.drawing;
  if (!drawing) throw new Error("Нет чертежа");
  expect(gostCheck(drawing)).toEqual([]);
  expect(result.errors).toEqual([]);
  expect(result.warnings).toEqual([]);
  expect(result.sheets?.[0]?.svg).toContain("Конец");
});
