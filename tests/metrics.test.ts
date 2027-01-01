import { describe, expect, test } from "bun:test"
import { Database } from "bun:sqlite"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { inspectSession } from "../src/inspect"
import { formatAverage, formatBytes, formatPercent } from "../gui/lib/format"
import {
  average,
  bucketSum,
  callBuckets,
  chronological,
  latestAverage,
  movingAverageSeries,
  outputBuckets,
  rhythmBlocks,
  type MetricsTotals,
} from "../gui/lib/metrics-model"

describe("moving average", () => {
  test("uses the last 20 runs", () => {
    const values = Array.from({ length: 25 }, (_, index) => index + 1)
    expect(latestAverage(values, 20)).toBeCloseTo(10.5)
  })

  test("uses what exists when there are fewer than 20", () => {
    expect(latestAverage([2, 4, 6], 20)).toBe(4)
  })

  test("returns zero with no runs", () => {
    expect(latestAverage([], 20)).toBe(0)
    expect(movingAverageSeries([], 10)).toEqual([])
  })

  test("the series expands until filling the window", () => {
    const values = Array.from({ length: 12 }, (_, index) => index + 1)
    const series = movingAverageSeries(values, 10)
    expect(series[0]).toBe(1)
    expect(series[9]).toBeCloseTo(average(values.slice(0, 10)))
    expect(series[10]).toBeCloseTo(average(values.slice(1, 11)))
    expect(series[11]).toBeCloseTo(average(values.slice(2, 12)))
  })
})

describe("buckets", () => {
  test("the sum matches execs", () => {
    const totals: MetricsTotals = {
      execs: 10,
      calls: 21,
      single: 4,
      buckets: { one: 4, twoThree: 3, fourTen: 2, elevenPlus: 1 },
      parallel: 0,
      warns: 0,
      truncs: 0,
      errors: 0,
      bytesOut: 0,
    }
    expect(bucketSum(totals.buckets)).toBe(totals.execs)
    expect(callBuckets(totals).reduce((sum, bucket) => sum + bucket.count, 0)).toBe(totals.execs)
  })

  test("output uses the four ranges", () => {
    const rows = outputBuckets([
      { bytesOut: 512 },
      { bytesOut: 2048 },
      { bytesOut: 5000 },
      { bytesOut: 9000 },
    ])
    expect(rows.map((row) => row.count)).toEqual([1, 1, 1, 1])
  })

  test("rhythm separates error, parallel, single and multi", () => {
    const runs = [
      { calls: 1, loops: 0, parallel: false, status: "completed", created: 1 },
      { calls: 2, loops: 0, parallel: false, status: "completed", created: 2 },
      { calls: 3, loops: 0, parallel: true, status: "completed", created: 3 },
      { calls: 4, loops: 0, parallel: false, status: "error", created: 4 },
    ]
    const blocks = rhythmBlocks(runs, 2)
    expect(blocks[0]?.counts).toEqual({ error: 0, parallel: 0, single: 1, multi: 1 })
    expect(blocks[1]?.counts).toEqual({ error: 1, parallel: 1, single: 0, multi: 0 })
    expect(chronological([...runs].reverse(), 2).map((run) => run.created)).toEqual([3, 4])
  })
})

describe("number formatting", () => {
  test("average, rate and bytes", () => {
    expect(formatAverage(2.4)).toBe("2,4")
    expect(formatAverage(2)).toBe("2,0")
    expect(formatPercent(46.7)).toBe("47%")
    expect(formatBytes(401018)).toBe("392 KB")
  })
})

