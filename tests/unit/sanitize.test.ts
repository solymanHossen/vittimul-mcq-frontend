import { describe, expect, it } from "vitest"
import { containsHtmlMarkup, sanitizeRichHtml } from "@/lib/sanitize"

describe("sanitizeRichHtml (zero-dependency allowlist sanitizer)", () => {
  it("keeps safe formatting markup and valid class tokens", () => {
    const input =
      '<p class="text-sm font-bold">Water is H<sub>2</sub>O and x<sup>2</sup>. <strong>Bold</strong> <em>italic</em><br/></p>'
    const clean = sanitizeRichHtml(input)
    expect(clean).toBe(
      '<p class="text-sm font-bold">Water is H<sub>2</sub>O and x<sup>2</sup>. <strong>Bold</strong> <em>italic</em><br></p>'
    )
  })

  it("strips script, style, iframe, svg, form, and event handlers", () => {
    const attacks = [
      '<script>alert("xss")</script><p>Safe</p>',
      '<SCRIPT SRC="https://evil.test/x.js"></SCRIPT><b>Ok</b>',
      '<style>body{display:none}</style><span>Text</span>',
      '<iframe src="javascript:alert(1)"></iframe>Safe',
      '<svg onload="alert(1)"><circle /></svg>Keep',
      '<form action="https://evil.test"><input name="pw" /></form>Clean',
      '<p onclick="alert(1)" style="color:red" onmouseover="x()">Click</p>',
      '<img src="x" onerror="alert(1)">After',
      '<a href="javascript:alert(1)">Link</a>',
      '<!-- <script>bad</script> --><mark>Note</mark>',
    ]

    for (const payload of attacks) {
      const out = sanitizeRichHtml(payload)
      expect(out.toLowerCase()).not.toContain("<script")
      expect(out.toLowerCase()).not.toContain("<iframe")
      expect(out.toLowerCase()).not.toContain("<svg")
      expect(out.toLowerCase()).not.toContain("<form")
      expect(out.toLowerCase()).not.toContain("<style")
      expect(out.toLowerCase()).not.toContain("<img")
      expect(out.toLowerCase()).not.toContain("onclick")
      expect(out.toLowerCase()).not.toContain("onerror")
      expect(out.toLowerCase()).not.toContain("onload")
      expect(out.toLowerCase()).not.toContain("javascript:")
      expect(out.toLowerCase()).not.toContain("style=")
      expect(out.toLowerCase()).not.toContain("alert(")
    }
  })

  it("drops unsafe class attributes and balances unclosed tags", () => {
    expect(sanitizeRichHtml('<span class="bad"onclick=alert(1)">Hi')).toBe(
      "<span>Hi</span>"
    )
    expect(sanitizeRichHtml("<div><b>Unclosed <i>nested")).toBe(
      "<b>Unclosed <i>nested</i></b>"
    )
    expect(sanitizeRichHtml("5 < 10 & 10 > 5")).toBe(
      "5 &lt; 10 &amp; 10 &gt; 5"
    )
  })

  it("detects HTML markup accurately", () => {
    expect(containsHtmlMarkup("Plain text question")).toBe(false)
    expect(containsHtmlMarkup("a < b and c > d")).toBe(false)
    expect(containsHtmlMarkup("<b>Bold</b>")).toBe(true)
  })
})
