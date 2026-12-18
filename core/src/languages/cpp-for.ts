import { joinText } from "../text.ts";
import { cppLabel, sourceText, withoutSemicolon } from "./cpp-expressions.ts";
import type { CppMath } from "./cpp-math.ts";
import { field, type SyntaxNode } from "./syntax-node.ts";
export function forHeader(node: SyntaxNode, math: CppMath) {
  if (node.type === "for_range_loop") {
    if (node.childForFieldName("initializer")) return undefined;
    const colon = node.children.findIndex(({ type }) => type === ":");
    const start = node.children.findIndex(({ type }) => type === "(");
    const target = node.children
      .slice(start + 1, colon)
      .filter(({ type }) => type !== "comment")
      .map(sourceText)
      .join(" ");
    const iterable = sourceText(field(node, "right"));
    return {
      target,
      iterable,
      text: joinText(target, " : ", cppLabel(field(node, "right"), math)),
    };
  }
  const condition = node.childForFieldName("condition");
  if (!condition || condition.type === "declaration") return undefined;
  const initialNode = node.childForFieldName("initializer");
  const initializer = withoutSemicolon(sourceText(initialNode));
  const update = node.childForFieldName("update");
  return {
    target: initializer,
    iterable: sourceText(condition),
    text: joinText(
      cppLabel(initialNode, math, true),
      "; ",
      cppLabel(condition, math),
      update ? "; " : ";",
      cppLabel(update, math),
    ),
  };
}
