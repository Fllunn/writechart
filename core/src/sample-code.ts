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

/** Готовые программы для списка шаблонов в редакторе. */
export const starterTemplates = [
  {
    id: "branching",
    title: "Ветвление",
    code: `n = int(input("Введите число: "))
if n > 0:
    print("Положительное число")
elif n < 0:
    print("Отрицательное число")
else:
    print("Ноль")
`,
  },
  {
    id: "loop",
    title: "Цикл",
    code: `n = int(input("Введите n: "))
total = 0
for i in range(1, n + 1):
    total += i
print("Сумма:", total)
`,
  },
  {
    id: "maximum",
    title: "Поиск максимума",
    code: `numbers = [5, 2, 8, 1, 3]
maximum = numbers[0]
for number in numbers:
    if number > maximum:
        maximum = number
print("Максимум:", maximum)
`,
  },
  {
    id: "sorting",
    title: "Сортировка",
    code: `numbers = [5, 2, 8, 1, 3]
end = len(numbers) - 1
while end > 0:
    i = 0
    while i < end:
        if numbers[i] > numbers[i + 1]:
            temporary = numbers[i]
            numbers[i] = numbers[i + 1]
            numbers[i + 1] = temporary
        i += 1
    end -= 1
print("По возрастанию:", numbers)
`,
  },
] as const;
