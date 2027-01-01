import { existsSync } from "node:fs"
import { homedir } from "node:os"
import { basename, isAbsolute, join } from "node:path"
import { Database } from "bun:sqlite"

/**
 * Leitura somente leitura do banco do OpenCode.
 *
 * Regras:
 * - abre o SQLite com `readonly` e `query_only`, sem BEGIN, sem transação;
 * - nunca cria tabela, arquivo de métricas ou cache;
 * - agrega a sessão inteira em SQL, não apenas a página exibida;
 * - devolve o script e a saída inteiros de cada execução para o detalhe do modal.
 */

export function hasLoop(script: string): number {
  const code = stripNoise(script)
  return /(?:^|[^\w$])(?:for|while)\s*\(|\.forEach\s*\(|\bfor\s+await\b/.test(code) ? 1 : 0
}

function registerLoopFunction(db: Database): void {
  const target = db as unknown as {
    function?: (name: string, callback: (code: string | null) => number) => void
  }
  target.function?.("hasLoop", (code) => hasLoop(String(code ?? "")))
}

function stripNoise(src: string): string {
  let out = ""
  let i = 0
  const n = src.length
  while (i < n) {
    const ch = src[i]
    const next = src[i + 1]
    if (ch === "/" && next === "/") {
      i += 2
      while (i < n && src[i] !== "\n") i++
      continue
    }
    if (ch === "/" && next === "*") {
      i += 2
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) i++
      i = Math.min(n, i + 2)
      out += " "
      continue
    }
    if (ch === "'" || ch === "\"" || ch === "`") {
      const quote = ch
      i++
      while (i < n) {
        if (src[i] === "\\") {
          i += 2
          continue
        }
        if (src[i] === quote) {
          i++
          break
        }
        i++
      }
      out += " "
      continue
    }
    out += ch
    i++
  }
  return out
}

const DEFAULT_LIMIT = 60
const MIN_LIMIT = 1
const MAX_LIMIT = 200

export type RunKind = "edit" | "verify" | "discover" | "run"

export interface InspectRun {
  id: string
  created: number
  completed: number | null
  ms: number | null
  calls: number
  loops: number
  parallel: boolean
  gate: boolean
  status: string
  bytesOut: number
  warn: boolean
  trunc: boolean
  kind: RunKind
  label: string
  script: string
  output: string
  error: string | null
}

export interface InspectTotals {
  execs: number
  calls: number
  single: number
  buckets: {
    one: number
    twoThree: number
    fourTen: number
    elevenPlus: number
  }
  parallel: number
  loops: number
  gates: number
  warns: number
  truncs: number
  errors: number
  bytesOut: number
  ms: number
  medianCalls: number
  maxCalls: number
}

export interface InspectSession {
  id: string
  title: string
  agent: string
  parentID: string | null
  cost: number
  tokensInput: number
  tokensOutput: number
  updated: number
  busy: boolean
}

export interface InspectChild {
  id: string
  title: string
  agent: string
  execs: number
  single: number
  errors: number
  bytesOut: number
  updated: number
}

export interface InspectResult {
  session: InspectSession
  totals: InspectTotals
  runs: InspectRun[]
  children: InspectChild[]
}

export interface RunTool {
  name: string
  count: number
}

export interface RunDossier {
  session: InspectSession
  totals: InspectTotals
  run: InspectRun
  tools: RunTool[]
}

export type RunDossierOutcome =
  | { ok: true; value: RunDossier; dbPath: string }
  | { ok: false; dbPath: string; error: { type: "db_missing" | "session_not_found" | "run_not_found"; message: string; path?: string; sessionID?: string; runID?: string } }

export type InspectFailure =
  | { type: "db_missing"; message: string; path: string }
  | { type: "session_not_found"; message: string; sessionID: string }

export type InspectOutcome =
  | { ok: true; value: InspectResult; dbPath: string }
  | { ok: false; error: InspectFailure; dbPath: string }

const CACHE_TTL = 1500
const CACHE_MAX = 64

interface CacheEntry {
  value: InspectResult
  marker: string
  expires: number
}

const resultCache = new Map<string, CacheEntry>()

interface ExecuteRow {
  id: string
  created: number
  completed: number | null
  calls: number
  loops: number
  parallel: number
  gate: number
  status: string
  bytes: number
  warn: number
  trunc: number
  script: string
  output: string
  error: string | null
  calls_json: string | null
}

interface TotalsRow {
  execs: number
  calls: number
  single: number
  b_one: number
  b_two_three: number
  b_four_ten: number
  b_eleven_plus: number
  parallel: number
  loops: number
  gates: number
  warns: number
  truncs: number
  errors: number
  bytesOut: number
  ms: number
  medianCalls: number
  maxCalls: number
}

interface SessionRow {
  id: string
  title: string | null
  agent: string | null
  parent_id: string | null
  cost: number | null
  tokens_input: number | null
  tokens_output: number | null
  time_updated: number | null
}

interface ChildRow {
  id: string
  title: string | null
  agent: string | null
  time_updated: number | null
}

interface BusyRow {
  busy: number | null
}

interface MarkerRow {
  part: number | null
  session: number | null
}

const METRICS = `
WITH base AS (
  SELECT
    COALESCE(json_extract(data, '$.id'), '') AS id,
    COALESCE(CAST(json_extract(data, '$.time.created') AS INTEGER), time_created) AS created,
    CAST(json_extract(data, '$.time.completed') AS INTEGER) AS completed,
    COALESCE(json_extract(data, '$.state.input.code'), '') AS code,
    COALESCE(CAST(json_extract(data, '$.state.content') AS TEXT), '') AS content,
    COALESCE(json_extract(data, '$.state.content[0].text'), '') AS output,
    COALESCE(json_extract(data, '$.state.status'), 'unknown') AS status,
    COALESCE(json_extract(data, '$.state.error.message'), '') AS error,
    json_extract(data, '$.state.metadata.toolCalls') AS calls_json,
    COALESCE(length(CAST(json_extract(data, '$.state.content') AS BLOB)), 0) AS bytes
  FROM session_part
  WHERE session_id = ?
    AND type = 'tool'
    AND json_extract(data, '$.name') = 'execute'
),
calc AS (
  SELECT
    *,
    CASE
      WHEN calls_json IS NOT NULL AND json_valid(calls_json) AND json_type(calls_json) = 'array'
        THEN json_array_length(calls_json)
      ELSE (length(code) - length(replace(code, 'tools.', ''))) / 6
    END AS calls,
    CASE WHEN instr(code, 'Promise.all') > 0 THEN 1 ELSE 0 END AS parallel,
    hasLoop(code) AS loops,
    CASE
      WHEN instr(code, 'exitCode') > 0
        AND (
          instr(code, 'cargo test') > 0
          OR instr(code, 'npm test') > 0
          OR instr(code, 'pytest') > 0
          OR instr(code, 'vitest') > 0
          OR (instr(code, 'tests/') > 0 AND instr(code, '.sh') > 0)
        )
        THEN 1 ELSE 0
    END AS gate,
    CASE WHEN instr(content, '[Code Mode] Resultado de') > 0 THEN 1 ELSE 0 END AS warn,
    CASE WHEN instr(content, 'truncado pelo Code Mode') > 0 THEN 1 ELSE 0 END AS trunc
  FROM base
)
`

const RUNS_SQL = `${METRICS}
SELECT
  id, created, completed, calls, loops, parallel, gate, status, bytes,
  warn, trunc, code AS script, output AS output,
  error, calls_json
FROM calc
ORDER BY created DESC, id DESC
LIMIT ?`

const RUN_BY_ID_SQL = `${METRICS}
SELECT
  id, created, completed, calls, loops, parallel, gate, status, bytes,
  warn, trunc, code AS script, output AS output,
  error, calls_json
FROM calc
WHERE id = ?
LIMIT 1`

const TOTALS_SQL = `${METRICS}
SELECT
  COUNT(*) AS execs,
  COALESCE(SUM(calls), 0) AS calls,
  COALESCE(SUM(CASE WHEN calls <= 1 AND loops = 0 THEN 1 ELSE 0 END), 0) AS single,
  COALESCE(SUM(CASE WHEN calls <= 1 THEN 1 ELSE 0 END), 0) AS b_one,
  COALESCE(SUM(CASE WHEN calls BETWEEN 2 AND 3 THEN 1 ELSE 0 END), 0) AS b_two_three,
  COALESCE(SUM(CASE WHEN calls BETWEEN 4 AND 10 THEN 1 ELSE 0 END), 0) AS b_four_ten,
  COALESCE(SUM(CASE WHEN calls >= 11 THEN 1 ELSE 0 END), 0) AS b_eleven_plus,
  COALESCE(SUM(parallel), 0) AS parallel,
  COALESCE(SUM(loops), 0) AS loops,
  COALESCE(SUM(gate), 0) AS gates,
  COALESCE(SUM(warn), 0) AS warns,
  COALESCE(SUM(trunc), 0) AS truncs,
  COALESCE(SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END), 0) AS errors,
  COALESCE(SUM(bytes), 0) AS bytesOut,
  COALESCE(SUM(CASE WHEN completed > created THEN completed - created ELSE 0 END), 0) AS ms,
  COALESCE(MAX(calls), 0) AS maxCalls,
  COALESCE((
    SELECT AVG(calls) FROM (
      SELECT calls, ROW_NUMBER() OVER (ORDER BY calls) AS rn, COUNT(*) OVER () AS cn FROM calc
    ) WHERE rn IN ((cn + 1) / 2, (cn + 2) / 2)
  ), 0) AS medianCalls
FROM calc`

const SESSION_SQL = `SELECT id, title, agent, parent_id, cost, tokens_input, tokens_output, time_updated
FROM session_v2 WHERE id = ?`

const MARKER_SQL = `SELECT
  (SELECT MAX(time_created) FROM session_part WHERE session_id = ?) AS part,
  (SELECT time_updated FROM session_v2 WHERE id = ?) AS session`

const BUSY_SQL = `SELECT CASE
  WHEN json_extract(data, '$.time.completed') IS NULL
    AND COALESCE(json_extract(data, '$.state.status'), '') IN ('running', 'pending')
    THEN 1 ELSE 0 END AS busy
FROM session_part
WHERE session_id = ? AND type = 'tool' AND json_extract(data, '$.name') = 'execute'
ORDER BY time_created DESC, message_id DESC, ordinal DESC
LIMIT 1`

const CHILDREN_SQL = `SELECT id, title, agent, time_updated
FROM session_v2 WHERE parent_id = ? ORDER BY time_updated DESC`

const READ_TOOLS = new Set([
  "read",
  "glob",
  "grep",
  "ls",
  "list",
  "search",
  "webfetch",
  "fetch",
  "status",
  "snapshot",
  "find",
  "rg",
  "tabs",
  "get",
])
const READ_BROWSER = /^browser\.(snapshot|status|wait|screenshot|tabs\.(list|get))$/
const EDIT_TOOL = /^(edit|write|apply_patch)$/
const EDIT_CODE = /tools\.(edit|write|apply_patch)\b/
const SIDE_EFFECT_CODE = /tools\.(shell|edit|write|apply_patch|subagent)\b/

const SHELL_WRAPPERS: RegExp[] = [
  /^timeout\s+(?:\d+(?:\.\d+)?[smhd]?|--\S+)\s+/i,
  /^nice\s+(?:-n\s+\S+\s+)?/i,
  /^env\s+/i,
  /^setsid\s+(?:-f\s+)?/i,
  /^nohup\s+/i,
  /^time\s+/i,
  /^sudo\s+/i,
  /^command\s+/i,
  /^builtin\s+/i,
]
const SHELL_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|[^\s$`][^\s]*)\s+/
const SHELL_KEYWORDS =
  /^(?:set|unset|export|cd|pushd|popd|mkdir|echo|printf|sleep|wait|true|false|then|else|elif|fi|do|done|case|esac|if|for|while|until|select|function|local|readonly|declare|typeset|trap|exit|return|break|continue|shift|source)\b/i
const CARGO_SUBCOMMANDS = new Set(["test", "build", "run", "check", "clippy", "nextest", "fmt"])
const PACKAGE_SUBCOMMANDS = new Set(["test", "build", "install", "ci", "dev", "start"])
const GIT_SUBCOMMANDS = new Set([
  "status",
  "diff",
  "log",
  "show",
  "add",
  "commit",
  "push",
  "pull",
  "fetch",
  "checkout",
  "switch",
  "branch",
])
const INTERPRETERS = new Set(["python", "python3", "node", "bun", "deno", "ruby", "perl", "php"])
const TOOL_PRIORITY: Record<string, number> = {
  shell: 0,
  edit: 1,
  write: 1,
  apply_patch: 1,
  read: 2,
  grep: 3,
  glob: 3,
  webfetch: 4,
  fetch: 4,
  search: 5,
}

export function databasePath(): string {
  const data = process.env.XDG_DATA_HOME?.trim()
  if (data && isAbsolute(data) && !data.includes("\0") && !data.split(/[\\/]/).includes("..")) {
    return join(data, "opencode", "opencode.db")
  }
  return join(homedir(), ".local", "share", "opencode", "opencode.db")
}

export function clampLimit(limit: number | undefined): number {
  if (typeof limit !== "number" || !Number.isFinite(limit)) return DEFAULT_LIMIT
  return Math.max(MIN_LIMIT, Math.min(MAX_LIMIT, Math.trunc(limit)))
}

function number(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

function string(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback
}

function preview(value: string, max: number): string {
  const text = value.replace(/\r\n/g, "\n").trimEnd()
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(0, max - 1))}…`
}

function fullText(value: string): string {
  return value.replace(/\r\n/g, "\n").trimEnd()
}

interface ToolCall {
  tool: string
  input: Record<string, unknown>
}

function toolCalls(callsJSON: string | null): ToolCall[] {
  if (!callsJSON) return []
  try {
    const value: unknown = JSON.parse(callsJSON)
    if (!Array.isArray(value)) return []
    return value.flatMap((item) => {
      if (!item || typeof item !== "object") return []
      const record = item as { tool?: unknown; input?: unknown }
      if (typeof record.tool !== "string" || !record.tool) return []
      const input =
        record.input && typeof record.input === "object" ? (record.input as Record<string, unknown>) : {}
      return [{ tool: record.tool, input }]
    })
  } catch {
    return []
  }
}

function toolNames(callsJSON: string | null, code: string): string[] {
  const names = toolCalls(callsJSON).map((call) => call.tool)
  if (names.length > 0) return [...new Set(names)]

  const fallback: string[] = []
  const pattern = /tools\.([a-zA-Z0-9_.-]+)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(code)) !== null) fallback.push(match[1])
  return [...new Set(fallback)]
}

