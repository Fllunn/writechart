import { showDirectionMarks } from "../text.ts";

type Element =
  | "mxfile"
  | "diagram"
  | "mxGraphModel"
  | "root"
  | "mxCell"
  | "mxGeometry"
  | "mxPoint"
  | "Array";
type Attribute =
  | "as"
  | "background"
  | "compressed"
  | "connectable"
  | "edge"
  | "grid"
  | "height"
  | "id"
  | "name"
  | "page"
  | "pageHeight"
  | "pageScale"
  | "pageWidth"
  | "parent"
  | "relative"
  | "source"
  | "style"
  | "target"
  | "value"
  | "vertex"
  | "width"
  | "x"
  | "y";
type Attributes = Readonly<Partial<Record<Attribute, string | number>>>;

const entities: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

// Флаг u оставляет допустимые пары суррогатов целыми.
const invalidXml = new RegExp(
  String.raw`[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]`,
  "gu",
);

export function escapeMarkup(text: string): string {
  return showDirectionMarks(text)
    .replace(
      invalidXml,
      (char) => `⟨U+${char.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}⟩`,
    )
    .replace(/[&<>"']/g, (char) => entities[char] ?? char);
}

/** Точность до миллионной пикселя также применяется к относительным координатам портов. */
export const rounded = (value: number): number => Math.round(value * 1_000_000) / 1_000_000;

/** Теги, атрибуты и дочерние элементы задаёт сериализатор; данные идут только в значения. */
export function xml(name: Element, attributes: Attributes = {}, children?: readonly string[]) {
  const attrs = Object.entries(attributes).map(
    ([key, value]) => ` ${key}="${escapeMarkup(String(value))}"`,
  );
  const opening = `<${name}${attrs.join("")}`;
  return children === undefined ? `${opening}/>` : `${opening}>${children.join("")}</${name}>`;
}
