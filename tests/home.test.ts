import { describe, expect, test } from "bun:test"
import { formatMsParts } from "../gui/lib/format"
import { durationBars, durationScale, errorAlert, homeStats, loopAlert, maxCallsRun } from "../gui/lib/home"
import type { Run } from "../gui/lib/model"

function run(over: Partial<Run>): Run {
  return {
    id: "run",
    created: 1,
    completed: 2,
    ms: 10,
    calls: 1,
    loops: 0,
    parallel: false,
    gate: false,
    status: "ok",
    bytesOut: 0,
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

const TOTALS = {
  execs: 14,
  single: 9,
  errors: 3,
  loops: 2,
  truncs: 1,
  bytesOut: 128 * 1024,
  ms: 42_100,
}

describe("homeStats", () => {
  test("kpis derivados dos totais e das execuções", () => {
    const stats = homeStats(TOTALS, [
      run({ id: "a", ms: 1200, bytesOut: 2048, calls: 2 }),
      run({ id: "b", ms: 8400, bytesOut: 22_800, calls: 5 }),
      run({ id: "c", ms: null, bytesOut: 500, calls: 1 }),
    ])
    expect(stats.execs).toBe(14)
    expect(stats.single).toBe(9)
    expect(stats.singleShare).toBeCloseTo((9 / 14) * 100, 5)
    expect(stats.errors).toBe(3)
    expect(stats.loops).toBe(2)
    expect(stats.truncs).toBe(1)
    expect(stats.totalMs).toBe(42_100)
    expect(stats.averageMs).toBeCloseTo(42_100 / 14, 5)
    expect(stats.maxMs).toBe(8400)
    expect(stats.maxBytes).toBe(22_800)
    expect(stats.totalBytes).toBe(128 * 1024)
    expect(stats.medianCalls).toBe(2)
    expect(stats.maxCalls).toBe(5)
  })

  test("mediana e maximo de chamadas vem dos totais da sessao", () => {
    const stats = homeStats(
      { execs: 4, single: 1, errors: 0, loops: 0, truncs: 0, bytesOut: 0, ms: 0, medianCalls: 2.5, maxCalls: 9 },
      [run({ id: "a", calls: 1 }), run({ id: "b", calls: 3 })],
    )
    expect(stats.medianCalls).toBe(2.5)
    expect(stats.maxCalls).toBe(9)
  })

  test("sessão vazia não divide por zero", () => {
    const stats = homeStats({ execs: 0, single: 0, errors: 0, loops: 0, truncs: 0, bytesOut: 0, ms: 0 }, [])
    expect(stats.singleShare).toBe(0)
    expect(stats.averageMs).toBe(0)
    expect(stats.maxMs).toBe(0)
    expect(stats.maxBytes).toBe(0)
    expect(stats.medianCalls).toBe(0)
    expect(stats.maxCalls).toBe(0)
  })
})

describe("loopAlert", () => {
  test("aponta a execução com mais loops e usa a contagem dela", () => {
    const runs = [
      run({ id: "a", loops: 0 }),
      run({ id: "b", loops: 2, label: "edit billing.ts · 4 chamadas" }),
      run({ id: "c", loops: 1, label: "edit invoice.ts" }),
    ]
    expect(loopAlert(runs)).toEqual({ count: 2, runId: "b", label: "edit billing.ts" })
  })

  test("alerta usa o loop da linha que abre", () => {
    const runs = [run({ id: "a", loops: 1, label: "edit a" }), run({ id: "b", loops: 1, label: "edit b" })]
    expect(loopAlert(runs)).toEqual({ count: 1, runId: "a", label: "edit a" })
  })

  test("sem loop não há alerta", () => {
    expect(loopAlert([run({ id: "a", loops: 0 })])).toBeNull()
  })
})

describe("maxCallsRun", () => {
  test("escolhe a execucao com mais chamadas", () => {
    const runs = [run({ id: "a", calls: 2 }), run({ id: "b", calls: 8 }), run({ id: "c", calls: 1 })]
    expect(maxCallsRun(runs, 8)).toBe("b")
  })

  test("sem execucoes nao ha alvo", () => {
    expect(maxCallsRun([], 0)).toBeNull()
  })
})

describe("errorAlert", () => {
  test("aponta a primeira execução com erro", () => {
    const runs = [
      run({ id: "a", status: "completed" }),
      run({ id: "b", status: "error", error: "Tool execution interrupted", label: "execute" }),
    ]
    expect(errorAlert(runs)).toEqual({ runId: "b", label: "execute", message: "Tool execution interrupted" })
  })

  test("sem erro não há alerta", () => {
    expect(errorAlert([run({ id: "a", status: "completed", error: null })])).toBeNull()
  })
})

describe("durationBars", () => {
  test("escala proporcional pela raiz com piso de 8", () => {
    expect(durationScale(8400, 8400)).toBe(100)
    expect(durationScale(0, 8400)).toBe(8)
    expect(durationScale(null, 8400)).toBe(8)
    expect(durationScale(2100, 8400)).toBe(50)
    expect(durationScale(8400, 0)).toBe(8)
  })

  test("ordem cronológica e profundidade do limite", () => {
    const runs = [
      run({ id: "c", ms: 8400, kind: "verify", label: "bun test · 2 chamadas" }),
      run({ id: "b", ms: 2100, kind: "edit", label: "edit billing.ts" }),
      run({ id: "a", ms: 525, kind: "discover", status: "error", label: "rg cobrança" }),
    ]
    const bars = durationBars(runs)
    expect(bars.map((bar) => bar.id)).toEqual(["a", "b", "c"])
    expect(bars.map((bar) => bar.height)).toEqual([25, 50, 100])
    expect(bars.map((bar) => bar.phase)).toEqual(["error", "edit", "verify"])
    expect(bars[2].help).toContain("bun test")
    expect(bars[2].label).toBe("bun test")
    expect(durationBars(runs, 2).map((bar) => bar.id)).toEqual(["b", "c"])
  })
})

describe("formatMsParts", () => {
  test("separa número e unidade", () => {
    expect(formatMsParts(9_500)).toEqual({ number: "9,5", unit: "s" })
    expect(formatMsParts(42_100)).toEqual({ number: "42", unit: "s" })
    expect(formatMsParts(180)).toEqual({ number: "180", unit: "ms" })
    expect(formatMsParts(null)).toEqual({ number: "em curso", unit: "" })
  })
})
