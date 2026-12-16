import { mathSignatures, pascalMath, pascalSystemMath } from "./math-signatures.ts";
import type { SyntaxNode } from "./syntax-node.ts";
export const children = (node: SyntaxNode) =>
  node.namedChildren.filter(({ type }) => type !== "comment");

interface Routine {
  readonly kind: "procedure" | "function";
  readonly parameters: readonly SyntaxNode[];
}

type Binding = Routine | "variable";

export class PascalScope {
  readonly #bindings = new Map<string, Binding>();
  readonly #units = new Set<string>();
  readonly #parent?: PascalScope;
  readonly #routine?: Routine;

  constructor(parent?: PascalScope, routine?: Routine) {
    this.#parent = parent;
    this.#routine = routine;
  }

  lookup(name: string): Binding | undefined {
    return this.#bindings.get(name.toLowerCase()) ?? this.#parent?.lookup(name);
  }

  declare(name: string, value: Binding): void {
    this.#bindings.set(name.toLowerCase(), value);
  }

  importUnits(declaration: SyntaxNode): void {
    const units = children(declaration).filter(({ type }) => type === "moduleName");
    const explicitFiles = declaration.children.some(({ type }) => type === "kIn");
    for (const unit of units) this.#units.add(explicitFiles ? "" : unit.text.toLowerCase());
  }

  #imports(unit: string): boolean {
    return this.#units.has(unit) || (this.#parent !== undefined && this.#parent.#imports(unit));
  }

  #unknownUnits(): boolean {
    return (
      Array.from(this.#units).some((unit) => unit !== "system" && unit !== "math") ||
      (this.#parent !== undefined && this.#parent.#unknownUnits())
    );
  }

  standardMath(callee: SyntaxNode | null) {
    if (callee?.type === "identifier") {
      if (this.lookup(callee.text) || this.#unknownUnits()) return undefined;
      const name = callee.text.toLowerCase();
      return (
        mathSignatures(pascalSystemMath, name) ??
        (this.#imports("math") ? mathSignatures(pascalMath, name) : undefined)
      );
    }
    if (callee?.type !== "exprDot") return undefined;
    const unit = callee.childForFieldName("lhs");
    const name = callee.childForFieldName("rhs");
    if (unit?.type !== "identifier" || name?.type !== "identifier" || this.lookup(unit.text))
      return undefined;
    const namespace = unit.text.toLowerCase();
    if (namespace === "system") return mathSignatures(pascalSystemMath, name.text.toLowerCase());
    if (namespace === "math" && this.#imports("math"))
      return mathSignatures(pascalMath, name.text.toLowerCase());
    return undefined;
  }

  declareVariables(declarations: readonly SyntaxNode[]): void {
    for (const node of declarations) {
      for (const child of children(node)) {
        if (child.type === "identifier") this.declare(child.text, "variable");
      }
    }
  }

  #isResult(routine: Routine): boolean {
    return (
      this.#routine === routine || (this.#parent !== undefined && this.#parent.#isResult(routine))
    );
  }

  implicitCall(name: string): boolean {
    const binding = this.lookup(name);
    return (
      binding !== "variable" &&
      binding?.kind === "function" &&
      binding.parameters.length === 0 &&
      !this.#isResult(binding)
    );
  }
}

const scalarTypes = new Set([
  "boolean",
  "char",
  "string",
  "integer",
  "shortint",
  "smallint",
  "longint",
  "int64",
  "byte",
  "word",
  "cardinal",
  "longword",
  "qword",
  "real",
  "single",
  "double",
  "extended",
]);

function simpleType(node: SyntaxNode): boolean {
  const type = node.childForFieldName("type");
  return type !== null && scalarTypes.has(type.text.toLowerCase());
}

export function unsupportedVariable(section: SyntaxNode): SyntaxNode | undefined {
  const [header, ...declarations] = children(section);
  if (header?.type !== "kVar" || declarations.length === 0) return section;
  return declarations.find(
    (node) =>
      node.type !== "declVar" ||
      !simpleType(node) ||
      children(node).some(({ type }) => type !== "identifier" && type !== "type"),
  );
}

export function routineHeader(header: SyntaxNode) {
  const [keyword] = children(header);
  const name = header.childForFieldName("name");
  if (name?.type !== "identifier" || !["kProcedure", "kFunction"].includes(keyword?.type ?? ""))
    return;
  const kind = keyword?.type === "kFunction" ? "function" : "procedure";
  const args = header.childForFieldName("args");
  const parameters = args ? children(args) : [];
  const allowed = new Set(["identifier", "type", "kVar"]);
  if (
    (kind === "function" && !simpleType(header)) ||
    parameters.some(
      (arg) =>
        arg.type !== "declArg" ||
        !simpleType(arg) ||
        children(arg).some(({ type }) => !allowed.has(type)),
    )
  )
    return;
  return { name: name.text, routine: { kind, parameters } satisfies Routine };
}
