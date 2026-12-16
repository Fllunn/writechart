import { field, type SyntaxNode } from "./syntax-node.ts";

const builtinNames = new Set(
  `__import__ abs aiter all anext any ascii bin bool breakpoint bytearray bytes
  callable chr classmethod compile complex delattr dict dir divmod enumerate eval exec
  filter float format frozenset getattr globals hasattr hash help hex id input int
  isinstance issubclass iter len list locals map max memoryview min next object oct open
  ord pow print property range repr reversed round set setattr slice sorted staticmethod
  str sum super tuple type vars zip
  ArithmeticError AssertionError AttributeError BaseException BaseExceptionGroup BlockingIOError
  BrokenPipeError BufferError BytesWarning ChildProcessError ConnectionAbortedError ConnectionError
  ConnectionRefusedError ConnectionResetError DeprecationWarning EOFError EncodingWarning EnvironmentError
  Exception ExceptionGroup FileExistsError FileNotFoundError FloatingPointError FutureWarning GeneratorExit
  IOError ImportError ImportWarning IndentationError IndexError InterruptedError IsADirectoryError KeyError
  KeyboardInterrupt LookupError MemoryError ModuleNotFoundError NameError NotADirectoryError NotImplementedError
  OSError OverflowError PendingDeprecationWarning PermissionError ProcessLookupError PythonFinalizationError
  RecursionError ReferenceError ResourceWarning RuntimeError RuntimeWarning StopAsyncIteration StopIteration
  SyntaxError SyntaxWarning SystemError SystemExit TabError TimeoutError TypeError UnboundLocalError UnicodeDecodeError
  UnicodeEncodeError UnicodeError UnicodeTranslateError UnicodeWarning UserWarning ValueError Warning ZeroDivisionError`.split(
    /\s+/,
  ),
);

const local = Symbol("локальное имя");
const builtinsModule = Symbol("модуль builtins");
const mathModule = Symbol("модуль math");
interface MathBinding {
  readonly module: "math" | "builtins";
  readonly name: string;
}

type StandardFunction = string | MathBinding;
const builtinFunction = (name: string): StandardFunction =>
  mathBuiltins.has(name) ? { module: "builtins", name } : name;
const mathBuiltins = new Set(["abs", "divmod", "pow", "round"]);
const mathNames = new Set(
  `acos acosh asin asinh atan atan2 atanh cbrt ceil comb copysign cos cosh degrees dist
  erf erfc exp exp2 expm1 fabs factorial floor fma fmax fmin fmod frexp fsum gamma gcd
  hypot isclose isfinite isinf isnan isnormal isqrt issubnormal lcm ldexp lgamma log log10
  log1p log2 modf nextafter perm pow prod radians remainder signbit sin sinh sqrt sumprod
  tan tanh trunc ulp`.split(/\s+/),
);
type Binding = string | typeof local | typeof builtinsModule | typeof mathModule | MathBinding;

/** Строка и столбец в коде, с 0. */
type Position = SyntaxNode["startPosition"];

/** Привязка имени действует с позиции `from`: после всей инструкции, которая её создаёт. */
interface BindingEntry {
  readonly from: Position;
  readonly binding: Binding;
}

interface MemberWrite {
  readonly receiver: string;
  readonly name: string;
  readonly from: Position;
}

/**
 * Имена одной области видимости (модуль или функция) в порядке кода.
 * Ссылка в той же области видит последнюю привязку до неё; ссылка из вложенной функции
 * выполняется позже и видит последнюю привязку области.
 */
export interface PythonBindings {
  readonly names: ReadonlyMap<string, readonly BindingEntry[]>;
  /** Позиции `from … import *`: после них любое имя может оказаться чужим. */
  readonly wildcards: readonly Position[];
  readonly memberWrites: readonly MemberWrite[];
  /** В функции имя с привязкой где угодно в теле локально во всём теле. */
  readonly isFunction: boolean;
  readonly enclosing?: PythonBindings;
}

const collections = new Set([
  "as_pattern_target",
  "list",
  "list_pattern",
  "list_splat_pattern",
  "pattern_list",
  "tuple",
  "tuple_pattern",
]);

