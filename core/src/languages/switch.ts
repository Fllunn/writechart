import { takeComment, type CppComment } from "./cpp-comments.ts";
import type { CaseArm, Step } from "../structure.ts";
import { joinText } from "../text.ts";
import { lineOf } from "./conversion.ts";
import { field, rangeOf, type SyntaxNode } from "./syntax-node.ts";

/** Общая часть switch в C++ и C#. Переход к соседней ветви требует отдельной модели. */
export function switchStep(
  node: SyntaxNode,
  value: SyntaxNode,
  comments: Map<number, CppComment>,
  visible: boolean,
  convert: (nodes: SyntaxNode[]) => Step[],
): Step | undefined {
  const sections = field(node, "body").namedChildren.filter((child) => child.type !== "comment");
  const arms: CaseArm[] = [];
  let otherwise: Step[] = [];
  const groups = [];
  for (const [index, section] of sections.entries()) {
    if (!["case_statement", "switch_section"].includes(section.type)) return undefined;
    const parts = section.namedChildren.filter((child) => child.type !== "comment");
    const fallback = section.children.some((child) => child.type === "default");
    const label = fallback ? undefined : parts.shift();
    if (
      !fallback &&
      (!label || (section.type === "switch_section" && label.type !== "constant_pattern"))
    )
      return undefined;
    const last = parts.at(-1)?.type;
    if (last === "break_statement") parts.pop();
    else if (
      index !== sections.length - 1 &&
      last !== "return_statement" &&
      last !== "continue_statement"
    )
      return undefined;
    if (parts.some((part) => part.type === "break_statement")) return undefined;
    groups.push({ section, label, parts });
  }
  if (!groups.some((group) => group.label)) return undefined;
  for (const { section, label, parts } of groups) {
    if (!label) {
      otherwise = convert(parts);
      continue;
    }
    arms.push({
      ...takeComment(comments, lineOf(section), visible),
      sourceRange: rangeOf(section, label),
      condition: joinText(value.text, " = ", label.text),
      body: convert(parts),
    });
  }
  return { kind: "case", line: lineOf(node), sourceRange: rangeOf(node, value), arms, otherwise };
}
