const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char)
}

function inline(value: string): string {
  const code: string[] = []
  let text = value.replace(/`([^`\n]+)`/g, (_, content: string) => {
    code.push(`<code>${content}</code>`)
    return `\u0000C${code.length - 1}\u0000`
  })

  text = text.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_, label: string, href: string) =>
      `<a href="${href}" data-external="true" rel="noreferrer noopener">${label}</a>`,
  )
  text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  text = text.replace(/(^|[\s(])\*([^*\n]+)\*/g, "$1<em>$2</em>")
  text = text.replace(/(^|[\s(])_([^_\n]+)_/g, "$1<em>$2</em>")
  text = text.replace(/\u0000C(\d+)\u0000/g, (_, index: string) => code[Number(index)] ?? "")
  return text
}

function codeBlock(language: string, code: string): string {
  const label = language.trim() || "código"
  return `<div class="bb-adv-md-code"><div class="bb-adv-md-code-head"><span>${escapeHtml(
    label,
  )}</span><button type="button" class="bb-adv-md-copy" data-md-copy>copiar</button></div><pre><code>${code}</code></pre></div>`
}

export function renderMarkdown(markdown: string): string {
  const lines = escapeHtml(markdown).replace(/\r\n?/g, "\n").split("\n")
  const html: string[] = []
  let paragraph: string[] = []
  let list: { ordered: boolean; items: string[] } | null = null

  const flushParagraph = () => {
    if (paragraph.length === 0) return
    html.push(`<p>${inline(paragraph.join(" "))}</p>`)
    paragraph = []
  }
  const flushList = () => {
    if (!list) return
    const tag = list.ordered ? "ol" : "ul"
    html.push(`<${tag}>${list.items.map((item) => `<li>${inline(item)}</li>`).join("")}</${tag}>`)
    list = null
  }
  const flush = () => {
    flushParagraph()
    flushList()
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const fence = line.match(/^```([\w+-]*)\s*$/)
    if (fence) {
      flush()
      const code: string[] = []
      index += 1
      while (index < lines.length && !/^```\s*$/.test(lines[index])) {
        code.push(lines[index])
        index += 1
      }
      html.push(codeBlock(fence[1] ?? "", code.join("\n")))
      continue
    }
    if (/^\s*$/.test(line)) {
      const next = lines.slice(index + 1).find((item) => item.trim())
      const continues =
        Boolean(list && next) &&
        (list!.ordered ? /^\s*\d+\.\s+/.test(next!) : /^\s*[-*+]\s+/.test(next!))
      if (!continues) flush()
      continue
    }
    if (/^#{1,4}\s+/.test(line)) {
      flush()
      const match = line.match(/^(#{1,4})\s+(.*)$/)!
      const level = match[1].length
      const tag = level <= 2 ? "h3" : "h4"
      html.push(`<${tag}>${inline(match[2])}</${tag}>`)
      continue
    }
    if (/^\s*(?:>|&gt;)\s?/.test(line)) {
      flush()
      const quote: string[] = []
      while (index < lines.length && /^\s*(?:>|&gt;)\s?/.test(lines[index])) {
        quote.push(lines[index].replace(/^\s*(?:>|&gt;)\s?/, ""))
        index += 1
      }
      index -= 1
      html.push(`<blockquote>${inline(quote.join(" "))}</blockquote>`)
      continue
    }
    if (/^---+$/.test(line) || /^\*\*\*+$/.test(line)) {
      flush()
      html.push("<hr>")
      continue
    }
    const unordered = line.match(/^\s*[-*+]\s+(.*)$/)
    const ordered = line.match(/^\s*\d+\.\s+(.*)$/)
    if (unordered || ordered) {
      flushParagraph()
      const orderedList = Boolean(ordered)
      if (!list || list.ordered !== orderedList) {
        flushList()
        list = { ordered: orderedList, items: [] }
      }
      list.items.push((ordered ? ordered[1] : unordered?.[1]) ?? "")
      continue
    }
    flushList()
    paragraph.push(line)
  }
  flush()
  return html.join("")
}

export interface InlineToken {
  text: string
  bold?: boolean
  italic?: boolean
  code?: boolean
  href?: string
}

const INLINE =
  /`([^`\n]+)`|\*\*([^*]+)\*\*|\*([^*\n]+)\*|_([^_\n]+)_|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g

export function parseInline(value: string): InlineToken[] {
  const tokens: InlineToken[] = []
  let last = 0
  for (const match of value.matchAll(INLINE)) {
    const index = match.index ?? 0
    if (index > last) tokens.push({ text: value.slice(last, index) })
    if (match[1] !== undefined) tokens.push({ text: match[1], code: true })
    else if (match[2] !== undefined) tokens.push({ text: match[2], bold: true })
    else if (match[3] !== undefined) tokens.push({ text: match[3], italic: true })
    else if (match[4] !== undefined) tokens.push({ text: match[4], italic: true })
    else if (match[5] !== undefined) tokens.push({ text: match[5], href: match[6] })
    last = index + match[0].length
  }
  if (last < value.length) tokens.push({ text: value.slice(last) })
  return tokens
}

export type MdBlock =
  | { type: "paragraph"; text: string }
  | { type: "heading"; level: number; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "quote"; text: string }
  | { type: "rule" }
  | { type: "code"; language: string; code: string }

export function parseMarkdown(markdown: string): MdBlock[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n")
  const blocks: MdBlock[] = []
  let paragraph: string[] = []
  const flush = () => {
    if (paragraph.length === 0) return
    blocks.push({ type: "paragraph", text: paragraph.join(" ") })
    paragraph = []
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const fence = line.match(/^`{3}([\w+-]*)\s*$/)
    if (fence) {
      flush()
      const code: string[] = []
      index += 1
      while (index < lines.length && !/^`{3}\s*$/.test(lines[index])) {
        code.push(lines[index])
        index += 1
      }
      blocks.push({ type: "code", language: fence[1] ?? "", code: code.join("\n") })
      continue
    }
    if (!line.trim()) {
      flush()
      continue
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/)
    if (heading) {
      flush()
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2] })
      continue
    }
    if (/^\s*(?:>|&gt;)\s?/.test(line)) {
      flush()
      const quote: string[] = []
      while (index < lines.length && /^\s*(?:>|&gt;)\s?/.test(lines[index])) {
        quote.push(lines[index].replace(/^\s*(?:>|&gt;)\s?/, ""))
        index += 1
      }
      index -= 1
      blocks.push({ type: "quote", text: quote.join(" ") })
      continue
    }
    if (/^---+$/.test(line) || /^\*\*\*+$/.test(line)) {
      flush()
      blocks.push({ type: "rule" })
      continue
    }
    const unordered = line.match(/^\s*[-*+]\s+(.*)$/)
    const ordered = line.match(/^\s*\d+\.\s+(.*)$/)
    if (unordered || ordered) {
      flush()
      const orderedList = Boolean(ordered)
      const items: string[] = []
      while (index < lines.length) {
        const nextUnordered = lines[index].match(/^\s*[-*+]\s+(.*)$/)
        const nextOrdered = lines[index].match(/^\s*\d+\.\s+(.*)$/)
        const item = orderedList ? nextOrdered : nextUnordered
        if (!item) break
        items.push(item[1] ?? "")
        index += 1
      }
      index -= 1
      blocks.push({ type: "list", ordered: orderedList, items })
      continue
    }
    paragraph.push(line)
  }
  flush()
  return blocks
}