const start: Position = { row: -1, column: -1 };

const before = (a: Position, b: Position) =>
  a.row < b.row || (a.row === b.row && a.column < b.column);

function bindTarget(
  node: SyntaxNode,
  bind: (name: string) => void,
  member?: (node: SyntaxNode) => void,
): void {
  if (node.type === "identifier") bind(node.text);
  if (node.type === "attribute") member?.(node);
  if (collections.has(node.type)) {
    for (const child of node.namedChildren) bindTarget(child, bind, member);
  }
}

export function comprehensionBindings(node: SyntaxNode, scope: PythonBindings): PythonBindings {
  const names = new Map(scope.names);
  for (const clause of node.namedChildren) {
    if (clause.type !== "for_in_clause") continue;
    bindTarget(field(clause, "left"), (name) => names.set(name, [{ from: start, binding: local }]));
  }
  return { ...scope, names };
}

function importBinding(from: SyntaxNode | null, imported: string): Binding {
  if (!from && imported === "builtins") return builtinsModule;
  if (!from && imported === "math") return mathModule;
  if (from?.text === "math" && mathNames.has(imported)) return { module: "math", name: imported };
  if (from?.text === "builtins" && builtinNames.has(imported)) return imported;
  return local;
}

function importsOf(node: SyntaxNode): [name: string, binding: Binding][] {
  const from = node.childForFieldName("module_name");
  const imports = node.namedChildren.filter(
    (child) =>
      child.type === "dotted_name" ||
      child.type === "aliased_import" ||
      child.type === "wildcard_import",
  );
  return (from?.type === "dotted_name" ? imports.slice(1) : imports).map((item) => {
    if (item.type === "wildcard_import") return ["*", local];
    const imported = (item.childForFieldName("name") ?? item).text;
    const name = item.childForFieldName("alias")?.text ?? imported.split(".")[0] ?? imported;
    return [name, importBinding(from, imported)];
  });
}

const conditionalBindings = new Set([
  "if_statement",
  "try_statement",
  "for_statement",
  "while_statement",
  "with_statement",
  "match_statement",
]);

function bindMember(node: SyntaxNode, from: Position, writes: MemberWrite[]): void {
  const receiver = unwrapParentheses(field(node, "object"));
  if (receiver.type === "identifier") {
    writes.push({ receiver: receiver.text, name: field(node, "attribute").text, from });
  }
}

export function collectBindings(
  body: SyntaxNode,
  enclosing?: PythonBindings,
  parameters?: SyntaxNode,
): PythonBindings {
  const names = new Map<string, BindingEntry[]>();
  const wildcards: Position[] = [];
  const memberWrites: MemberWrite[] = [];
  const bindAt =
    (from: Position, binding: Binding = local) =>
    (name: string) => {
      const entries = names.get(name) ?? [];
      entries.push({ from, binding });
      names.set(name, entries);
    };

  for (const parameter of parameters?.namedChildren ?? []) {
    bindTarget(
      parameter.childForFieldName("name") ?? parameter.namedChildren[0] ?? parameter,
      bindAt(start),
    );
  }

  const pending = [{ node: body, conditional: false }];
  for (let frame = pending.pop(); frame; frame = pending.pop()) {
    const { node, conditional } = frame;
    switch (node.type) {
      case "function_definition":
      case "class_definition":
        bindAt(node.endPosition)(field(node, "name").text);
        continue;
      case "lambda":
        continue;
      case "import_statement":
      case "import_from_statement": {
        for (const [name, binding] of importsOf(node)) {
          if (name === "*") wildcards.push(node.endPosition);
          else bindAt(node.endPosition, conditional ? local : binding)(name);
        }
        continue;
      }
      case "assignment":
      case "augmented_assignment":
        bindTarget(field(node, "left"), bindAt(node.endPosition), (target) => {
          bindMember(target, node.endPosition, memberWrites);
        });
        break;
      case "delete_statement":
        for (const target of node.namedChildren) {
          bindTarget(target, bindAt(node.endPosition), (part) => {
            bindMember(part, node.endPosition, memberWrites);
          });
        }
        break;
      case "for_statement":
        bindTarget(field(node, "left"), bindAt(field(node, "right").endPosition));
        break;
      case "named_expression":
        bindAt(node.endPosition)(field(node, "name").text);
        break;
      case "as_pattern": {
        const alias = node.childForFieldName("alias");
        if (alias) bindTarget(alias, bindAt(alias.endPosition));
        break;
      }
    }
    const nested = conditional || conditionalBindings.has(node.type);
    for (const child of node.namedChildren) pending.push({ node: child, conditional: nested });
  }
  for (const entries of names.values()) entries.sort((a, b) => (before(a.from, b.from) ? -1 : 1));
  wildcards.sort((a, b) => (before(a, b) ? -1 : 1));
  return { names, wildcards, memberWrites, isFunction: parameters !== undefined, enclosing };
}

