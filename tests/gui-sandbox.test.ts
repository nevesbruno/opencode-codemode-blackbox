import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"

const GUI = join(import.meta.dir, "..", "gui")

const FORBIDDEN = [
  "Intl",
  "setTimeout",
  "setInterval",
  "clearTimeout",
  "clearInterval",
  "structuredClone",
  "TextEncoder",
  "TextDecoder",
  "crypto",
  "localStorage",
  "sessionStorage",
  "requestAnimationFrame",
  "queueMicrotask",
]

function guiFiles(dir: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...guiFiles(path))
    else if (entry.name.endsWith(".ts")) files.push(path)
  }
  return files
}

function stripComments(source: string): string {
  let out = ""
  let index = 0
  let quote = ""
  while (index < source.length) {
    const char = source[index]
    const next = source[index + 1]
    if (quote) {
      out += char
      if (char === "\\") {
        out += next ?? ""
        index += 2
        continue
      }
      if (char === quote) quote = ""
      index += 1
      continue
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char
      out += char
      index += 1
      continue
    }
    if (char === "/" && next === "/") {
      while (index < source.length && source[index] !== "\n") index += 1
      continue
    }
    if (char === "/" && next === "*") {
      index += 2
      while (index < source.length && !(source[index] === "*" && source[index + 1] === "/")) index += 1
      index += 2
      continue
    }
    out += char
    index += 1
  }
  return out
}

describe("gui in the psychoscript sandbox", () => {
  const files = guiFiles(GUI)

  test("finds the gui files", () => {
    expect(files.length).toBeGreaterThan(0)
  })

  for (const file of files) {
    test(`${relative(GUI, file)} without forbidden globals`, () => {
      const code = stripComments(readFileSync(file, "utf8"))
      const found = FORBIDDEN.filter((name) => new RegExp(`\\b${name}\\b`).test(code))
      expect(found).toEqual([])
    })
  }

  test("format.ts without Intl and without toLocale", () => {
    const code = stripComments(readFileSync(join(GUI, "lib", "format.ts"), "utf8"))
    expect(code).not.toMatch(/\bIntl\b/)
    expect(code).not.toMatch(/\btoLocale/)
  })
})