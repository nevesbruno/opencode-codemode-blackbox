import { describe, expect, test } from "bun:test"
import { rpcPayload, visibleRuns, type Run } from "../gui/lib/model"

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

describe("rpcPayload", () => {
  test("desembrulha o envelope output", () => {
    expect(rpcPayload<{ runs: number[] }>({ output: { runs: [1, 2] } })).toEqual({ runs: [1, 2] })
  })

  test("aceita resposta já desembrulhada", () => {
    expect(rpcPayload<{ runs: number[] }>({ runs: [1] })).toEqual({ runs: [1] })
  })

  test("objeto sem output volta inteiro", () => {
    expect(rpcPayload<{ error: string }>({ error: "falhou" })).toEqual({ error: "falhou" })
  })

  test("output nulo vira null", () => {
    expect(rpcPayload({ output: null })).toBeNull()
  })

  test("null, undefined e primitivos viram null", () => {
    expect(rpcPayload(null)).toBeNull()
    expect(rpcPayload(undefined)).toBeNull()
    expect(rpcPayload("texto")).toBeNull()
    expect(rpcPayload(42)).toBeNull()
  })
})

describe("visibleRuns", () => {
  const runs = [run({ id: "a" }), run({ id: "b", calls: 4, status: "error" })]

  test("lista ausente devolve vazio", () => {
    expect(visibleRuns(undefined, "all")).toEqual([])
    expect(visibleRuns(undefined, "single")).toEqual([])
    expect(visibleRuns(undefined, "errors")).toEqual([])
  })

  test("array devolve cópia no filtro all", () => {
    const out = visibleRuns(runs, "all")
    expect(out).toEqual(runs)
    expect(out).not.toBe(runs)
  })

  test("filtros single e errors", () => {
    expect(visibleRuns(runs, "single").map((item) => item.id)).toEqual(["a"])
    expect(visibleRuns(runs, "errors").map((item) => item.id)).toEqual(["b"])
  })
})