/** Последняя привязка области до позиции `at`; без `at` — последняя в области. */
function bindingIn(scope: PythonBindings, name: string, at?: Position): Binding | undefined {
  const visible = (from: Position) => at === undefined || before(from, at);
  const entries = scope.names.get(name) ?? [];
  const entry = entries.findLast(({ from }) => visible(from));
  const wildcard = scope.wildcards.findLast(visible);
  if (wildcard && (!entry || before(entry.from, wildcard))) return local;
  if (entry) return entry.binding;
  // Присваивание в теле функции делает имя локальным и до него.
  if (scope.isFunction && entries.length > 0) return local;
  return undefined;
}

function resolve(name: string, position: Position, scope: PythonBindings): Binding | undefined {
  let at: Position | undefined = position;
  for (let current: PythonBindings | undefined = scope; current; current = current.enclosing) {
    const binding = bindingIn(current, name, at);
    if (binding !== undefined) return binding;
    at = undefined;
  }
  return builtinNames.has(name) ? name : undefined;
}

function memberWasWritten(
  scope: PythonBindings,
  module: typeof mathModule | typeof builtinsModule,
  name: string,
  position: Position,
): boolean {
  let at: Position | undefined = position;
  for (let current: PythonBindings | undefined = scope; current; current = current.enclosing) {
    const owner = current;
    if (
      owner.memberWrites.some(
        (write) =>
          write.name === name &&
          (!at || before(write.from, at)) &&
          resolve(write.receiver, write.from, owner) === module,
      )
    )
      return true;
    at = undefined;
  }
  return false;
}

export function unwrapParentheses(node: SyntaxNode): SyntaxNode {
  let current = node;
  while (current.type === "parenthesized_expression") {
    const inner = current.namedChildren.find((child) => child.type !== "comment");
    if (!inner) break;
    current = inner;
  }
  return current;
}

export function standardCall(
  node: SyntaxNode,
  scope: PythonBindings,
): StandardFunction | undefined {
  if (node.type !== "call") return undefined;
  return standardFunction(field(node, "function"), scope);
}

export function standardFunction(
  reference: SyntaxNode,
  scope: PythonBindings,
): StandardFunction | undefined {
  const callee = unwrapParentheses(reference);
  if (callee.type === "identifier") {
    const binding = resolve(callee.text, callee.startPosition, scope);
    if (typeof binding === "object") {
      return memberWasWritten(scope, mathModule, binding.name, callee.startPosition)
        ? undefined
        : binding;
    }
    if (typeof binding === "string") return builtinFunction(binding);
    return undefined;
  }
  if (callee.type !== "attribute") return undefined;
  const object = unwrapParentheses(field(callee, "object"));
  const name = field(callee, "attribute").text;
  if (object.type === "identifier") {
    const module = resolve(object.text, object.startPosition, scope);
    if (
      (module === mathModule || module === builtinsModule) &&
      memberWasWritten(scope, module, name, callee.startPosition)
    )
      return undefined;
    if (module === mathModule && mathNames.has(name)) return { module: "math", name };
    if (module === builtinsModule && builtinNames.has(name)) {
      return builtinFunction(name);
    }
  }
  // Эти методы объекта str входят в типовые выражения ввода.
  return stringInputMethods.has(name) && standardCall(object, scope) === "input" ? name : undefined;
}

const stringInputMethods = new Set(["split", "rsplit", "strip", "lstrip", "rstrip", "splitlines"]);
