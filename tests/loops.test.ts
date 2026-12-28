import { describe, expect, test } from "bun:test"
import { hasLoop } from "../src/inspect"

describe("hasLoop", () => {
  test("detecta loop real no código", () => {
    expect(hasLoop("for (const file of files) { await tools.read({ path: file }) }")).toBe(1)
    expect(hasLoop("while (items.length) { items.pop() }")).toBe(1)
    expect(hasLoop("files.forEach((f) => tools.read({ path: f }))")).toBe(1)
    expect(hasLoop("for await (const item of items) { await tools.read({ path: item }) }")).toBe(1)
  })

  test("ignora loop dentro de string, template e comentário", () => {
    expect(hasLoop("await tools.edit({ oldString: `for (const run of runs) {}`, newString: `ok` })")).toBe(0)
    expect(hasLoop("const code = 'while (x) {}'")).toBe(0)
    expect(hasLoop("// for (const x of xs) {}\nconst y = 1")).toBe(0)
    expect(hasLoop("/* while (true) {} */ await tools.read({ path: 'a.ts' })")).toBe(0)
  })

  test("não confunde palavra comum com loop", () => {
    expect(hasLoop("const before = 'fora'; await tools.bash({ command: 'bun test' })")).toBe(0)
    expect(hasLoop("const format = (x) => x")).toBe(0)
  })
})
