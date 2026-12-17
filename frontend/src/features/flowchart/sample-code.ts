import { csharpSampleCode, sampleCode } from "@writechart/core/sample-code";

export { csharpSampleCode, sampleCode, starterTemplates } from "@writechart/core/sample-code";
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
