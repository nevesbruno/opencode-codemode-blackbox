import { describe, expect, test } from "bun:test"
import { renderMarkdown } from "../src/gui/markdown"

describe("renderMarkdown", () => {
  test("renderiza títulos de seção e subtítulo", () => {
    const html = renderMarkdown("## O que aconteceu\n\n### Detalhe")
    expect(html).toContain("<h3>O que aconteceu</h3>")
    expect(html).toContain("<h4>Detalhe</h4>")
  })

  test("renderiza negrito, itálico e código inline", () => {
    const html = renderMarkdown("**forte** e *leve* com `run.calls` no texto")
    expect(html).toContain("<strong>forte</strong>")
    expect(html).toContain("<em>leve</em>")
    expect(html).toContain("<code>run.calls</code>")
  })

  test("renderiza bloco com cerca, linguagem e botão copiar", () => {
    const html = renderMarkdown('```ts\nconst a = 1 < 2\n```')
    expect(html).toContain('class="bb-adv-md-code"')
    expect(html).toContain("<span>ts</span>")
    expect(html).toContain("data-md-copy")
    expect(html).toContain("const a = 1 &lt; 2")
  })

  test("renderiza listas ordenadas e não ordenadas", () => {
    const html = renderMarkdown("- um\n- dois\n\n1. primeiro\n2. segundo")
    expect(html).toContain("<ul><li>um</li><li>dois</li></ul>")
    expect(html).toContain("<ol><li>primeiro</li><li>segundo</li></ol>")
  })

  test("renderiza citação", () => {
    const html = renderMarkdown("> fato do dossiê")
    expect(html).toContain("<blockquote>fato do dossiê</blockquote>")
  })

  test("renderiza link externo", () => {
    const html = renderMarkdown("[abrir](https://example.com/a?b=1)")
    expect(html).toContain('href="https://example.com/a?b=1"')
    expect(html).toContain('data-external="true"')
  })

  test("escapa HTML injetado antes de formatar", () => {
    const html = renderMarkdown('<img src=x onerror="alert(1)"> <script>alert(2)</script>')
    expect(html).not.toContain("<img")
    expect(html).not.toContain("<script")
    expect(html).toContain("&lt;img")
    expect(html).toContain("&lt;script&gt;")
  })

  test("mantém texto longo sem formatação num parágrafo", () => {
    const text = "palavra ".repeat(160).trim()
    const html = renderMarkdown(text)
    expect(html.startsWith("<p>")).toBe(true)
    expect(html.endsWith("</p>")).toBe(true)
    expect(html).not.toContain("<h3>")
  })

  test("renderiza resposta de 900 caracteres com três seções", () => {
    const reply = [
      "## O que aconteceu",
      "A execução fez 10 chamadas em sequência. O script repetiu o mesmo shell seis vezes. Nenhuma leitura foi agrupada.",
      "## O que custou",
      "Cada chamada refez a descoberta do ambiente. O fan-out ficou de fora e o gate só apareceu no fim.",
      "## O que faria diferente",
      "- Agrupar as leituras independentes num único fan-out.",
      "- Rodar o gate uma vez, no fim, com a saída truncada.",
      "- Editar e verificar no mesmo execute.",
      "O dossiê mostra shell (6), write (2), Bun (1) e fetch (1). O campo `paralelo` indica que o custo veio da repetição, não do número de ferramentas.",
      "A correção é estrutural: menos idas e voltas, mais trabalho por script. ".repeat(5),
    ].join("\n\n")
    expect(reply.length).toBeGreaterThan(900)
    const html = renderMarkdown(reply)
    expect(html.match(/<h3>/g)?.length).toBe(3)
    expect(html).toContain("<ul>")
    expect(html).toContain("<code>")
    expect(html).not.toContain("##")
  })
})
