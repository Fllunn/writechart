import { csharpMath, csharpMathF, mathSignatures, type MathSignature } from "./math-signatures.ts";
import { nodeKey, type SyntaxNode } from "./syntax-node.ts";

type StandardType = "Math" | "MathF";
const standardType = (name: string | undefined): StandardType | undefined =>
  name === "Math" || name === "MathF" ? name : undefined;

const normalize = (name: string) => name.replace(/[\s@]/g, "");

class Scope {
  readonly names = new Set<string>();
  readonly aliases = new Map<string, string | undefined>();
  readonly namespaces = new Set<string>();
  readonly staticImports = new Set<string>();
  readonly parent?: Scope;
  readonly namespace: string;
  readonly namespaceLevel: boolean;

  constructor(parent?: Scope, namespace = parent?.namespace ?? "", namespaceLevel = !parent) {
    this.parent = parent;
    this.namespace = namespace;
    this.namespaceLevel = namespaceLevel;
  }

  shadows(name: string): boolean {
    return this.names.has(name) || this.parent?.shadows(name) === true;
  }
}

function* enclosing(scope: Scope): Generator<Scope> {
  for (let current: Scope | undefined = scope; current; current = current.parent) yield current;
}

function aliasFor(name: string, scope: Scope) {
  for (const owner of enclosing(scope)) {
    if (owner.aliases.has(name)) return { target: owner.aliases.get(name), owner };
  }
  return undefined;
}

function collectUsing(node: SyntaxNode, scope: Scope, conditional: boolean): void {
  if (node.children.some(({ type }) => type === "unsafe")) return;
  const target = node.namedChildren.findLast(({ type }) => type !== "comment");
  if (!target) return;
  const path = normalize(target.text);
  const name = node.childForFieldName("name");
  if (name) {
    const key = normalize(name.text);
    scope.aliases.set(key, conditional || scope.aliases.has(key) ? undefined : path);
  } else if (node.children.some(({ type }) => type === "static")) {
    scope.staticImports.add(conditional ? "" : path);
  } else {
    scope.namespaces.add(conditional ? "" : path);
  }
}

function namespaceIsSystem(path: string, scope: Scope): boolean {
  if (path === "global::System") return true;
  if (scope.shadows(path)) return false;
  const alias = aliasFor(path, scope);
  if (!alias) return path === "System";
  return (
    alias.target === "global::System" ||
    (alias.target === "System" && !alias.owner.shadows("System"))
  );
}

function qualifiedMathType(path: string, scope: Scope): StandardType | undefined {
  const [namespace, member, extra] = path.split(".");
  const type = standardType(member);
  return namespace && type && extra === undefined && namespaceIsSystem(namespace, scope)
    ? type
    : undefined;
}

function importsSystem(scope: Scope): boolean {
  let system = scope.namespace === "System";
  for (const owner of enclosing(scope)) {
    for (const path of owner.namespaces) {
      if (namespaceIsSystem(path, owner)) system = true;
      else if (!path.startsWith("System.") && !path.startsWith("global::System.")) return false;
    }
  }
  return system;
}

function mathType(path: string, scope: Scope): StandardType | undefined {
  if (path.includes(".")) return qualifiedMathType(path, scope);
  if (scope.shadows(path)) return undefined;
  const alias = aliasFor(path, scope);
  if (alias) return alias.target ? qualifiedMathType(alias.target, alias.owner) : undefined;
  return importsSystem(scope) ? standardType(path) : undefined;
}

function signatures(type: StandardType, name: string) {
  return mathSignatures(type === "Math" ? csharpMath : csharpMathF, name);
}

function staticCall(name: string, scope: Scope, shadowed: ReadonlySet<StandardType>) {
  if (scope.shadows(name)) return undefined;
  const found = new Set<StandardType>();
  for (const owner of enclosing(scope)) {
    for (const path of owner.staticImports) {
      const type = qualifiedMathType(path, owner);
      if (!type || shadowed.has(type)) return undefined;
      if (signatures(type, name)) found.add(type);
    }
  }
  if (found.size !== 1) return undefined;
  const [type] = found;
  return type && signatures(type, name);
}

