import sanitizeHtml from "sanitize-html";

const allowedTags = ["p", "br", "strong", "em", "u", "s", "ul", "ol", "li", "blockquote", "code", "pre", "a"];

export function sanitizeRichHtml(value: string) {
  return sanitizeHtml(value, {
    allowedTags,
    allowedAttributes: { a: ["href", "target", "rel"] },
    allowedSchemes: ["http", "https", "mailto"],
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer", target: "_blank" }),
    },
    disallowedTagsMode: "discard",
  }).trim();
}

export function normalizeSearchText(value: string) {
  return sanitizeHtml(value, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, " ")
    .trim();
}

export function plainTextDocument(text: string) {
  return {
    type: "doc",
    content: text
      .split(/\n{2,}/)
      .filter(Boolean)
      .map((paragraph) => ({
        type: "paragraph",
        content: [{ type: "text", text: paragraph.trim() }],
      })),
  };
}
