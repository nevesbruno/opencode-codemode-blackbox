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
    session: { id: "ses_test", title: "Test session", agent: "build" },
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
      script: `const a = 1\n${"x".repeat(5000)}\nTAIL_THAT_MUST_NOT_APPEAR`,
      output: `output\n${"y".repeat(3000)}\nTAIL_OUTPUT`,
      tools: [
        { name: "read", count: 2 },
        { name: "edit", count: 1 },
      ],
    },
    totals,
  }
}

describe("dossier", () => {
  test("cuts script at 4 KB and output at 2 KB with marker", () => {
    const dossier = buildDossier(dossierInput())
    expect(dossier).toContain("[... cut ...]")
    expect(dossier).not.toContain("TAIL_THAT_MUST_NOT_APPEAR")
    expect(dossier).not.toContain("TAIL_OUTPUT")
    expect(dossier).toContain("read (2)")
    expect(dossier).toContain("run range: 4 to 10")
    expect(dossier).toContain("single-call rate: 20%")
    expect(truncateWithMarker("abcdef", 6)).toBe("abcdef")
    const cut = truncateWithMarker("abcdefghijklmnopqrstuvwxyz", 20)
    expect(cut.length).toBeLessThanOrEqual(20)
    expect(cut).toContain("[... cut ...]")
  })
})

describe("history", () => {
  test("above 12 summarizes older ones and keeps 8 recent", async () => {
    const messages: ChatMessage[] = Array.from({ length: 13 }, (_, index) => ({
      role: index % 2 === 0 ? "user" : "assistant",
      content: `message ${index + 1}`,
    }))
    let older: readonly ChatMessage[] = []
    const result = await prepareHistory(messages, "old summary", async (messages) => {
      older = messages
      return "new summary"
    })
    expect(older).toHaveLength(5)
    expect(older[0]?.content).toBe("message 1")
    expect(result.recent).toHaveLength(8)
    expect(result.recent[0]?.content).toBe("message 6")
    expect(result.summary).toBe("new summary")
  })

  test("up to 12 keeps the conversation and does not call the summarizer", async () => {
    const messages: ChatMessage[] = [{ role: "user", content: "hi" }]
    let called = false
    const result = await prepareHistory(messages, "previous", async () => {
      called = true
      return "new"
    })
    expect(called).toBe(false)
    expect(result.recent).toEqual(messages)
    expect(result.summary).toBe("previous")
  })
})

describe("response", () => {
  test("invalid JSON falls back to question without issue", () => {
    const parsed = parseChatResponse("free answer", { input: 10, output: 4 })
    expect(parsed.reply).toBe("free answer")
    expect(parsed.kind).toBe("duvida")
    expect(parsed.issue).toBeNull()
    expect(parsed.usage).toEqual({ input: 10, output: 4 })
  })

  test("valid JSON preserves request and issue", () => {
    const parsed = parseChatResponse(
      JSON.stringify({
        reply: "clear request",
        kind: "pedido",
        issue: { title: "Title", body: "Body", label: "bug" },
      }),
    )
    expect(parsed.kind).toBe("pedido")
    expect(parsed.issue?.label).toBe("bug")
  })

  test("invalid label discards the issue", () => {
    const parsed = parseChatResponse(
      JSON.stringify({
        reply: "request",
        kind: "pedido",
        issue: { title: "Title", body: "Body", label: "other" },
      }),
    )
    expect(parsed.kind).toBe("pedido")
    expect(parsed.issue).toBeNull()
  })
})

describe("issue", () => {
  test("URL fits in 7 KB and marks the cut", () => {
    const url = buildIssueUrl({
      title: "Long issue title",
      body: "x".repeat(20_000),
      label: "feature",
    })
    expect(url.length).toBeLessThanOrEqual(7000)
    const body = new URL(url).searchParams.get("body") ?? ""
    expect(body).toContain("[... cut ...]")
    expect(new URL(url).searchParams.get("labels")).toBe("feature,triagem")
  })
})

describe("suggestions", () => {
  test("derives from the run", () => {
    expect(suggestionsForRun({ calls: 4, trunc: false })[0]).toBe("why 4 calls?")
    expect(suggestionsForRun({ calls: 1, trunc: true })[0]).toBe("why only 1 call?")
    expect(suggestionsForRun({ calls: 1, trunc: true })[1]).toContain("truncated")
  })
})
