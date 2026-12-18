/** Пример при открытии страницы: ввод, ветвление, цикл и вывод. */
export const sampleCode = `n = int(input("Введите n: "))
s = 0
i = 1
while i <= n:
    if i % 2 == 0:
        s += i
    i += 1
print("Сумма чётных:", s)
`;

/** Пример C#: сумма чётных чисел от 1 до n. */
export const csharpSampleCode = `using System;

int n = int.Parse(Console.ReadLine());
int sum = 0;
int i = 1;
while (i <= n) {
    if (i % 2 == 0) {
        sum += i;
    }
    i += 1;
}
Console.WriteLine(sum);
`;

/** Пример Pascal: сумма чётных чисел от 1 до n. */
export const pascalSampleCode = `program SumEven;
var n, i, s: integer;
begin
  readln(n);
  i := 1;
  s := 0;
  while i <= n do
  begin
    if i mod 2 = 0 then
      s := s + i;
    i := i + 1
  end;
  writeln('Сумма: ', s)
end.`;

/** Пример C++: сумма чётных чисел от 1 до n. */
export const cppSampleCode = `#include <iostream>
using namespace std;

int main() {
  int n;
  cin >> n;
  int s = 0;
  for (int i = 1; i <= n; ++i) {
    if (i % 2 == 0) s += i;
  }
  cout << "Сумма: " << s << endl;
  return 0;
}`;

/** Примеры, с которыми открываются поля языков. */
export const sampleDocuments = {
  python: sampleCode,
  pascal: pascalSampleCode,
  cpp: cppSampleCode,
  csharp: csharpSampleCode,
} as const;

export const openingTitle = "Сумма чётных чисел";

const titles = {
  addition: "Сложение двух чисел",
  maximum: "Большее из двух чисел",
  counting: "Счёт от 1 до 10",
  square: "Площадь квадрата",
  pages: "Демонстрация перехода в блок-схеме",
};

type Programs = Record<keyof typeof titles, string>;

function templates(programs: Programs) {
  return (Object.keys(titles) as (keyof Programs)[]).map((id) => ({
    id,
    title: titles[id],
    code: programs[id],
  }));
}

function sequence(output: (n: number) => string) {
  return Array.from({ length: 25 }, (_, i) => output(i + 1)).join("\n");
}

export const starterTemplates = templates({
  addition: `a = int(input())
b = int(input())
s = a + b
print(s)`,
  maximum: `a = int(input())
b = int(input())
if a > b:
    print(a)
else:
    print(b)`,
  counting: `for i in range(1, 11):
    print(i)`,
  square: `def square(side):
    # Площадь квадрата
    return side ** 2

a = int(input())
area = square(a)
print(area)`,
  pages: sequence((n) => `print(${n})`),
});

const cpp = (body: string, helper = "") => `#include <iostream>
${helper}using namespace std;

int main() {
${body}
    return 0;
}`;

const pascal = (body: string, declarations = "") => `program Example;
${declarations}begin
${body}
end.`;

const cs = (body: string) => `using System;

${body}`;

export const languageTemplates = {
  python: starterTemplates,
  cpp: templates({
    addition: cpp(`    int a, b;
    cin >> a >> b;
    int s = a + b;
    cout << s;`),
    maximum: cpp(`    int a, b;
    cin >> a >> b;
    if (a > b)
        cout << a;
    else
        cout << b;`),
    counting: cpp(`    for (int i = 1; i <= 10; ++i) {
        cout << i << endl;
    }`),
    square: cpp(
      `    double a;
    cin >> a;
    double area = square(a);
    cout << area;`,
      `#include <cmath>

double square(double side) {
    // Площадь квадрата
    return std::pow(side, 2);
}

`,
    ),
    pages: cpp(sequence((n) => `    cout << ${n} << endl;`)),
  }),
  csharp: templates({
    addition: cs(`int a = int.Parse(Console.ReadLine());
int b = int.Parse(Console.ReadLine());
int s = a + b;
Console.WriteLine(s);`),
    maximum: cs(`int a = int.Parse(Console.ReadLine());
int b = int.Parse(Console.ReadLine());
if (a > b)
    Console.WriteLine(a);
else
    Console.WriteLine(b);`),
    counting: cs(`for (int i = 1; i <= 10; i++) {
    Console.WriteLine(i);
}`),
    square: cs(`double Square(double side) {
    // Площадь квадрата
    return Math.Pow(side, 2);
}

double a = double.Parse(Console.ReadLine());
double area = Square(a);
Console.WriteLine(area);`),
    pages: cs(sequence((n) => `Console.WriteLine(${n});`)),
  }),
  pascal: templates({
    addition: pascal(
      `  readln(a, b);
  s := a + b;
  writeln(s);`,
      "var a, b, s: integer;\n",
    ),
    maximum: pascal(
      `  readln(a, b);
  if a > b then
    writeln(a)
  else
    writeln(b);`,
      "var a, b: integer;\n",
    ),
    counting: pascal(
      `  for i := 1 to 10 do
    writeln(i);`,
      "var i: integer;\n",
    ),
    square: pascal(
      `  readln(a);
  area := Square(a);
  writeln(area);`,
      `var a, area: real;

function Square(side: real): real;
begin
  { Площадь квадрата }
  Square := sqr(side);
end;

`,
    ),
    pages: pascal(sequence((n) => `  writeln(${n});`)),
  }),
};
