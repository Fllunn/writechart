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
export const mathFunction = Symbol("математическая функция");
const mathBuiltins = new Set(["abs", "divmod", "pow", "round"]);
const mathNames = new Set(
  `acos acosh asin asinh atan atan2 atanh cbrt ceil comb copysign cos cosh degrees dist
  erf erfc exp exp2 expm1 fabs factorial floor fma fmax fmin fmod frexp fsum gamma gcd
  hypot isclose isfinite isinf isnan isnormal isqrt issubnormal lcm ldexp lgamma log log10
  log1p log2 modf nextafter perm pow prod radians remainder signbit sin sinh sqrt sumprod
  tan tanh trunc ulp`.split(/\s+/),
);
type Binding =
  | string
  | typeof local
  | typeof builtinsModule
  | typeof mathModule
  | typeof mathFunction;

export interface PythonBindings {
  readonly names: ReadonlyMap<string, Binding>;
  readonly wildcard: boolean;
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

function bindTarget(node: SyntaxNode, bind: (name: string) => void): void {
  if (node.type === "identifier") bind(node.text);
  if (collections.has(node.type)) {
    for (const child of node.namedChildren) bindTarget(child, bind);
  }
}

export function collectBindings(
  body: SyntaxNode,
  enclosing?: PythonBindings,
  parameters?: SyntaxNode,
): PythonBindings {
  const names = new Map<string, Binding>();
  let wildcard = false;
  const bind = (name: string, value: Binding = local) => {
    const previous = names.get(name);
    names.set(name, previous === undefined || previous === value ? value : local);
  };

  for (const parameter of parameters?.namedChildren ?? []) {
    bindTarget(
      parameter.childForFieldName("name") ?? parameter.namedChildren[0] ?? parameter,
      bind,
    );
  }

  const pending = [body];
  for (let node = pending.pop(); node; node = pending.pop()) {
    switch (node.type) {
      case "function_definition":
      case "class_definition":
        bind(field(node, "name").text);
        continue;
      case "lambda":
        continue;
      case "import_statement":
      case "import_from_statement": {
        const from = node.childForFieldName("module_name");
        const imports = node.namedChildren.filter(
          (child) =>
            child.type === "dotted_name" ||
            child.type === "aliased_import" ||
            child.type === "wildcard_import",
        );
        for (const item of from?.type === "dotted_name" ? imports.slice(1) : imports) {
          if (item.type === "wildcard_import") {
            wildcard = true;
            continue;
          }
          const imported = (item.childForFieldName("name") ?? item).text;
          const name = item.childForFieldName("alias")?.text ?? imported.split(".")[0] ?? imported;
          if (!from && imported === "builtins") bind(name, builtinsModule);
          else if (!from && imported === "math") bind(name, mathModule);
          else if (from?.text === "math" && mathNames.has(imported)) bind(name, mathFunction);
          else if (from?.text === "builtins" && builtinNames.has(imported)) bind(name, imported);
          else bind(name);
        }
        continue;
      }
      case "assignment":
      case "augmented_assignment":
      case "for_statement":
        bindTarget(field(node, "left"), bind);
        break;
      case "named_expression":
        bind(field(node, "name").text);
        break;
      case "as_pattern": {
        const alias = node.childForFieldName("alias");
        if (alias) bindTarget(alias, bind);
        break;
      }
    }
    for (const child of node.namedChildren) pending.push(child);
  }
  return { names, wildcard, enclosing };
}

function resolve(name: string, scope: PythonBindings): Binding | undefined {
  for (let current: PythonBindings | undefined = scope; current; current = current.enclosing) {
    if (current.wildcard) return local;
    const binding = current.names.get(name);
    if (binding !== undefined) return binding;
  }
  return builtinNames.has(name) ? name : undefined;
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
): string | typeof mathFunction | undefined {
  if (node.type !== "call") return undefined;
  return standardFunction(field(node, "function"), scope);
}

export function standardFunction(
  reference: SyntaxNode,
  scope: PythonBindings,
): string | typeof mathFunction | undefined {
  const callee = unwrapParentheses(reference);
  if (callee.type === "identifier") {
    const binding = resolve(callee.text, scope);
    if (binding === mathFunction) return binding;
    if (typeof binding === "string") return mathBuiltins.has(binding) ? mathFunction : binding;
    return undefined;
  }
  if (callee.type !== "attribute") return undefined;
  const object = unwrapParentheses(field(callee, "object"));
  const name = field(callee, "attribute").text;
  if (object.type === "identifier") {
    const module = resolve(object.text, scope);
    if (module === mathModule && mathNames.has(name)) return mathFunction;
    if (module === builtinsModule && builtinNames.has(name)) {
      return mathBuiltins.has(name) ? mathFunction : name;
    }
  }
  // Эти методы объекта str входят в типовые выражения ввода.
  return stringInputMethods.has(name) && standardCall(object, scope) === "input" ? name : undefined;
}

const stringInputMethods = new Set(["split", "rsplit", "strip", "lstrip", "rstrip", "splitlines"]);
