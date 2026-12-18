import type { Diagnostic } from "../structure.ts";
import { lineDiagnostic as at, lineOf } from "./conversion.ts";
import { operands } from "./csharp-expressions.ts";
import { field, type SyntaxNode } from "./syntax-node.ts";

function isNamedMain(node: SyntaxNode): boolean {
  return node.type === "method_declaration" && field(node, "name").text === "Main";
}

const entryModifiers = new Set(["static", "public", "private", "protected", "internal"]);

export function mainBody(method: SyntaxNode): SyntaxNode | undefined {
  const modifiers = operands(method).filter((child) => child.type === "modifier");
  const body = method.childForFieldName("body");
  if (
    body?.type !== "block" ||
    field(method, "returns").text !== "void" ||
    !/^\(\s*(?:(?:string|System\.String)\s*\[\s*\]\s+@?[\p{L}_][\p{L}\d_]*)?\s*\)$/u.test(
      field(method, "parameters").text,
    ) ||
    method.childForFieldName("type_parameters") ||
    !modifiers.some((modifier) => modifier.text === "static") ||
    modifiers.some((modifier) => !entryModifiers.has(modifier.text))
  )
    return undefined;
  return body;
}

export function inspectDeclarations(root: SyntaxNode) {
  const methods: SyntaxNode[] = [];
  const helpers: SyntaxNode[] = [];
  const warnings: Diagnostic[] = [];
  const pending = operands(root).reverse();
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (node.type === "namespace_declaration" || node.type === "class_declaration") {
      const body = node.childForFieldName("body");
      if (!body) continue;
      const members = operands(body);
      if (node.type === "class_declaration") {
        methods.push(...members.filter(isNamedMain));
        helpers.push(
          ...members.filter(
            (member) =>
              member.type === "method_declaration" &&
              !isNamedMain(member) &&
              member.childForFieldName("body"),
          ),
        );
      }
      for (const member of members.toReversed()) pending.push(member);
    } else if (
      (node.type === "field_declaration" &&
        node.namedChildren.some(
          (child) =>
            child.type === "variable_declaration" &&
            operands(child).some(
              (declarator) =>
                declarator.type === "variable_declarator" &&
                declarator.children.some((token) => token.type === "="),
            ),
        )) ||
      (node.type === "constructor_declaration" &&
        operands(node).some((child) => child.type === "modifier" && child.text === "static"))
    ) {
      warnings.push(at(lineOf(node), "инициализация класса пока не отображается на схеме"));
    }
  }
  return { methods, warnings, helpers };
}
