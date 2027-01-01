import { describe, expect, test } from "bun:test"
import { Database } from "bun:sqlite"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { runSeminar } from "../scripts/seminar"

const NOW = new Date("2026-12-07T12:00:00.000Z")
const DAY = 24 * 60 * 60 * 1000

function makeDb(
  path: string,
  runs: { id: string; created: number; calls: number; script: string; gate: boolean; status?: string }[],
): void {
  const db = new Database(path)
  try {
    db.exec(`
      CREATE TABLE session_v2 (id TEXT PRIMARY KEY, agent TEXT);
      CREATE TABLE session_part (session_id TEXT, type TEXT, data TEXT, time_created INTEGER);
    `)
    db.query("INSERT INTO session_v2 (id, agent) VALUES (?, ?)").run("ses_test", "build")
    for (const run of runs) {
      const calls = Array.from({ length: run.calls }, (_, index) => ({ tool: "read", input: { path: `f${index}.md` } }))
      const data = {
        id: run.id,
        time: { created: run.created, completed: run.created + 10 },
        name: "execute",
        state: {
          input: { code: run.script },
          content: [{ type: "text", text: "ok" }],
          status: run.status ?? "completed",
          metadata: { toolCalls: calls },
        },
      }
      db.query("INSERT INTO session_part (session_id, type, data, time_created) VALUES (?, ?, ?, ?)").run(
        "ses_test",
        "tool",
        JSON.stringify(data),
        run.created,
      )
    }
  } finally {
    db.close()
  }
}

function insight(index: number, text: string): string {
  return JSON.stringify({
    ts: new Date(NOW.getTime() - DAY).toISOString(),
    sessionID: "ses_test",
    runID: `run_${index}`,
    kind: "duvida",
    question: text,
    reply: text,
    issue: null,
  })
}

describe("seminar", () => {
  test("six fixed-wait insights point to the bucket and runs", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-seminar-"))
    const insightsPath = join(dir, "insights.jsonl")
    const dbPath = join(dir, "opencode.db")
    try {
      writeFileSync(insightsPath, Array.from({ length: 6 }, (_, index) => insight(index + 1, "fixed wait in script")).join("\n"))
      makeDb(dbPath, [
        { id: "run_1", created: NOW.getTime() - DAY, calls: 1, script: "await tools.read({ path: 'a' })", gate: false },
      ])
      const result = runSeminar({ insightsPath, dbPath, outDir: join(dir, "seminar"), now: NOW })
      expect(result.mode).toBe("insights")
      expect(result.leader).toBe("fixed wait")
      expect(result.content).toContain("fixed wait (6)")
      expect(result.content).toContain("6 occurrences")
      expect(result.content).toContain("run_1")
      expect(result.content).toContain("Candidate change")
      expect(result.path.endsWith("2026-12-07.md")).toBe(true)
      expect(result.content).not.toContain("Aborts in window")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("aborted execute stays out of metrics and the aborts line appears", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-seminar-"))
    const insightsPath = join(dir, "insights.jsonl")
    const dbPath = join(dir, "opencode.db")
    try {
      writeFileSync(insightsPath, "")
      makeDb(dbPath, [
        { id: "ok_1", created: NOW.getTime() - DAY, calls: 2, script: "await tools.read({ path: 'a' })", gate: false },
        {
          id: "abort_1",
          created: NOW.getTime() - DAY,
          calls: 9,
          script: "const t = await tools.shell({ command: 'npm test' })\nif (t.exitCode !== 0) return t",
          gate: true,
          status: "error",
        },
      ])
      const result = runSeminar({ insightsPath, dbPath, outDir: join(dir, "seminar"), now: NOW })
      expect(result.content).toContain("Aborts in window: 1 (outside metrics).")
      expect(result.content).toContain("| build | 1 | 0 | 0% | 0% | 0% | 0% | 2,0 | 0 |")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("without insights falls back to direct script analysis", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-seminar-"))
    const insightsPath = join(dir, "insights.jsonl")
    const dbPath = join(dir, "opencode.db")
    try {
      writeFileSync(insightsPath, "")
      makeDb(
        dbPath,
        Array.from({ length: 4 }, (_, index) => ({
          id: `edit_${index}`,
          created: NOW.getTime() - DAY,
          calls: 1,
          script: "await tools.edit({ path: 'a.md' })",
          gate: false,
        })),
      )
      const result = runSeminar({ insightsPath, dbPath, outDir: join(dir, "seminar"), now: NOW })
      expect(result.mode).toBe("scripts")
      expect(result.content).toContain("Direct script analysis")
      expect(result.content).toContain("edit without gate")
      expect(result.content).toContain("edit_0")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("fewer than 3 occurrences does not propose change", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-seminar-"))
    const insightsPath = join(dir, "insights.jsonl")
    try {
      writeFileSync(insightsPath, [insight(1, "fixed wait"), insight(2, "fixed wait")].join("\n"))
      const result = runSeminar({
        insightsPath,
        dbPath: join(dir, "missing.db"),
        outDir: join(dir, "seminar"),
        now: NOW,
      })
      expect(result.mode).toBe("insights")
      expect(result.leader).toBeNull()
      expect(result.content).toContain("No dominant pattern")
      expect(result.content).not.toContain("Candidate change")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("edit without gate counts 1 to 4 calls and ignores gated runs", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-seminar-"))
    const insightsPath = join(dir, "insights.jsonl")
    const dbPath = join(dir, "opencode.db")
    try {
      writeFileSync(insightsPath, "")
      makeDb(dbPath, [
        { id: "edit_1", created: NOW.getTime() - DAY, calls: 1, script: "await tools.edit({ path: 'a.ts' })", gate: false },
        {
          id: "edit_2",
          created: NOW.getTime() - DAY,
          calls: 2,
          script: 'await tools["edit"]({ path: "b.ts" })',
          gate: false,
        },
        {
          id: "edit_3",
          created: NOW.getTime() - DAY,
          calls: 3,
          script: "await tools.write({ path: 'c.ts', content: 'x' })",
          gate: false,
        },
        {
          id: "edit_4",
          created: NOW.getTime() - DAY,
          calls: 4,
          script: 'await tools["write"]({ path: "d.ts", content: "x" })',
          gate: false,
        },
        {
          id: "gated",
          created: NOW.getTime() - DAY,
          calls: 1,
          script:
            "await tools.edit({ path: 'e.ts' })\nconst t = await tools.shell({ command: 'npm test' })\nif (t.exitCode !== 0) return t",
          gate: true,
        },
      ])
      const result = runSeminar({ insightsPath, dbPath, outDir: join(dir, "seminar"), now: NOW })
      expect(result.mode).toBe("scripts")
      expect(result.content).toContain("edit without gate (4)")
      expect(result.content).not.toContain("two sequential calls")
      expect(result.leader).toBe("edit without gate")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("two edit scripts without gate do not form a dominant pattern", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-seminar-"))
    const insightsPath = join(dir, "insights.jsonl")
    const dbPath = join(dir, "opencode.db")
    try {
      writeFileSync(insightsPath, "")
      makeDb(dbPath, [
        { id: "edit_1", created: NOW.getTime() - DAY, calls: 1, script: "await tools.edit({ path: 'a.ts' })", gate: false },
        { id: "edit_2", created: NOW.getTime() - DAY, calls: 2, script: "await tools.edit({ path: 'b.ts' })", gate: false },
      ])
      const result = runSeminar({ insightsPath, dbPath, outDir: join(dir, "seminar"), now: NOW })
      expect(result.mode).toBe("scripts")
      expect(result.leader).toBeNull()
      expect(result.content).toContain("No dominant pattern")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
