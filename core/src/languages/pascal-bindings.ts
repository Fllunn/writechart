import type { SyntaxNode } from "./syntax-node.ts";

export const lineOf = (node: SyntaxNode) => node.startPosition.row + 1;
export const children = (node: SyntaxNode) =>
  node.namedChildren.filter(({ type }) => type !== "comment");

interface Routine {
  readonly kind: "procedure" | "function";
  readonly parameters: readonly SyntaxNode[];
}

type Binding = Routine | "variable";

export class PascalScope {
  readonly #bindings = new Map<string, Binding>();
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
