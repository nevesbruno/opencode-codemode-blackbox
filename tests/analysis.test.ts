import { describe, expect, test } from "bun:test"
import {
  analyze,
  chartSeries,
  filterLabel,
  filterRuns,
  matchesChip,
  matchesFilter,
  metricText,
  metricValue,
  statusChips,
  statusId,
  statusLabel,
  statusTone,
} from "../gui/lib/analysis"
import type { Run } from "../gui/lib/model"

function run(over: Partial<Run>): Run {
  return {
    id: "run",
    created: 1000,
    completed: 2000,
    ms: 500,
    calls: 1,
    loops: 0,
    parallel: false,
    gate: false,
    status: "ok",
    bytesOut: 2048,
    warn: false,
    trunc: false,
    kind: "discover",
    label: "read",
    script: "",
    output: "",
    error: null,
    ...over,
  }
}

const runs: Run[] = [
  run({ id: "a", calls: 1, ms: 100, bytesOut: 500, status: "ok", kind: "discover", label: "rg" }),
  run({ id: "b", calls: 4, ms: 1200, bytesOut: 9000, status: "ok", kind: "edit", loops: 1, label: "edit x" }),
  run({ id: "c", calls: 2, ms: 3000, bytesOut: 15000, status: "error", kind: "verify", label: "bun test", error: "failed" }),
  run({ id: "d", calls: 12, ms: 900, bytesOut: 3000, status: "ok", kind: "verify", gate: true, label: "gate" }),
  run({ id: "e", calls: 3, ms: 600, bytesOut: 1200, status: "ok", kind: "edit", parallel: true, label: "edit y" }),
  run({ id: "f", calls: 2, ms: 400, bytesOut: 800, status: "ok", kind: "verify", trunc: true, label: "bun test" }),
]

describe("analysis filters", () => {
  test("bucket and status filter correctly", () => {
    expect(runs.filter((r) => matchesFilter(r, { kind: "calls", id: "one" })).map((r) => r.id)).toEqual(["a"])
    expect(runs.filter((r) => matchesFilter(r, { kind: "calls", id: "elevenPlus" })).map((r) => r.id)).toEqual(["d"])
    expect(runs.filter((r) => matchesFilter(r, { kind: "output", id: "eightPlus" })).map((r) => r.id)).toEqual(["b", "c"])
    expect(runs.filter((r) => matchesFilter(r, { kind: "status", id: "error" })).map((r) => r.id)).toEqual(["c"])
    expect(runs.filter((r) => matchesFilter(r, { kind: "status", id: "parallel" })).map((r) => r.id)).toEqual(["e"])
    expect(runs.filter((r) => matchesFilter(r, { kind: "phase", id: "edit" })).map((r) => r.id)).toEqual(["b", "e"])
  })

  test("all scope ignores the filter", () => {
    const filter = { kind: "calls" as const, id: "one" }
    expect(filterRuns(runs, filter, "all")).toHaveLength(runs.length)
    expect(filterRuns(runs, filter, "filter")).toHaveLength(1)
    expect(filterRuns(runs, null, "filter")).toHaveLength(runs.length)
  })

  test("slice labels", () => {
    expect(filterLabel({ kind: "calls", id: "fourTen" })).toBe("4 to 10 calls")
    expect(filterLabel({ kind: "output", id: "underOne" })).toBe("output up to 1 KB")
    expect(filterLabel({ kind: "status", id: "error" })).toBe("errors")
    expect(filterLabel({ kind: "phase", id: "discover" })).toBe("phase discovery")
  })
})

describe("analysis status", () => {
  test("status prioritizes error, loop, truncated, parallel and gate", () => {
    expect(statusId(runs[2])).toBe("error")
    expect(statusId(runs[1])).toBe("loop")
    expect(statusId(runs[5])).toBe("trunc")
    expect(statusId(runs[4])).toBe("parallel")
    expect(statusId(runs[3])).toBe("gate")
    expect(statusLabel(runs[0])).toBe("completed")
    expect(statusTone(runs[2])).toBe("danger")
    expect(statusTone(runs[3])).toBe("success")
  })

  test("chips count by status", () => {
    const chips = statusChips(runs)
    expect(chips.find((c) => c.id === "all")?.count).toBe(6)
    expect(chips.find((c) => c.id === "error")?.count).toBe(1)
    expect(chips.find((c) => c.id === "loop")?.count).toBe(1)
    expect(chips.find((c) => c.id === "parallel")?.count).toBe(1)
    expect(runs.filter((r) => matchesChip(r, "gate")).map((r) => r.id)).toEqual(["d"])
  })
})

describe("analysis stats", () => {
  test("derives totals, peaks and phases", () => {
    const stats = analyze(runs)
    expect(stats.execs).toBe(6)
    expect(stats.calls).toBe(24)
    expect(stats.ms).toBe(6200)
    expect(stats.errors).toBe(1)
    expect(stats.loops).toBe(1)
    expect(stats.truncs).toBe(1)
    expect(stats.gates).toBe(1)
    expect(stats.parallels).toBe(1)
    expect(stats.single).toBe(1)
    expect(stats.peakCalls?.id).toBe("d")
    expect(stats.slowest?.id).toBe("c")
    expect(stats.biggest?.id).toBe("c")
    expect(stats.phases.discover).toBe(1)
    expect(stats.phases.edit).toBe(2)
    expect(stats.phases.verify).toBe(2)
    expect(stats.phases.error).toBe(1)
  })

  test("chart series with moving average of 4", () => {
    const chart = chartSeries(runs, "calls")
    expect(chart.window).toBe(4)
    expect(chart.values).toEqual([1, 4, 2, 12, 3, 2])
    expect(chart.ma[0]).toBe(1)
    expect(chart.ma[1]).toBe(2.5)
    expect(chart.ma[3]).toBe(4.75)
    expect(chart.max).toBe(12)
    expect(metricValue(runs[1], "ms")).toBe(1200)
    expect(metricText(runs[1], "bytesOut")).toBe("8,8 KB")
  })
})
