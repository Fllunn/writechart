import { cppMath, mathSignatures, type MathSignature } from "./math-signatures.ts";
import { nodeKey, type SyntaxNode } from "./syntax-node.ts";

type Binding = "local" | "namespace-std" | "math";

class Scope {
  readonly names = new Map<string, Binding>();
  readonly imports = new Set<"std" | "other">();
  readonly parent?: Scope;

  constructor(parent?: Scope) {
    this.parent = parent;
  }

  bind(name: string, value: Binding): void {
    const current = this.names.get(name);
    this.names.set(name, current === undefined || current === value ? value : "local");
  }

  lookup(name: string): Binding | undefined {
    return this.names.get(name) ?? this.parent?.lookup(name);
  }
}

const scopes = new Set([
  "function_definition",
  "compound_statement",
  "namespace_definition",
  "class_specifier",
  "struct_specifier",
  "lambda_expression",
  "for_statement",
  "for_range_loop",
  "if_statement",
  "while_statement",
  "switch_statement",
  "catch_clause",
]);

const declarators = new Set([
  "identifier",
  "field_identifier",
  "type_identifier",
  "init_declarator",
  "pointer_declarator",
  "reference_declarator",
  "array_declarator",
  "function_declarator",
  "parenthesized_declarator",
  "attributed_declarator",
  "structured_binding_declarator",
]);

const declarations = new Set([
  "declaration",
  "field_declaration",
  "parameter_declaration",
  "optional_parameter_declaration",
  "type_definition",
]);

function declare(node: SyntaxNode, scope: Scope): void {
  if (
    node.type === "identifier" ||
    node.type === "field_identifier" ||
    node.type === "type_identifier"
  ) {
    scope.bind(node.text, "local");
    return;
  }
  if (node.type === "structured_binding_declarator") {
    for (const name of node.namedChildren) declare(name, scope);
    return;
  }
  const child =
    node.childForFieldName("declarator") ??
    node.namedChildren.find(({ type }) => declarators.has(type));
  if (child) declare(child, scope);
}

function collectNames(node: SyntaxNode, scope: Scope): void {
  if (declarations.has(node.type)) {
    const type = node.childForFieldName("type");
    for (const child of node.namedChildren) {
      if (declarators.has(child.type) && (!type || nodeKey(type) !== nodeKey(child))) {
        declare(child, scope);
      }
    }
    return;
  }
  const declared = node.childForFieldName("declarator") ?? node.childForFieldName("name");
  if (declared) declare(declared, scope);
}

function stdNamespace(name: string, scope: Scope): boolean {
  if (name === "::std") return true;
  const binding = scope.lookup(name);
  return binding === "namespace-std" || (binding === undefined && name === "std");
}

function using(node: SyntaxNode, scope: Scope, conditional: boolean): void {
  const part = node.namedChildren.find(({ type }) => type !== "comment");
  if (!part) return;
  if (node.children.some(({ type }) => type === "namespace")) {
    scope.imports.add(!conditional && stdNamespace(part.text, scope) ? "std" : "other");
    return;
  }
  const name = part.childForFieldName("name") ?? part;
  const namespace = part.childForFieldName("scope");
  const standard = namespace && !conditional && stdNamespace(namespace.text, scope);
  scope.bind(name.text, standard ? "math" : "local");
}

function namespaceAlias(node: SyntaxNode, scope: Scope, conditional: boolean): void {
  const alias = node.childForFieldName("name");
  const target = node.namedChildren.at(-1);
  if (!alias || !target) return;
  const matches = !conditional && stdNamespace(target.text.replace(/\s+/g, ""), scope);
  scope.bind(alias.text, matches ? "namespace-std" : "local");
}

const namedDeclarations = new Set([
  "function_definition",
  "namespace_definition",
  "class_specifier",
  "struct_specifier",
  "enum_specifier",
  "union_specifier",
  "alias_declaration",
]);
const shellConditionals = new Set(["preproc_if", "preproc_ifdef", "preproc_elif", "preproc_else"]);

