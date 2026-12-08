import { describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { captureInsight } from "../src/insights"
import type { ChatRequest, ChatResult } from "../src/chat"

function request(question: string): ChatRequest {
  return {
    sessionID: "ses_test",
    runID: "run_1",
    history: [{ role: "user", content: question }],
  }
}

function result(reply: string): ChatResult {
  return {
    reply,
    kind: "duvida",
    issue: null,
    usage: { input: 10, output: 5 },
  }
}

describe("captura de insights", () => {
  test("duas chamadas geram duas linhas", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-insights-"))
    const path = join(dir, "insights.jsonl")
    try {
      expect(captureInsight(request("primeira"), result("resposta 1"), { path })).toBe(true)
      expect(captureInsight(request("segunda"), result("resposta 2"), { path })).toBe(true)
      const lines = readFileSync(path, "utf8").trim().split("\n")
      expect(lines).toHaveLength(2)
      expect(JSON.parse(lines[0]).question).toBe("primeira")
      expect(JSON.parse(lines[1]).reply).toBe("resposta 2")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("rotaciona ao passar do limite forçado", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-insights-"))
    const path = join(dir, "insights.jsonl")
    try {
      expect(captureInsight(request("primeira"), result("resposta longa o bastante"), { path, maxBytes: 10 })).toBe(true)
      expect(captureInsight(request("segunda"), result("resposta 2"), { path, maxBytes: 10 })).toBe(true)
      expect(existsSync(`${path}.1`)).toBe(true)
      expect(readFileSync(`${path}.1`, "utf8").trim().split("\n")).toHaveLength(1)
      expect(readFileSync(path, "utf8").trim().split("\n")).toHaveLength(1)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("falha de escrita não lança nem quebra a resposta", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-insights-"))
    const blocker = join(dir, "blocked")
    try {
      writeFileSync(blocker, "arquivo")
      expect(() => captureInsight(request("pergunta"), result("resposta"), { path: join(blocker, "insights.jsonl") })).not.toThrow()
      expect(captureInsight(request("pergunta"), result("resposta"), { path: join(blocker, "insights.jsonl") })).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("trunca pergunta e resposta e reduz issue a título e label", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-insights-"))
    const path = join(dir, "insights.jsonl")
    try {
      const question = "q".repeat(400)
      const reply = "r".repeat(5000)
      captureInsight(request(question), {
        reply,
        kind: "pedido",
        issue: { title: "Título", body: "corpo longo", label: "feature" },
        usage: { input: 1, output: 2 },
      }, { path })
      const row = JSON.parse(readFileSync(path, "utf8").trim())
      expect(row.question).toHaveLength(300)
      expect(row.reply).toHaveLength(4096)
      expect(row.issue).toEqual({ title: "Título", label: "feature" })
      expect(row.kind).toBe("pedido")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