function isDiscover(names: string[], code: string, calls: number): boolean {
  if (calls <= 0) return false
  if (names.length === 0) {
    return /tools\./.test(code) && !SIDE_EFFECT_CODE.test(code)
  }
  return names.every((name) => READ_TOOLS.has(name) || READ_BROWSER.test(name))
}

function kindFor(row: ExecuteRow, gate: boolean): RunKind {
  const names = toolNames(row.calls_json, row.script)
  if (EDIT_CODE.test(row.script) || names.some((name) => EDIT_TOOL.test(name))) return "edit"
  if (gate) return "verify"
  if (isDiscover(names, row.script, number(row.calls))) return "discover"
  return "run"
}

function inputString(input: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = input[key]
    if (typeof value === "string" && value.trim()) return value
  }
  return ""
}

function baseName(value: unknown): string | null {
  const text = string(value).trim().replace(/^["']|["']$/g, "")
  if (!text || text === "/" || text === "." || text.startsWith("$")) return null
  if (/^[a-z]+:\/\//i.test(text)) return null
  const base = basename(text).replace(/[),;*?]+$/g, "")
  if (!base || base === "." || base === "/") return null
  return base
}

function truncateText(value: string, max: number): string {
  const text = value.replace(/\s+/g, " ").trim()
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

function stripAbsolute(value: string): string {
  return value.replace(/(^|[\s(])(\/[^\s)]+)/g, (_match, prefix: string, path: string) => {
    const base = basename(path)
    return `${prefix}${base && base !== "/" ? base : ""}`
  })
}

function stripShellPrefixes(value: string): string {
  let text = value.trim()
  for (let pass = 0; pass < 8; pass += 1) {
    let changed = false
    for (const pattern of SHELL_WRAPPERS) {
      const next = text.replace(pattern, "")
      if (next !== text) {
        text = next.trim()
        changed = true
      }
    }
    const next = text.replace(SHELL_ASSIGNMENT, "")
    if (next !== text) {
      text = next.trim()
      changed = true
    }
    if (!changed) break
  }
  return text
}

function splitShellSegments(value: string): string[] {
  const out: string[] = []
  let current = ""
  let quote: '"' | "'" | null = null

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index]
    if (quote) {
      current += char
      if (char === quote) {
        quote = null
      } else if (char === "\\" && quote === '"' && index + 1 < value.length) {
        current += value[index + 1]
        index += 1
      }
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      current += char
      continue
    }
    if (char === "\n" || char === ";") {
      out.push(current)
      current = ""
      continue
    }
    if ((char === "&" || char === "|") && value[index + 1] === char) {
      out.push(current)
      current = ""
      index += 1
      continue
    }
    if (char === "|") {
      out.push(current)
      current = ""
      continue
    }
    current += char
  }

  out.push(current)
  return out
}

function splitArgs(value: string): string[] {
  const out: string[] = []
  let current = ""
  let quote: '"' | "'" | null = null

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index]
    if (quote) {
      if (char === quote) {
        quote = null
        continue
      }
      if (char === "\\" && quote === '"' && index + 1 < value.length) {
        current += value[index + 1]
        index += 1
        continue
      }
      current += char
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      continue
    }
    if (/\s/.test(char)) {
      if (current) {
        out.push(current)
        current = ""
      }
      continue
    }
    current += char
  }

  if (current) out.push(current)
  return out
}

