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
  test("unwraps the output envelope", () => {
    expect(rpcPayload<{ runs: number[] }>({ output: { runs: [1, 2] } })).toEqual({ runs: [1, 2] })
  })

  test("accepts an already unwrapped response", () => {
    expect(rpcPayload<{ runs: number[] }>({ runs: [1] })).toEqual({ runs: [1] })
  })

  test("object without output returns whole", () => {
    expect(rpcPayload<{ error: string }>({ error: "failed" })).toEqual({ error: "failed" })
  })

  test("null output becomes null", () => {
    expect(rpcPayload({ output: null })).toBeNull()
  })

  test("null, undefined and primitives become null", () => {
    expect(rpcPayload(null)).toBeNull()
    expect(rpcPayload(undefined)).toBeNull()
    expect(rpcPayload("text")).toBeNull()
    expect(rpcPayload(42)).toBeNull()
  })
})

describe("visibleRuns", () => {
  const runs = [run({ id: "a" }), run({ id: "b", calls: 4, status: "error" })]

  test("missing list returns empty", () => {
    expect(visibleRuns(undefined, "all")).toEqual([])
    expect(visibleRuns(undefined, "single")).toEqual([])
    expect(visibleRuns(undefined, "errors")).toEqual([])
  })

  test("array returns a copy in the all filter", () => {
    const out = visibleRuns(runs, "all")
    expect(out).toEqual(runs)
    expect(out).not.toBe(runs)
  })

  test("single and errors filters", () => {
    expect(visibleRuns(runs, "single").map((item) => item.id)).toEqual(["a"])
    expect(visibleRuns(runs, "errors").map((item) => item.id)).toEqual(["b"])
  })
})