function standardCall(
  node: SyntaxNode,
  scope: Scope,
  shadowed: ReadonlySet<StandardType>,
): readonly MathSignature[] | undefined {
  const callee = node.childForFieldName("function");
  if (callee?.type === "identifier") return staticCall(normalize(callee.text), scope, shadowed);
  if (callee?.type !== "member_access_expression") return undefined;
  const target = callee.childForFieldName("expression");
  const method = callee.childForFieldName("name");
  if (!target || method?.type !== "identifier") return undefined;
  const type = mathType(normalize(target.text), scope);
  return type && !shadowed.has(type) ? signatures(type, normalize(method.text)) : undefined;
}

const types = new Set([
  "class_declaration",
  "struct_declaration",
  "record_declaration",
  "enum_declaration",
  "interface_declaration",
  "delegate_declaration",
]);
const named = new Set([
  "method_declaration",
  "local_function_statement",
  "variable_declarator",
  "parameter",
  "property_declaration",
  "event_declaration",
  "type_parameter",
  "single_variable_designation",
  "catch_declaration",
]);
const scopes = new Set([
  "block",
  "method_declaration",
  "local_function_statement",
  "for_statement",
  "foreach_statement",
  "lambda_expression",
  "anonymous_method_expression",
  "switch_section",
  "catch_clause",
]);

function namespaceScope(node: SyntaxNode, parent: Scope): Scope {
  const name = normalize(node.childForFieldName("name")?.text ?? "");
  const fullName = parent.namespace ? `${parent.namespace}.${name}` : name;
  const top = name.split(".")[0];
  if (top && !(top === "System" && parent.namespace === "")) parent.names.add(top);
  return new Scope(parent, fullName, true);
}

function declare(node: SyntaxNode, scope: Scope, shadowed: Set<StandardType>): void {
  if (!named.has(node.type) && !types.has(node.type)) return;
  const raw = node.childForFieldName("name");
  if (!raw) return;
  const name = normalize(raw.text);
  scope.names.add(name);
  const type = standardType(name);
  if (type && scope.namespaceLevel && scope.namespace === "System" && types.has(node.type))
    shadowed.add(type);
}

export interface CSharpMathBindings extends ReadonlyMap<string, readonly MathSignature[]> {
  readonly helpers?: ReadonlySet<string>;
}

export function collectCSharpMath(root: SyntaxNode): CSharpMathBindings {
  const calls: { node: SyntaxNode; scope: Scope }[] = [];
  const shadowed = new Set<StandardType>();
  const rootScope = new Scope();
  const top: { node: SyntaxNode; scope: Scope; conditional: boolean }[] = [];
  let scope = rootScope;
  for (const node of root.namedChildren) {
    if (node.type === "file_scoped_namespace_declaration") scope = namespaceScope(node, scope);
    else top.push({ node, scope, conditional: false });
  }
  const pending = top.reverse();
  for (let frame = pending.pop(); frame; frame = pending.pop()) {
    const { node, scope: owner } = frame;
    const conditional =
      frame.conditional ||
      node.type.startsWith("preproc_if") ||
      node.type === "preproc_elif" ||
      node.type === "preproc_else";
    if (node.type === "using_directive") {
      collectUsing(node, owner, conditional);
      continue;
    }
    declare(node, owner, shadowed);
    if (node.type === "invocation_expression") calls.push(frame);
    const childScope =
      node.type === "namespace_declaration"
        ? namespaceScope(node, owner)
        : scopes.has(node.type) || types.has(node.type)
          ? new Scope(owner)
          : owner;
    for (const child of node.namedChildren.toReversed())
      pending.push({ node: child, scope: childScope, conditional });
  }
  const result = new Map<string, readonly MathSignature[]>();
  for (const call of calls) {
    const math = standardCall(call.node, call.scope, shadowed);
    if (math) result.set(nodeKey(call.node), math);
  }
  return result;
}