const GREP_VALUE_OPTIONS = new Set([
  "-e",
  "--regexp",
  "-f",
  "--file",
  "-A",
  "-B",
  "-C",
  "-m",
  "--max-count",
  "--include",
  "--exclude",
  "--exclude-dir",
  "--label",
  "-g",
  "--glob",
  "-t",
  "--type",
  "-T",
  "--type-not",
  "--max-depth",
  "--threads",
  "-j",
  "--context",
])

function grepPattern(args: string[]): string {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === "--") return args[index + 1] ?? ""
    if (arg === "-e" || arg === "--regexp") return args[index + 1] ?? ""
    if (arg.startsWith("--regexp=")) return arg.slice("--regexp=".length)
    if (arg === "-f" || arg === "--file") {
      const file = baseName(args[index + 1])
      return file ?? ""
    }
    if (arg.startsWith("--file=")) {
      const file = baseName(arg.slice("--file=".length))
      return file ?? ""
    }
    if (arg.startsWith("-")) {
      if (!arg.includes("=") && GREP_VALUE_OPTIONS.has(arg)) index += 1
      continue
    }
    return arg
  }
  return ""
}

function shellSubject(command: string): string | null {
  const normalized = command.replace(/\\\r?\n/g, " ").replace(/\r/g, "\n")
  const segments = splitShellSegments(normalized)

  for (const raw of segments) {
    let segment = stripShellPrefixes(raw)
    segment = segment.replace(/^(?:then|do|else)\s+/i, "").trim()
    if (!segment || segment === ":" || segment.startsWith("#")) continue
    if (SHELL_KEYWORDS.test(segment)) continue
    if (/^[{}()[\]]/.test(segment)) continue
    if (/^\$|^`/.test(segment)) continue
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(segment)) continue
    if (/^(?:bash|sh|zsh|dash|fish)\s+-c\b/.test(segment)) return "bash"

    const shellScript = segment.match(/^(?:bash|sh|zsh|dash|fish)\s+(?:-\S+\s+)*([^\s]+)/)
    if (shellScript) {
      const script = baseName(shellScript[1])
      if (script) return script
    }

    const tokenMatch = segment.match(/^(?:"([^"]+)"|'([^']+)'|(\S+))/)
    if (!tokenMatch) continue
    const token = tokenMatch[1] ?? tokenMatch[2] ?? tokenMatch[3] ?? ""
    if (!token || token.startsWith("-") || token.startsWith("$") || token.includes("=")) continue
    if (/^[\\*?]/.test(token)) continue

    const base = baseName(token)
    if (!base) continue
    if (token.startsWith("/") || token.startsWith("./") || token.startsWith("../") || token.endsWith(".sh")) {
      return base
    }

    const lower = base.toLowerCase()
    const rest = segment.slice(tokenMatch[0].length).trim()
    const args = rest ? splitArgs(rest) : []
    const second = args[0] ?? ""
    const third = args.find((arg, index) => index > 0 && !arg.startsWith("-")) ?? ""

    if (lower === "cargo" && CARGO_SUBCOMMANDS.has(second)) return `cargo ${second}`
    if (["npm", "pnpm", "yarn", "bun"].includes(lower)) {
      if (second === "run") return third ? `${lower} run ${third}` : `${lower} run`
      if (PACKAGE_SUBCOMMANDS.has(second)) return `${lower} ${second}`
    }
    if ((lower === "bunx" || lower === "npx") && second) return baseName(second) ?? lower
    if (lower === "git" && GIT_SUBCOMMANDS.has(second)) return `git ${second}`
    if (lower === "go" && second === "test") return "go test"
    if (lower === "make" && (second === "test" || second === "build")) return `make ${second}`
    if (lower === "grep" || lower === "rg") {
      const pattern = grepPattern(args)
      if (pattern) return `${lower} ${pattern}`
    }
    if (INTERPRETERS.has(lower)) {
      if (second === "-e" || second === "-c") return lower
      if (second === "-m" && third) return third
      const script = args.find((arg) => !arg.startsWith("-") && /[/.]/.test(arg))
      const scriptBase = script ? baseName(script) : null
      if (scriptBase) return scriptBase
    }

    return base
  }

  return null
}

function subjectFor(call: ToolCall): string | null {
  const tool = call.tool
  const input = call.input

  if (tool === "shell") {
    const command = inputString(input, "command")
    const subject = command ? shellSubject(command) : null
    return subject ? `shell · ${subject}` : null
  }

  if (tool === "read" || tool === "write" || tool === "edit") {
    const file = baseName(input.path ?? input.filePath ?? input.file ?? input.filename)
    return file ? `${tool} · ${file}` : tool
  }

  if (tool === "apply_patch") return "edit · patch"

  if (tool === "grep") {
    const pattern = inputString(input, "pattern", "query")
    return pattern ? `grep · ${truncateText(pattern, 16)}` : "grep"
  }

  if (tool === "glob") {
    const pattern = inputString(input, "pattern")
    return pattern ? `glob · ${truncateText(pattern, 16)}` : "glob"
  }

  if (tool === "search") {
    const query = inputString(input, "query")
    return query ? `search · ${truncateText(query, 16)}` : "search"
  }

  if (tool === "webfetch" || tool === "fetch") {
    const url = inputString(input, "url")
    if (url) {
      try {
        return `fetch · ${new URL(url).hostname}`
      } catch {
        return "fetch"
      }
    }
    return "fetch"
  }

  if (tool.startsWith("browser.")) return `browser · ${tool.slice("browser.".length)}`

  if (tool === "subagent") {
    const agent = inputString(input, "agent", "description")
    return agent ? `subagent · ${truncateText(agent, 16)}` : "subagent"
  }

  return tool
}

function pickSubject(calls: ToolCall[]): string | null {
  const ordered = [...calls].sort((a, b) => {
    const left = a.tool.startsWith("browser.") ? 6 : (TOOL_PRIORITY[a.tool] ?? 7)
    const right = b.tool.startsWith("browser.") ? 6 : (TOOL_PRIORITY[b.tool] ?? 7)
    return left - right
  })

  for (const call of ordered) {
    const subject = subjectFor(call)
    if (subject) return subject
  }
  return null
}

function fitLabel(subject: string): string {
  const clean = stripAbsolute(subject).replace(/\s+/g, " ").trim() || "execute"
  const room = 48
  if (clean.length <= room) return clean

  const cut = Math.max(1, room - 1)
  return `${clean.slice(0, cut).trimEnd()}…`
}

function codeShellCommand(script: string): string | null {
  const marker = script.indexOf("tools.shell")
  if (marker < 0) return null
  const key = script.indexOf("command", marker)
  if (key < 0) return null
  const colon = script.indexOf(":", key)
  if (colon < 0) return null

  let index = colon + 1
  while (index < script.length && /\s/.test(script[index])) index += 1
  const quote = script[index]
  if (quote !== "`" && quote !== '"' && quote !== "'") return null
  index += 1

  let command = ""
  while (index < script.length) {
    const char = script[index]
    if (char === "\\" && index + 1 < script.length) {
      command += char + script[index + 1]
      index += 2
      continue
    }
    if (char === quote) break
    command += char
    index += 1
  }

  return command.trim() || null
}

function codeFallback(script: string): string | null {
  const command = codeShellCommand(script)
  if (command) {
    const subject = shellSubject(command)
    if (subject) return `shell · ${subject}`
  }

  const assignment = script.match(/(?:const|let|var)\s+(\w+)\s*=\s*["'`]([^"'`]+)["'`]/)
  if (!assignment) return null

  const variable = assignment[1]
  const path = assignment[2]
  const toolMatch = script.match(new RegExp(`tools\\.(read|write|edit)\\(\\{\\s*${variable}\\b`))
  const tool = toolMatch?.[1] ?? (script.includes("tools.write") ? "write" : script.includes("tools.read") ? "read" : null)
  if (!tool) return null

  const file = baseName(path)
  return file ? `${tool} · ${file}` : null
}

function labelFor(row: ExecuteRow): string {
  const script = string(row.script)
  const subject = pickSubject(toolCalls(row.calls_json))
  if (subject) return fitLabel(subject)

  const fromCode = codeFallback(script)
  if (fromCode) return fitLabel(fromCode)

  const comment = script.match(/^\s*(?:\/\/|\/\*)\s*([^\n*]{3,60})/)
  if (comment) {
    const text = comment[1].replace(/\*\/\s*$/, "").trim()
    if (text) return fitLabel(text)
  }

  const names = toolNames(row.calls_json, script)
  const base = names.slice(0, 2).join(" + ") || "execute"
  return fitLabel(base)
}

function errorFor(row: ExecuteRow): string | null {
  if (row.status === "completed") return null
  const message = string(row.error).trim()
  if (message) return preview(message, 160)
  if (row.status === "running" || row.status === "pending") return "em execução"
  return preview(row.status, 80)
}

function mapRun(row: ExecuteRow): InspectRun {
  const gate = Boolean(row.gate)
  const completed = row.completed === null ? null : number(row.completed)
  return {
    id: string(row.id),
    created: number(row.created),
    completed,
    ms: completed === null ? null : Math.max(0, completed - number(row.created)),
    calls: number(row.calls),
    loops: number(row.loops),
    parallel: Boolean(row.parallel),
    gate,
    status: string(row.status, "unknown"),
    bytesOut: number(row.bytes),
    warn: Boolean(row.warn),
    trunc: Boolean(row.trunc),
    kind: kindFor(row, gate),
    label: labelFor(row),
    script: fullText(string(row.script)),
    output: fullText(string(row.output)),
    error: errorFor(row),
  }
}

function mapTotals(row: TotalsRow | null): InspectTotals {
  return {
    execs: number(row?.execs),
    calls: number(row?.calls),
    single: number(row?.single),
    buckets: {
      one: number(row?.b_one),
      twoThree: number(row?.b_two_three),
      fourTen: number(row?.b_four_ten),
      elevenPlus: number(row?.b_eleven_plus),
    },
    parallel: number(row?.parallel),
    loops: number(row?.loops),
    gates: number(row?.gates),
    warns: number(row?.warns),
    truncs: number(row?.truncs),
    errors: number(row?.errors),
    bytesOut: number(row?.bytesOut),
    ms: number(row?.ms),
    medianCalls: number(row?.medianCalls),
    maxCalls: number(row?.maxCalls),
  }
}

export function inspectSession(input: {
  sessionID: string
  limit?: number
  dbPath?: string
}): InspectOutcome {
  const dbPath = input.dbPath ?? databasePath()
  if (!existsSync(dbPath)) {
    return {
      ok: false,
      dbPath,
      error: { type: "db_missing", message: "Banco de dados não encontrado.", path: dbPath },
    }
  }

  const limit = clampLimit(input.limit)
  const cacheKey = `${dbPath}\0${input.sessionID}\0${limit}`
  let db: Database | undefined
  try {
    db = new Database(dbPath, { readonly: true, create: false })
    registerLoopFunction(db)
    db.exec("PRAGMA query_only = ON")
    db.exec("PRAGMA busy_timeout = 2000")

    const cached = resultCache.get(cacheKey)
    if (cached && Date.now() < cached.expires) {
      return { ok: true, dbPath, value: cached.value }
    }

    const markerRow = db.query<MarkerRow>(MARKER_SQL).get(input.sessionID, input.sessionID)
    const marker = `${markerRow?.part ?? 0}:${markerRow?.session ?? 0}`
    if (cached && cached.marker === marker) {
      cached.expires = Date.now() + CACHE_TTL
      return { ok: true, dbPath, value: cached.value }
    }

    const sessionRow = db.query<SessionRow>(SESSION_SQL).get(input.sessionID)
    if (!sessionRow) {
      return {
        ok: false,
        dbPath,
        error: {
          type: "session_not_found",
          message: "Sessão não encontrada.",
          sessionID: input.sessionID,
        },
      }
    }

    const runs = db.query<ExecuteRow>(RUNS_SQL).all(input.sessionID, limit)
    const totals = mapTotals(db.query<TotalsRow>(TOTALS_SQL).get(input.sessionID))
    const busy = Boolean(db.query<BusyRow>(BUSY_SQL).get(input.sessionID)?.busy)
    const childRows = db.query<ChildRow>(CHILDREN_SQL).all(input.sessionID)
    const childTotals = db.query<TotalsRow>(TOTALS_SQL)

    const children: InspectChild[] = childRows.map((child) => {
      const aggregate = childTotals.get(child.id)
      return {
        id: child.id,
        title: string(child.title, "sem título"),
        agent: string(child.agent),
        execs: number(aggregate?.execs),
        single: number(aggregate?.single),
        errors: number(aggregate?.errors),
        bytesOut: number(aggregate?.bytesOut),
        updated: number(child.time_updated),
      }
    })

    const value: InspectResult = {
      session: {
        id: sessionRow.id,
        title: string(sessionRow.title, "sem título"),
        agent: string(sessionRow.agent),
        parentID: sessionRow.parent_id ? string(sessionRow.parent_id) : null,
        cost: number(sessionRow.cost),
        tokensInput: number(sessionRow.tokens_input),
        tokensOutput: number(sessionRow.tokens_output),
        updated: number(sessionRow.time_updated),
        busy,
      },
      totals,
      runs: runs.map(mapRun),
      children,
    }

    if (resultCache.size >= CACHE_MAX) {
      const oldest = resultCache.keys().next().value
      if (oldest) resultCache.delete(oldest)
    }
    resultCache.set(cacheKey, { value, marker, expires: Date.now() + CACHE_TTL })
    return { ok: true, dbPath, value }
  } catch {
    return {
      ok: false,
      dbPath,
      error: {
        type: "db_missing",
        message: "Banco de dados sem acesso de leitura.",
        path: dbPath,
      },
    }
  } finally {
    db?.close()
  }
}


export function readRunDossier(input: { sessionID: string; runID: string; dbPath?: string }): RunDossierOutcome {
  const dbPath = input.dbPath ?? databasePath()
  if (!existsSync(dbPath)) {
    return {
      ok: false,
      dbPath,
      error: { type: "db_missing", message: "Banco de dados não encontrado.", path: dbPath },
    }
  }

  let db: Database | undefined
  try {
    db = new Database(dbPath, { readonly: true, create: false })
    registerLoopFunction(db)
    db.exec("PRAGMA query_only = ON")
    db.exec("PRAGMA busy_timeout = 2000")

    const sessionRow = db.query<SessionRow>(SESSION_SQL).get(input.sessionID)
    if (!sessionRow) {
      return {
        ok: false,
        dbPath,
        error: { type: "session_not_found", message: "Sessão não encontrada.", sessionID: input.sessionID },
      }
    }

    const row = db.query<ExecuteRow>(RUN_BY_ID_SQL).get(input.sessionID, input.runID)
    if (!row) {
      return {
        ok: false,
        dbPath,
        error: { type: "run_not_found", message: "Execução não encontrada.", runID: input.runID },
      }
    }

    const totals = mapTotals(db.query<TotalsRow>(TOTALS_SQL).get(input.sessionID))
    const counts = new Map<string, number>()
    for (const call of toolCalls(row.calls_json)) counts.set(call.tool, (counts.get(call.tool) ?? 0) + 1)
    if (counts.size === 0) {
      for (const name of toolNames(row.calls_json, row.script)) counts.set(name, 1)
    }
    const tools = [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name))

    const busy = Boolean(db.query<BusyRow>(BUSY_SQL).get(input.sessionID)?.busy)
    const session: InspectSession = {
      id: sessionRow.id,
      title: string(sessionRow.title, "sem título"),
      agent: string(sessionRow.agent),
      parentID: sessionRow.parent_id ? string(sessionRow.parent_id) : null,
      cost: number(sessionRow.cost),
      tokensInput: number(sessionRow.tokens_input),
      tokensOutput: number(sessionRow.tokens_output),
      updated: number(sessionRow.time_updated),
      busy,
    }

    return { ok: true, dbPath, value: { session, totals, run: mapRun(row), tools } }
  } catch {
    return {
      ok: false,
      dbPath,
      error: { type: "db_missing", message: "Banco de dados sem acesso de leitura.", path: dbPath },
    }
  } finally {
    db?.close()
  }
}
