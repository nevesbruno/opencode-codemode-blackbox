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
  test("splits bold, italic, code and link", () => {
    const tokens = parseInline("see **strong** and *light* with \u0060code\u0060 in [doc](https://x.dev/a)")
    expect(tokens).toEqual([
      { text: "see " },
      { text: "strong", bold: true },
      { text: " and " },
      { text: "light", italic: true },
      { text: " with " },
      { text: "code", code: true },
      { text: " in " },
      { text: "doc", href: "https://x.dev/a" },
    ])
  })

  test("plain text becomes one token", () => {
    expect(parseInline("no markup")).toEqual([{ text: "no markup" }])
  })
})

describe("parseMarkdown", () => {
  test("blocks: heading, paragraph, list, quote, rule and code", () => {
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

  test("ordered list", () => {
    expect(parseMarkdown("1. one\n2. two")).toEqual([{ type: "list", ordered: true, items: ["one", "two"] }])
  })
})

describe("model", () => {
  test("filters", () => {
    const runs = [run({ id: "a" }), run({ id: "b", calls: 3 }), run({ id: "c", status: "error", calls: 2 })]
    expect(visibleRuns(runs, "all").map((r) => r.id)).toEqual(["a", "b", "c"])
    expect(visibleRuns(runs, "single").map((r) => r.id)).toEqual(["a"])
    expect(visibleRuns(runs, "errors").map((r) => r.id)).toEqual(["c"])
  })

  test("label and tools", () => {
    expect(actionLabel("shell · 3 calls")).toBe("shell")
    expect(toolsOf(run({ label: "read, grep · 2 calls" }))).toEqual(["read", "grep"])
  })

  test("readable error", () => {
    expect(errorText({ type: "db_missing", data: { path: "/x" } })).toBe("no database access")
    expect(errorText({ type: "session_not_found" })).toBe("session not found")
    expect(errorText({ message: "failed" })).toBe("failed")
    expect(errorText(null)).toBe("rpc unavailable")
  })

  test("run and tool phase", () => {
    expect(runPhase(run({ status: "error" }))).toBe("error")
    expect(runPhase(run({ gate: true }))).toBe("verify")
    expect(runPhase(run({ kind: "edit" }))).toBe("edit")
    expect(runPhase(run({ kind: "other" }))).toBe("neutral")
    expect(toolPhase("read")).toBe("discover")
    expect(toolPhase("edit")).toBe("edit")
    expect(toolPhase("shell")).toBe("verify")
    expect(toolPhase("mcp")).toBe("neutral")
  })
})
