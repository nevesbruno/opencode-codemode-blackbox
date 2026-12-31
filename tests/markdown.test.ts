import { describe, expect, test } from "bun:test"
import { renderMarkdown } from "../gui/lib/markdown"

describe("renderMarkdown", () => {
  test("renders section heading and subheading", () => {
    const html = renderMarkdown("## What happened\n\n### Detail")
    expect(html).toContain("<h3>What happened</h3>")
    expect(html).toContain("<h4>Detail</h4>")
  })

  test("renders bold, italic and inline code", () => {
    const html = renderMarkdown("**strong** and *light* with `run.calls` in the text")
    expect(html).toContain("<strong>strong</strong>")
    expect(html).toContain("<em>light</em>")
    expect(html).toContain("<code>run.calls</code>")
  })

  test("renders fenced block, language and copy button", () => {
    const html = renderMarkdown('```ts\nconst a = 1 < 2\n```')
    expect(html).toContain('class="bb-adv-md-code"')
    expect(html).toContain("<span>ts</span>")
    expect(html).toContain("data-md-copy")
    expect(html).toContain("const a = 1 &lt; 2")
  })

  test("renders ordered and unordered lists", () => {
    const html = renderMarkdown("- one\n- two\n\n1. first\n2. second")
    expect(html).toContain("<ul><li>one</li><li>two</li></ul>")
    expect(html).toContain("<ol><li>first</li><li>second</li></ol>")
  })

  test("renders quote", () => {
    const html = renderMarkdown("> dossier fact")
    expect(html).toContain("<blockquote>dossier fact</blockquote>")
  })

  test("renders external link", () => {
    const html = renderMarkdown("[open](https://example.com/a?b=1)")
    expect(html).toContain('href="https://example.com/a?b=1"')
    expect(html).toContain('data-external="true"')
  })

  test("escapes injected HTML before formatting", () => {
    const html = renderMarkdown('<img src=x onerror="alert(1)"> <script>alert(2)</script>')
    expect(html).not.toContain("<img")
    expect(html).not.toContain("<script")
    expect(html).toContain("&lt;img")
    expect(html).toContain("&lt;script&gt;")
  })

  test("keeps long unformatted text in one paragraph", () => {
    const text = "word ".repeat(160).trim()
    const html = renderMarkdown(text)
    expect(html.startsWith("<p>")).toBe(true)
    expect(html.endsWith("</p>")).toBe(true)
    expect(html).not.toContain("<h3>")
  })

  test("renders a 900-character response with three sections", () => {
    const reply = [
      "## What happened",
      "The run made 10 calls in sequence. The script repeated the same shell six times. No read was grouped.",
      "## What it cost",
      "Each call redid environment discovery. Fan-out was left out and the gate only appeared at the end.",
      "## What I would do differently",
      "- Group independent reads into a single fan-out.",
      "- Run the gate once, at the end, with truncated output.",
      "- Edit and verify in the same execute.",
      "The dossier shows shell (6), write (2), Bun (1) and fetch (1). The `parallel` field indicates that the cost came from repetition, not from the number of tools.",
      "The fix is structural: fewer round trips, more work per script now. ".repeat(5),
    ].join("\n\n")
    expect(reply.length).toBeGreaterThan(900)
    const html = renderMarkdown(reply)
    expect(html.match(/<h3>/g)?.length).toBe(3)
    expect(html).toContain("<ul>")
    expect(html).toContain("<code>")
    expect(html).not.toContain("##")
  })
})
