import DOMPurify from "isomorphic-dompurify"

const ALLOWED_HTML_TAGS = [
  "b",
  "strong",
  "i",
  "em",
  "u",
  "sub",
  "sup",
  "p",
  "br",
  "ul",
  "ol",
  "li",
  "code",
  "pre",
  "mark",
  "span",
]

const ALLOWED_HTML_ATTR = ["class"]

const HTML_TAG_PATTERN = /<\/?[a-z][\s\S]*>/i

export function containsHtmlMarkup(value: string): boolean {
  return HTML_TAG_PATTERN.test(value)
}

/**
 * Strips scripts, event handlers, iframes, and unsafe URLs using isomorphic-dompurify.
 */
export function sanitizeRichHtml(dirty: string): string {
  return DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS: ALLOWED_HTML_TAGS,
    ALLOWED_ATTR: ALLOWED_HTML_ATTR,
    FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "form"],
    FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover", "style"],
  })
}
