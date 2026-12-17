import DOMPurify from "dompurify";

/** Второй слой к белому списку строителя ядра: SVG листа перед вставкой и экспортом. */
export const sanitizeSvg = (svg: string) =>
  DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true },
    FORBID_TAGS: ["a", "image", "use", "feimage", "style"],
    FORBID_ATTR: ["href", "xlink:href", "src", "style"],
  });
