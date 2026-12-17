// Структура программы: дерево шагов алгоритма, не зависит от языка.
// Текст уже в математической записи.
import type { SourceRange } from "./source-range.ts";
import type { Text } from "./text.ts";

interface StepBase {
  /** Строка кода, с 1. */
  readonly line: number;
  readonly sourceRange?: SourceRange;
  /** Строки кода вне диапазона, которые относятся к шагу: `else`, комментарий над инструкцией. */
  readonly relatedLines?: readonly number[];
  /** Комментарий из кода, по строке текста на строку; есть только при включённых комментариях. */
  readonly comment?: readonly string[];
}

export interface ProcessStep extends StepBase {
  readonly kind: "process";
  readonly text: Text;
}

export interface PredefinedStep extends StepBase {
  readonly kind: "predefined";
  readonly text: Text;
}

export interface InputStep extends StepBase {
  readonly kind: "input";
  readonly text: Text;
}

export interface OutputStep extends StepBase {
  readonly kind: "output";
  readonly text: Text;
}

export interface IfStep extends StepBase {
  readonly kind: "if";
  readonly condition: Text;
  readonly then: readonly Step[];
  /** `elif` — `IfStep` внутри `else`. */
  readonly else: readonly Step[];
}

export interface WhileStep extends StepBase {
  readonly kind: "while";
  readonly condition: Text;
  readonly body: readonly Step[];
}

export interface RepeatStep extends StepBase {
  readonly kind: "repeat";
  readonly condition: Text;
  readonly body: readonly Step[];
}

export interface ForStep extends StepBase {
  readonly kind: "for";
  readonly target: string;
  readonly iterable: string;
  readonly text: Text;
  readonly body: readonly Step[];
  readonly else: readonly Step[];
}

export interface CaseArm {
  readonly line: number;
  readonly sourceRange?: SourceRange;
  readonly condition: Text;
  readonly body: readonly Step[];
}

export interface CaseStep extends StepBase {
  readonly kind: "case";
  readonly arms: readonly CaseArm[];
  readonly otherwise: readonly Step[];
}

export interface TransferStep extends StepBase {
  readonly kind: "break" | "continue" | "return";
  /** Строка начала цикла или определения функции, к которому относится переход. */
  readonly targetLine: number;
  /** Выражение после return. Для перехода без значения текст пустой. */
  readonly text: Text;
}

/** Конструкция, которой нет в этой версии: блок с первой строкой кода, без тела. */
export interface UnsupportedStep extends StepBase {
  readonly kind: "unsupported";
  /** Слово конструкции для предупреждения, например `while … else`. */
  readonly keyword: string;
  readonly firstLine: string;
}

export type Step =
  | ProcessStep
  | PredefinedStep
  | InputStep
  | OutputStep
  | IfStep
  | WhileStep
  | RepeatStep
  | ForStep
  | CaseStep
  | TransferStep
  | UnsupportedStep;

export interface Subprogram extends StepBase {
  readonly signature: string;
  readonly body: readonly Step[];
}

export interface Program<T extends Step = Step> extends Partial<StepBase> {
  readonly body: readonly T[];
  readonly subprograms?: readonly Subprogram[];
}

/** Ошибка или предупреждение для пользователя. */
export interface Diagnostic {
  /** Строка кода, с 1; нет — сообщение про весь код. */
  readonly line?: number;
  /** Готовый текст, например «Строка 2: for пока не поддерживается». */
  readonly message: string;
}
