export { sampleCode, starterTemplates } from "@writechart/core/sample-code";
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
