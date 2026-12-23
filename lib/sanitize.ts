const ALLOWED_HTML_TAGS = new Set([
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
])

const DROP_WITH_CONTENT_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "noscript",
  "template",
  "svg",
  "math",
  "textarea",
  "title",
  "xmp",
  "form",
])

const VOID_TAGS = new Set(["br"])
const HTML_TAG_PATTERN = /<\/?[a-z][\s\S]*>/i
const SAFE_CLASS_PATTERN = /^[a-zA-Z0-9_:\-/.\s]+$/
const CLASS_ATTR_PATTERN =
  /(?:^|\s)class\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))(?=\s|$)/i

const SAFE_ENTITY_PATTERN =
  /^&(?:amp|lt|gt|quot|apos|nbsp|mdash|ndash|hellip|times|divide|plusmn|le|ge|ne|alpha|beta|gamma|delta|pi|theta|sigma|sum|infin|deg|frac\d\d|#\d{1,7}|#x[0-9a-fA-F]{1,6});/

function escapeTextSegment(segment: string): string {
  let out = ""
  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i]
    if (ch === "<") {
      out += "&lt;"
    } else if (ch === ">") {
      out += "&gt;"
    } else if (ch === '"') {
      out += "&quot;"
    } else if (ch === "'") {
      out += "&#39;"
    } else if (ch === "&") {
      const rest = segment.slice(i, i + 16)
      if (SAFE_ENTITY_PATTERN.test(rest)) {
        out += "&"
      } else {
        out += "&amp;"
      }
    } else {
      out += ch
    }
  }
  return out
}

function extractSafeClassAttr(rawAttrs: string): string {
  if (!rawAttrs) return ""
  const match = CLASS_ATTR_PATTERN.exec(rawAttrs)
  if (!match) return ""
  const value = (match[1] ?? match[2] ?? match[3] ?? "").trim()
  if (!value || value.length > 120 || !SAFE_CLASS_PATTERN.test(value)) {
    return ""
  }
  const normalized = value.replace(/\s+/g, " ")
  return ` class="${normalized}"`
}

export function containsHtmlMarkup(value: string): boolean {
  return HTML_TAG_PATTERN.test(value)
}

/**
 * Zero-dependency strict allowlist HTML sanitizer (eliminates jsdom bloat on shared hosting).
 * - Strips comments and drops dangerous raw-text/foreign tags along with their contents.
 * - Allows only basic formatting tags and safe `class` tokens.
 * - Escapes orphan angle brackets, quotes, and unknown entities in text nodes.
 * - Balances unclosed tags so rendered markup cannot break surrounding layout.
 */
export function sanitizeRichHtml(dirty: string): string {
  if (!dirty) return ""

  // Strip null bytes and HTML comments (handles nested comment fragments safely by repeating)
  let input = dirty.replace(/\0/g, "")
  input = input.replace(/<!--[\s\S]*?(?:-->|$)/g, "")

  // Remove dropped tags including their inner contents
  for (const tag of DROP_WITH_CONTENT_TAGS) {
    const pairPattern = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?(?:</${tag}\\s*>|$)`, "gi")
    input = input.replace(pairPattern, "")
    const standalonePattern = new RegExp(`</?${tag}\\b[^>]*>`, "gi")
    input = input.replace(standalonePattern, "")
  }

  const tagRegex = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g
  const openStack: string[] = []
  let result = ""
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tagRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      result += escapeTextSegment(input.slice(lastIndex, match.index))
    }

    const isClosing = match[1] === "/"
    const tagName = match[2].toLowerCase()
    const rawAttrs = match[3] ?? ""

    if (ALLOWED_HTML_TAGS.has(tagName)) {
      if (VOID_TAGS.has(tagName)) {
        if (!isClosing) {
          result += `<${tagName}>`
        }
      } else if (!isClosing) {
        const classAttr = extractSafeClassAttr(rawAttrs)
        openStack.push(tagName)
        result += `<${tagName}${classAttr}>`
      } else {
        const stackIdx = openStack.lastIndexOf(tagName)
        if (stackIdx !== -1) {
          while (openStack.length > stackIdx) {
            const popped = openStack.pop()
            if (popped) result += `</${popped}>`
          }
        }
      }
    }

    lastIndex = tagRegex.lastIndex
  }

  if (lastIndex < input.length) {
    result += escapeTextSegment(input.slice(lastIndex))
  }

  while (openStack.length > 0) {
    const popped = openStack.pop()
    if (popped) result += `</${popped}>`
  }

  return result
}