describe("RPC e SQL", () => {
  test("buckets and totals agree in the same session", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-metrics-"))
    const dbPath = join(dir, "metrics.db")
    const db = new Database(dbPath)
    try {
      db.exec(`
        CREATE TABLE session_v2 (
          id TEXT PRIMARY KEY,
          title TEXT,
          agent TEXT,
          parent_id TEXT,
          cost REAL,
          tokens_input INTEGER,
          tokens_output INTEGER,
          time_updated INTEGER
        );
        CREATE TABLE session_part (
          session_id TEXT,
          type TEXT,
          data TEXT,
          time_created INTEGER,
          message_id TEXT,
          ordinal INTEGER
        );
      `)
      db.query(
        "INSERT INTO session_v2 (id, title, agent, parent_id, cost, tokens_input, tokens_output, time_updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      ).run("ses_test", "Test session", "build", null, 0, 0, 0, 2000)

      const callCounts = [0, 1, 2, 3, 4, 11]
      for (const [index, calls] of callCounts.entries()) {
        const toolCalls = Array.from({ length: calls }, (_, call) => ({
          tool: "read",
          input: { path: `f${call}.md` },
        }))
        const code = toolCalls
          .map((_, call) => `await tools.read({ path: "f${call}.md" });`)
          .join("\n")
        const created = 1000 + index * 10
        const data = {
          id: `part_${index}`,
          time: { created, completed: created + 5 },
          name: "execute",
          state: {
            input: { code },
            content: [{ type: "text", text: `ok ${index}` }],
            status: "completed",
            metadata: { toolCalls },
          },
        }
        db.query(
          "INSERT INTO session_part (session_id, type, data, time_created, message_id, ordinal) VALUES (?, ?, ?, ?, ?, ?)",
        ).run("ses_test", "tool", JSON.stringify(data), created, `msg_${index}`, index)
      }

      const outcome = inspectSession({ sessionID: "ses_test", limit: 20, dbPath })
      expect(outcome.ok).toBe(true)
      if (!outcome.ok) return

      const totals = outcome.value.totals
      expect(totals.execs).toBe(6)
      expect(totals.calls).toBe(21)
      expect(totals.single).toBe(2)
      expect(totals.buckets).toEqual({ one: 2, twoThree: 2, fourTen: 1, elevenPlus: 1 })
      expect(bucketSum(totals.buckets)).toBe(totals.execs)

      const direct = db
        .query<{
          execs: number
          one: number
          twoThree: number
          fourTen: number
          elevenPlus: number
        }>(`
          WITH base AS (
            SELECT
              json_extract(data, '$.state.metadata.toolCalls') AS calls_json,
              COALESCE(json_extract(data, '$.state.input.code'), '') AS code
            FROM session_part
            WHERE session_id = ? AND type = 'tool' AND json_extract(data, '$.name') = 'execute'
          ),
          calc AS (
            SELECT
              CASE
                WHEN calls_json IS NOT NULL AND json_valid(calls_json) AND json_type(calls_json) = 'array'
                  THEN json_array_length(calls_json)
                ELSE (length(code) - length(replace(code, 'tools.', ''))) / 6
              END AS calls
            FROM base
          )
          SELECT
            COUNT(*) AS execs,
            COALESCE(SUM(CASE WHEN calls <= 1 THEN 1 ELSE 0 END), 0) AS one,
            COALESCE(SUM(CASE WHEN calls BETWEEN 2 AND 3 THEN 1 ELSE 0 END), 0) AS twoThree,
            COALESCE(SUM(CASE WHEN calls BETWEEN 4 AND 10 THEN 1 ELSE 0 END), 0) AS fourTen,
            COALESCE(SUM(CASE WHEN calls >= 11 THEN 1 ELSE 0 END), 0) AS elevenPlus
          FROM calc
        `)
        .get("ses_test")

      expect(direct).not.toBeNull()
      if (!direct) return
      expect(direct.execs).toBe(totals.execs)
      expect(direct.one).toBe(totals.buckets.one)
      expect(direct.twoThree).toBe(totals.buckets.twoThree)
      expect(direct.fourTen).toBe(totals.buckets.fourTen)
      expect(direct.elevenPlus).toBe(totals.buckets.elevenPlus)
    } finally {
      db.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
