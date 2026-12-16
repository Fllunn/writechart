import type { SourceRange } from "@writechart/core/flowchart";

export function sourceOffsets(value: string, range: SourceRange) {
  const starts = [0];
  for (let index = value.indexOf("\n"); index >= 0; index = value.indexOf("\n", index + 1)) {
    starts.push(index + 1);
  }
  const start = starts[range.startLine - 1];
  if (start === undefined) return null;
  const next = starts[range.endLine];
  return { start, end: next === undefined ? value.length : next - 1 };
}

export function caretLine(textarea: HTMLTextAreaElement, range?: SourceRange) {
  const { value, selectionStart, selectionEnd, selectionDirection } = textarea;
  const selection = range && sourceOffsets(value, range);
  if (selection?.start === selectionStart && selection.end === selectionEnd) return undefined;
  const caret = selectionDirection === "backward" ? selectionStart : selectionEnd;
  return value.slice(0, caret).split("\n").length;
}

export function revealSource(textarea: HTMLTextAreaElement, range: SourceRange) {
  const offsets = sourceOffsets(textarea.value, range);
  if (!offsets) return;
  textarea.focus();
  textarea.setSelectionRange(offsets.start, offsets.end);

  const lineHeight = Number.parseFloat(getComputedStyle(textarea).lineHeight);
  if (!Number.isFinite(lineHeight)) return;
  const top = (range.startLine - 1) * lineHeight;
  const bottom = range.endLine * lineHeight;
  if (top < textarea.scrollTop || bottom > textarea.scrollTop + textarea.clientHeight) {
    textarea.scrollTop = Math.max(0, top - lineHeight);
  }
}
