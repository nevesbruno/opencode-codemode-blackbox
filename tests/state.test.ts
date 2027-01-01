import { describe, expect, test } from "bun:test"
import { stepMetricRun } from "../gui/state"

function makeState(metricRun: string | null, metricOrder: string[]) {
  return {
    metricRun,
    metricOrder,
    changed: { Fire() {}, Version() { return 0 } },
  } as any
}

describe("stepMetricRun", () => {
  test("nao altera metricRun quando run atual nao esta na ordem", () => {
    const st = makeState("runX", ["a", "b", "c"])
    stepMetricRun(st, 1)
    expect(st.metricRun).toBe("runX")
  })
  test("avanca para proximo quando run esta na ordem", () => {
    const st = makeState("b", ["a", "b", "c"])
    stepMetricRun(st, 1)
    expect(st.metricRun).toBe("c")
  })
})