interface Includes {
  readonly headers: Set<string>;
  readonly macros: Set<string>;
}

function collectBinding(
  node: SyntaxNode,
  scope: Scope,
  conditional: boolean,
  includes: Includes,
): void {
  switch (node.type) {
    case "preproc_include": {
      const header = node.childForFieldName("path");
      if (!conditional && header?.type === "system_lib_string") includes.headers.add(header.text);
      return;
    }
    case "preproc_def":
    case "preproc_function_def": {
      const macro = node.childForFieldName("name");
      if (macro) includes.macros.add(macro.text);
      return;
    }
    case "using_declaration":
      using(node, scope, conditional);
      return;
    case "namespace_alias_definition":
      namespaceAlias(node, scope, conditional);
      return;
  }
  if (namedDeclarations.has(node.type) || declarations.has(node.type)) collectNames(node, scope);
}

function importedNamespace(scope: Scope): boolean {
  let standard = false;
  for (let current: Scope | undefined = scope; current; current = current.parent) {
    if (current.imports.has("other")) return false;
    standard ||= current.imports.has("std");
  }
  return standard;
}

function globalFunction(name: string, headers: ReadonlySet<string>) {
  return headers.has("<math.h>") || (name === "abs" && headers.has("<stdlib.h>"));
}

function qualifiedName(callee: SyntaxNode, scope: Scope, root: Scope, includes: Includes) {
  const global = callee.text.startsWith("::");
  const namespace = callee.childForFieldName("scope");
  const name = callee.childForFieldName("name");
  if (name?.type === "qualified_identifier" && global)
    return qualifiedName(name, root, root, includes);
  if (name?.type !== "identifier" || includes.macros.has(name.text)) return undefined;
  if (
    namespace &&
    !includes.macros.has(namespace.text) &&
    stdNamespace(namespace.text, global ? root : scope)
  )
    return name.text;
  return !namespace &&
    global &&
    !root.lookup(name.text) &&
    globalFunction(name.text, includes.headers)
    ? name.text
    : undefined;
}

function standardName(callee: SyntaxNode, scope: Scope, root: Scope, includes: Includes) {
  if (callee.type === "qualified_identifier") return qualifiedName(callee, scope, root, includes);
  if (callee.type !== "identifier" || includes.macros.has(callee.text)) return undefined;
  const name = callee.text;
  const binding = scope.lookup(name);
  if (binding === "math") return name;
  return binding === undefined &&
    (importedNamespace(scope) || globalFunction(name, includes.headers))
    ? name
    : undefined;
}

export type CppMathBindings = ReadonlyMap<string, readonly MathSignature[]>;

export function collectCppMath(root: SyntaxNode): CppMathBindings {
  const result = new Map<string, readonly MathSignature[]>();
  const rootScope = new Scope();
  const includes: Includes = { headers: new Set(), macros: new Set() };
  const pending = [{ node: root, scope: rootScope, conditional: false }];
  for (let frame = pending.pop(); frame; frame = pending.pop()) {
    const { node, scope, conditional } = frame;
    const context = conditional || shellConditionals.has(node.type);
    const childScope = scopes.has(node.type) ? new Scope(scope) : scope;
    const bindingScope = declarations.has(node.type) ? childScope : scope;
    collectBinding(node, bindingScope, context, includes);
    if (node.type === "for_range_loop") {
      const declarator = node.childForFieldName("declarator");
      if (declarator) declare(declarator, childScope);
    }
    if (node.type === "call_expression") {
      const callee = node.childForFieldName("function");
      const name = callee && standardName(callee, scope, rootScope, includes);
      const signatures = name && mathSignatures(cppMath, name);
      if (signatures) result.set(nodeKey(node), signatures);
    }
    for (const child of node.namedChildren.toReversed()) {
      pending.push({ node: child, scope: childScope, conditional: context });
    }
  }
  return result;
}
