import { describe, expect, test } from "bun:test"
import { hasLoop } from "../src/inspect"

describe("hasLoop", () => {
  test("detects a real loop in code", () => {
    expect(hasLoop("for (const file of files) { await tools.read({ path: file }) }")).toBe(1)
    expect(hasLoop("while (items.length) { items.pop() }")).toBe(1)
    expect(hasLoop("files.forEach((f) => tools.read({ path: f }))")).toBe(1)
    expect(hasLoop("for await (const item of items) { await tools.read({ path: item }) }")).toBe(1)
  })

  test("ignores loop inside string, template and comment", () => {
    expect(hasLoop("await tools.edit({ oldString: `for (const run of runs) {}`, newString: `ok` })")).toBe(0)
    expect(hasLoop("const code = 'while (x) {}'")).toBe(0)
    expect(hasLoop("// for (const x of xs) {}\nconst y = 1")).toBe(0)
    expect(hasLoop("/* while (true) {} */ await tools.read({ path: 'a.ts' })")).toBe(0)
  })

  test("does not confuse a common word with a loop", () => {
    expect(hasLoop("const before = 'outside'; await tools.bash({ command: 'bun test' })")).toBe(0)
    expect(hasLoop("const format = (x) => x")).toBe(0)
  })
})
