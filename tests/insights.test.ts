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

describe("insight capture", () => {
  test("two calls generate two lines", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-insights-"))
    const path = join(dir, "insights.jsonl")
    try {
      expect(captureInsight(request("first"), result("answer 1"), { path })).toBe(true)
      expect(captureInsight(request("second"), result("answer 2"), { path })).toBe(true)
      const lines = readFileSync(path, "utf8").trim().split("\n")
      expect(lines).toHaveLength(2)
      expect(JSON.parse(lines[0]).question).toBe("first")
      expect(JSON.parse(lines[1]).reply).toBe("answer 2")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("rotates when passing the forced limit", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-insights-"))
    const path = join(dir, "insights.jsonl")
    try {
      expect(captureInsight(request("first"), result("answer long enough"), { path, maxBytes: 10 })).toBe(true)
      expect(captureInsight(request("second"), result("answer 2"), { path, maxBytes: 10 })).toBe(true)
      expect(existsSync(`${path}.1`)).toBe(true)
      expect(readFileSync(`${path}.1`, "utf8").trim().split("\n")).toHaveLength(1)
      expect(readFileSync(path, "utf8").trim().split("\n")).toHaveLength(1)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("write failure does not throw or break the response", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-insights-"))
    const blocker = join(dir, "blocked")
    try {
      writeFileSync(blocker, "file")
      expect(() => captureInsight(request("question"), result("answer"), { path: join(blocker, "insights.jsonl") })).not.toThrow()
      expect(captureInsight(request("question"), result("answer"), { path: join(blocker, "insights.jsonl") })).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("truncates question and answer and reduces issue to title and label", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-insights-"))
    const path = join(dir, "insights.jsonl")
    try {
      const question = "q".repeat(400)
      const reply = "r".repeat(5000)
      captureInsight(request(question), {
        reply,
        kind: "pedido",
        issue: { title: "Title", body: "long body", label: "feature" },
        usage: { input: 1, output: 2 },
      }, { path })
      const row = JSON.parse(readFileSync(path, "utf8").trim())
      expect(row.question).toHaveLength(300)
      expect(row.reply).toHaveLength(4096)
      expect(row.issue).toEqual({ title: "Title", label: "feature" })
      expect(row.kind).toBe("pedido")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
