import { describe, expect, test } from "bun:test"
import {
  buildDossier,
  buildIssueUrl,
  parseChatResponse,
  prepareHistory,
  suggestionsForRun,
  truncateWithMarker,
  type ChatMessage,
  type DossierInput,
} from "../src/triage"

const totals: DossierInput["totals"] = {
  execs: 10,
  calls: 24,
  single: 2,
  buckets: { one: 2, twoThree: 3, fourTen: 4, elevenPlus: 1 },
  parallel: 2,
  loops: 1,
  gates: 1,
  warns: 0,
  truncs: 0,
  errors: 0,
  bytesOut: 9000,
  ms: 5000,
}

function dossierInput(): DossierInput {
  return {
    session: { id: "ses_test", title: "Sessão de teste", agent: "build" },
    run: {
      id: "run_test",
      created: 1_700_000_000_000,
      calls: 4,
      loops: 0,
      parallel: true,
      gate: false,
      bytesOut: 1234,
      ms: 880,
      status: "completed",
      script: `const a = 1\n${"x".repeat(5000)}\nTAIL_QUE_NAO_DEVE_APARECER`,
      output: `saída\n${"y".repeat(3000)}\nTAIL_SAIDA`,
      tools: [
        { name: "read", count: 2 },
        { name: "edit", count: 1 },
      ],
    },
    totals,
  }
}

describe("dossiê", () => {
  test("corta script em 4 KB e saída em 2 KB com marcador", () => {
    const dossier = buildDossier(dossierInput())
    expect(dossier).toContain("[... cortado ...]")
    expect(dossier).not.toContain("TAIL_QUE_NAO_DEVE_APARECER")
    expect(dossier).not.toContain("TAIL_SAIDA")
    expect(dossier).toContain("read (2)")
    expect(dossier).toContain("faixa da execução: 4 a 10")
    expect(dossier).toContain("taxa de 1 chamada: 20%")
    expect(truncateWithMarker("abcdef", 6)).toBe("abcdef")
    const cut = truncateWithMarker("abcdefghijklmnopqrstuvwxyz", 20)
    expect(cut.length).toBeLessThanOrEqual(20)
    expect(cut).toContain("[... cortado ...]")
  })
})

describe("histórico", () => {
  test("acima de 12 resume as antigas e mantém 8 recentes", async () => {
    const messages: ChatMessage[] = Array.from({ length: 13 }, (_, index) => ({
      role: index % 2 === 0 ? "user" : "assistant",
      content: `mensagem ${index + 1}`,
    }))
    let older: readonly ChatMessage[] = []
    const result = await prepareHistory(messages, "resumo antigo", async (messages) => {
      older = messages
      return "resumo novo"
    })
    expect(older).toHaveLength(5)
    expect(older[0]?.content).toBe("mensagem 1")
    expect(result.recent).toHaveLength(8)
    expect(result.recent[0]?.content).toBe("mensagem 6")
    expect(result.summary).toBe("resumo novo")
  })

  test("até 12 mantém a conversa e não chama o resumidor", async () => {
    const messages: ChatMessage[] = [{ role: "user", content: "oi" }]
    let called = false
    const result = await prepareHistory(messages, "anterior", async () => {
      called = true
      return "novo"
    })
    expect(called).toBe(false)
    expect(result.recent).toEqual(messages)
    expect(result.summary).toBe("anterior")
  })
})

describe("resposta", () => {
  test("JSON inválido cai em dúvida sem issue", () => {
    const parsed = parseChatResponse("resposta livre", { input: 10, output: 4 })
    expect(parsed.reply).toBe("resposta livre")
    expect(parsed.kind).toBe("duvida")
    expect(parsed.issue).toBeNull()
    expect(parsed.usage).toEqual({ input: 10, output: 4 })
  })

  test("JSON válido preserva pedido e issue", () => {
    const parsed = parseChatResponse(
      JSON.stringify({
        reply: "pedido claro",
        kind: "pedido",
        issue: { title: "Título", body: "Corpo", label: "bug" },
      }),
    )
    expect(parsed.kind).toBe("pedido")
    expect(parsed.issue?.label).toBe("bug")
  })

  test("label inválida descarta a issue", () => {
    const parsed = parseChatResponse(
      JSON.stringify({
        reply: "pedido",
        kind: "pedido",
        issue: { title: "Título", body: "Corpo", label: "outra" },
      }),
    )
    expect(parsed.kind).toBe("pedido")
    expect(parsed.issue).toBeNull()
  })
})

describe("issue", () => {
  test("URL cabe em 7 KB e marca o corte", () => {
    const url = buildIssueUrl({
      title: "Título longo da issue",
      body: "x".repeat(20_000),
      label: "feature",
    })
    expect(url.length).toBeLessThanOrEqual(7000)
    const body = new URL(url).searchParams.get("body") ?? ""
    expect(body).toContain("[... cortado ...]")
    expect(new URL(url).searchParams.get("labels")).toBe("feature,triagem")
  })
})

describe("sugestões", () => {
  test("deriva da execução", () => {
    expect(suggestionsForRun({ calls: 4, trunc: false })[0]).toBe("por que 4 chamadas?")
    expect(suggestionsForRun({ calls: 1, trunc: true })[0]).toBe("por que só 1 chamada?")
    expect(suggestionsForRun({ calls: 1, trunc: true })[1]).toContain("truncado")
  })
})
