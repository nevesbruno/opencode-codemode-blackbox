import { describe, expect, test } from "bun:test"
import {
  compactCount,
  formatAge,
  formatAverage,
  formatBytes,
  formatBytesParts,
  formatClock,
  formatCost,
  formatHourMinute,
  formatMs,
  formatPercent,
  formatTokens,
  formatTokensParts,
} from "../gui/lib/format"

const CLOCK = new Date(2026, 0, 2, 3, 4, 5).getTime()

describe("agrupamento", () => {
  test("milhar com ponto", () => {
    expect(compactCount(0)).toBe("0")
    expect(compactCount(999)).toBe("999")
    expect(compactCount(1234)).toBe("1.234")
    expect(compactCount(1234567)).toBe("1.234.567")
    expect(compactCount(1234567890)).toBe("1.234.567.890")
  })

  test("arredonda e protege entrada inválida", () => {
    expect(compactCount(1234.6)).toBe("1.235")
    expect(compactCount(-42)).toBe("0")
    expect(compactCount(Number.NaN)).toBe("NaN")
  })
})

describe("formatTokens", () => {
  test("compacto determinístico", () => {
    expect(formatTokens(0)).toBe("0")
    expect(formatTokens(999)).toBe("999")
    expect(formatTokens(1234)).toBe("1,2 mil")
    expect(formatTokens(12345)).toBe("12,3 mil")
    expect(formatTokens(1234567)).toBe("1,2 mi")
    expect(formatTokens(1234567890)).toBe("1,2 bi")
  })

  test("entrada inválida", () => {
    expect(formatTokens(Number.NaN)).toBe("0")
    expect(formatTokens(-10)).toBe("0")
  })
})

describe("formatBytes", () => {
  test("bytes, KB, MB e GB", () => {
    expect(formatBytes(0)).toBe("0 B")
    expect(formatBytes(999)).toBe("999 B")
    expect(formatBytes(1023)).toBe("1.023 B")
    expect(formatBytes(1024)).toBe("1,0 KB")
    expect(formatBytes(10240)).toBe("10,0 KB")
    expect(formatBytes(102400)).toBe("100 KB")
    expect(formatBytes(1024 * 1024)).toBe("1,0 MB")
    expect(formatBytes(1.5 * 1024 * 1024)).toBe("1,5 MB")
    expect(formatBytes(100 * 1024 * 1024)).toBe("100 MB")
    expect(formatBytes(1024 ** 3)).toBe("1,0 GB")
  })

  test("entrada inválida", () => {
    expect(formatBytes(Number.NaN)).toBe("0 B")
    expect(formatBytes(-5)).toBe("0 B")
  })

  test("partes", () => {
    expect(formatBytesParts(1023)).toEqual({ number: "1.023", unit: "B" })
  })
})

describe("formatMs", () => {
  test("ms, segundos e minutos", () => {
    expect(formatMs(0)).toBe("0 ms")
    expect(formatMs(999)).toBe("999 ms")
    expect(formatMs(1234)).toBe("1,2 s")
    expect(formatMs(12345)).toBe("12 s")
    expect(formatMs(65000)).toBe("1m 5s")
    expect(formatMs(3600000)).toBe("60m 0s")
  })

  test("em curso", () => {
    expect(formatMs(null)).toBe("em curso")
    expect(formatMs(Number.NaN)).toBe("em curso")
  })
})

describe("formatCost", () => {
  test("custo em 4 casas", () => {
    expect(formatCost(0)).toBe("US$ 0")
    expect(formatCost(0.0001)).toBe("US$ 0,0001")
    expect(formatCost(1.2345)).toBe("US$ 1,2345")
    expect(formatCost(1234.5)).toBe("US$ 1.234,5000")
  })

  test("entrada inválida", () => {
    expect(formatCost(Number.NaN)).toBe("US$ 0")
    expect(formatCost(-3)).toBe("US$ 0")
  })
})

describe("formatAverage", () => {
  test("uma casa", () => {
    expect(formatAverage(0)).toBe("0,0")
    expect(formatAverage(1234.5)).toBe("1.234,5")
  })

  test("entrada inválida", () => {
    expect(formatAverage(Number.NaN)).toBe("0,0")
    expect(formatAverage(-5)).toBe("0,0")
  })
})

describe("formatPercent", () => {
  test("limita entre 0 e 100", () => {
    expect(formatPercent(0)).toBe("0%")
    expect(formatPercent(12.6)).toBe("13%")
    expect(formatPercent(100)).toBe("100%")
    expect(formatPercent(150)).toBe("100%")
    expect(formatPercent(-4)).toBe("0%")
    expect(formatPercent(Number.NaN)).toBe("0%")
  })
})

describe("relógio", () => {
  test("hora local com zero à esquerda", () => {
    expect(formatClock(CLOCK)).toBe("03:04:05")
    expect(formatHourMinute(CLOCK)).toBe("03:04")
  })

  test("data inválida", () => {
    expect(formatClock(Number.NaN)).toBe("--:--:--")
    expect(formatHourMinute(Number.NaN)).toBe("--:--")
  })
})

describe("formatAge", () => {
  const now = 1_000_000_000

  test("s, m, h e d", () => {
    expect(formatAge(now, now)).toBe("0s")
    expect(formatAge(now - 65_000, now)).toBe("1m")
    expect(formatAge(now - 2 * 3_600_000, now)).toBe("2h")
    expect(formatAge(now - 2 * 86_400_000, now)).toBe("2d")
    expect(formatAge(now + 5_000, now)).toBe("0s")
  })
})

describe("formatTokensParts", () => {
  test("separa número e unidade", () => {
    expect(formatTokensParts(1234)).toEqual({ number: "1,2", unit: "mil" })
    expect(formatTokensParts(999)).toEqual({ number: "999", unit: "" })
  })
})