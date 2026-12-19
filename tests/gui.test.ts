import { describe, expect, test } from "bun:test"
import { parseInline, parseMarkdown } from "../gui/lib/markdown"
import { actionLabel, errorText, toolsOf, visibleRuns, type Run } from "../gui/lib/model"
import { runPhase, toolPhase } from "../gui/lib/phase"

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

describe("parseInline", () => {
  test("separa negrito, itálico, código e link", () => {
    const tokens = parseInline("veja **forte** e *leve* com \u0060code\u0060 em [doc](https://x.dev/a)")
    expect(tokens).toEqual([
      { text: "veja " },
      { text: "forte", bold: true },
      { text: " e " },
      { text: "leve", italic: true },
      { text: " com " },
      { text: "code", code: true },
      { text: " em " },
      { text: "doc", href: "https://x.dev/a" },
    ])
  })

  test("texto puro vira um token", () => {
    expect(parseInline("sem marcação")).toEqual([{ text: "sem marcação" }])
  })
})

describe("parseMarkdown", () => {
  test("blocos: título, parágrafo, lista, citação, régua e código", () => {
    const blocks = parseMarkdown("# T\n\npar\n\n- a\n- b\n\n> q\n\n---\n\n\u0060\u0060\u0060ts\nconst x = 1\n\u0060\u0060\u0060")
    expect(blocks).toEqual([
      { type: "heading", level: 1, text: "T" },
      { type: "paragraph", text: "par" },
      { type: "list", ordered: false, items: ["a", "b"] },
      { type: "quote", text: "q" },
      { type: "rule" },
      { type: "code", language: "ts", code: "const x = 1" },
    ])
  })

  test("lista ordenada", () => {
    expect(parseMarkdown("1. um\n2. dois")).toEqual([{ type: "list", ordered: true, items: ["um", "dois"] }])
  })
})

describe("modelo", () => {
  test("filtros", () => {
    const runs = [run({ id: "a" }), run({ id: "b", calls: 3 }), run({ id: "c", status: "error", calls: 2 })]
    expect(visibleRuns(runs, "all").map((r) => r.id)).toEqual(["a", "b", "c"])
    expect(visibleRuns(runs, "single").map((r) => r.id)).toEqual(["a"])
    expect(visibleRuns(runs, "errors").map((r) => r.id)).toEqual(["c"])
  })

  test("rótulo e ferramentas", () => {
    expect(actionLabel("shell · 3 chamadas")).toBe("shell")
    expect(toolsOf(run({ label: "read, grep · 2 chamadas" }))).toEqual(["read", "grep"])
  })

  test("erro legível", () => {
    expect(errorText({ type: "db_missing", data: { path: "/x" } })).toBe("sem acesso ao banco")
    expect(errorText({ type: "session_not_found" })).toBe("sessão não encontrada")
    expect(errorText({ message: "falhou" })).toBe("falhou")
    expect(errorText(null)).toBe("rpc indisponível")
  })

  test("fase da execução e da ferramenta", () => {
    expect(runPhase(run({ status: "error" }))).toBe("error")
    expect(runPhase(run({ gate: true }))).toBe("verify")
    expect(runPhase(run({ kind: "edit" }))).toBe("edit")
    expect(runPhase(run({ kind: "outro" }))).toBe("neutral")
    expect(toolPhase("read")).toBe("discover")
    expect(toolPhase("edit")).toBe("edit")
    expect(toolPhase("shell")).toBe("verify")
    expect(toolPhase("mcp")).toBe("neutral")
  })
})
