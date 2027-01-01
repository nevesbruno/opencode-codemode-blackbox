import { Database } from "bun:sqlite"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { databasePath } from "../src/inspect"

export interface Insight {
  ts: string
  sessionID: string
  runID: string
  kind: string
  question: string
  reply: string
  issue: { title: string; label: string } | null
}

export interface SeminarRun {
  id: string
  sessionID: string
  agent: string
  created: number
  calls: number
  gate: boolean
  parallel: boolean
  script: string
}

export interface LoadedRuns {
  runs: SeminarRun[]
  aborted: number
}

export interface SeminarOptions {
  insightsPath?: string
  dbPath?: string
  outDir?: string
  now?: Date
}

export interface SeminarResult {
  path: string
  content: string
  mode: "insights" | "scripts"
  leader: string | null
}

interface Bucket {
  name: string
  pattern: RegExp
}

interface Pattern {
  name: string
  items: SeminarRun[]
}

const DAY = 24 * 60 * 60 * 1000
const BUCKETS: Bucket[] = [
  { name: "fixed wait", pattern: /fixed wait|\bsleep\b|\bwait\b|wait for|timer|\bdelay\b|polling/i },
  { name: "parallelism", pattern: /parallel|promise\.all|simult/i },
  { name: "missing gate", pattern: /\bgate\b|no gate|no test|did not run|validat/i },
  { name: "fan-out", pattern: /fan-?out|group|discover/i },
  { name: "screenshot/scroll repetition", pattern: /screenshot|scroll|screen capture|repeat.*(screen|capture)/i },
  { name: "early reading", pattern: /early read|read ahead|pre-?read|read before/i },
  { name: "truncation", pattern: /trunc|cut off|\bslice\b|output cut/i },
]

function repoRoot(): string {
  return dirname(dirname(fileURLToPath(import.meta.url)))
}

export function defaultInsightsPath(): string {
  const data = process.env.XDG_DATA_HOME?.trim()
  if (data) return join(data, "opencode", "codemode-insights.jsonl")
  return join(homedir(), ".local", "share", "opencode", "codemode-insights.jsonl")
}

function day(ms: number): string {
  const date = new Date(ms)
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const base = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${base}`
}

function percent(part: number, total: number): string {
  if (total === 0) return "0%"
  return `${Math.round((part / total) * 100)}%`
}

function average(total: number, count: number): string {
  if (count === 0) return "0"
  return (total / count).toFixed(1).replace(".", ",")
}

function callsOf(code: string, callsJson: unknown): number {
  if (Array.isArray(callsJson)) return callsJson.length
  return (code.length - code.replace(/tools\./g, "").length) / 6
}

function hasGate(code: string): boolean {
  if (!code.includes("exitCode")) return false
  return /cargo test|npm test|pytest|vitest|tests\/.*\.sh/.test(code)
}

const EDIT_CALL = /\btools(?:\.(?:edit|write|apply_patch)\b|\[\s*["'](?:edit|write|apply_patch)["']\s*\])/

export function readInsights(path: string, since: number): Insight[] {
  if (!existsSync(path)) return []
  const rows: Insight[] = []
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (!line.trim()) continue
    try {
      const value = JSON.parse(line) as Partial<Insight>
      if (typeof value.ts !== "string") continue
      const ts = Date.parse(value.ts)
      if (!Number.isFinite(ts) || ts < since) continue
      rows.push({
        ts: value.ts,
        sessionID: typeof value.sessionID === "string" ? value.sessionID : "",
        runID: typeof value.runID === "string" ? value.runID : "",
        kind: typeof value.kind === "string" ? value.kind : "",
        question: typeof value.question === "string" ? value.question : "",
        reply: typeof value.reply === "string" ? value.reply : "",
        issue: value.issue && typeof value.issue === "object" ? value.issue : null,
      })
    } catch {
      // invalid line is ignored, never becomes an instruction
    }
  }
  return rows
}

export function loadRuns(dbPath: string, since: number): LoadedRuns {
  if (!existsSync(dbPath)) return { runs: [], aborted: 0 }
  let db: Database | undefined
  try {
    db = new Database(dbPath, { readonly: true, create: false })
    db.exec("PRAGMA query_only = ON")
    const rows = db
      .query<{ session_id: string; data: string; time_created: number; agent: string | null }>(
        `SELECT sp.session_id AS session_id, sp.data AS data, sp.time_created AS time_created, s.agent AS agent
         FROM session_part sp
         LEFT JOIN session_v2 s ON s.id = sp.session_id
         WHERE sp.type = 'tool'
           AND json_extract(sp.data, '$.name') = 'execute'
           AND COALESCE(CAST(json_extract(sp.data, '$.time.created') AS INTEGER), sp.time_created) >= ?`,
      )
      .all(since)
    let aborted = 0
    const runs = rows.flatMap((row) => {
      try {
        const data = JSON.parse(row.data) as {
          id?: string
          time?: { created?: number }
          state?: { input?: { code?: string }; status?: unknown; metadata?: { toolCalls?: unknown } }
        }
        if (data.state?.status !== "completed") {
          aborted += 1
          return []
        }
        const script = data.state?.input?.code ?? ""
        const created = Number(data.time?.created ?? row.time_created)
        if (!Number.isFinite(created)) return []
        return [
          {
            id: data.id ?? "",
            sessionID: row.session_id,
            agent: row.agent?.trim() || "unknown",
            created,
            calls: callsOf(script, data.state?.metadata?.toolCalls),
            gate: hasGate(script),
            parallel: script.includes("Promise.all"),
            script,
          },
        ]
      } catch {
        return []
      }
    })
    return { runs, aborted }
  } catch {
    return { runs: [], aborted: 0 }
  } finally {
    db?.close()
  }
}

function familyMetrics(runs: SeminarRun[], start: number, end: number) {
  const map = new Map<string, { execs: number; calls: number; single: number; gates: number }>()
  for (const run of runs) {
    if (run.created < start || run.created >= end) continue
    const row = map.get(run.agent) ?? { execs: 0, calls: 0, single: 0, gates: 0 }
    row.execs += 1
    row.calls += run.calls
    if (run.calls <= 1) row.single += 1
    if (run.gate) row.gates += 1
    map.set(run.agent, row)
  }
  return map
}

function evidence(insights: Insight[], runs: SeminarRun[]): string[] {
  const calls = new Map(runs.map((run) => [run.id, run.calls]))
  const seen = new Set<string>()
  const lines: string[] = []
  for (const insight of insights) {
    if (seen.has(insight.runID) || lines.length >= 3) continue
    seen.add(insight.runID)
    const callsValue = calls.get(insight.runID)
    lines.push(
      `- run \`${insight.runID || "?"}\` · session \`${insight.sessionID || "?"}\` · ${
        callsValue === undefined ? "calls ?" : `${callsValue} calls`
      }`,
    )
  }
  return lines
}

function scriptEvidence(items: SeminarRun[]): string[] {
  return items.slice(0, 3).map(
    (run) => `- run \`${run.id || "?"}\` · session \`${run.sessionID || "?"}\` · ${run.calls} calls`,
  )
}

function candidateFor(name: string): { change: string; target: string } {
  switch (name) {
    case "fixed wait":
      return {
        change: "Replace fixed wait with a condition check with a short timeout.",
        target: "average calls",
      }
    case "parallelism":
      return {
        change: "Anticipate independent calls in a single parallel fan-out.",
        target: "average calls",
      }
    case "missing gate":
      return {
        change: "Require a gate at the end of every execute that changes a file.",
        target: "gate rate",
      }
    case "fan-out":
      return {
        change: "Group independent reads into the first script of the execute.",
        target: "average calls",
      }
    case "screenshot/scroll repetition":
      return {
        change: "Reuse the previous capture instead of repeating screenshot or scroll.",
        target: "average calls",
      }
    case "early reading":
      return {
        change: "Read the necessary files before the first edit.",
        target: "average calls",
      }
    case "truncation":
      return {
        change: "Truncate output at the point of use and reread only the needed fragment.",
        target: "average calls",
      }
    case "edit without gate":
      return {
        change: "Require a gate at the end of every execute that changes a file.",
        target: "gate rate",
      }
    default:
      return {
        change: "Reduce repeated calls in the same execute.",
        target: "average calls",
      }
  }
}

export function runSeminar(options: SeminarOptions = {}): SeminarResult {
  const now = options.now ?? new Date()
  const nowMs = now.getTime()
  const insightsPath = options.insightsPath ?? defaultInsightsPath()
  const dbPath = options.dbPath ?? databasePath()
  const outDir = options.outDir ?? join(repoRoot(), "docs", "seminar")
  const insights = readInsights(insightsPath, nowMs - 14 * DAY)
  const { runs, aborted } = loadRuns(dbPath, nowMs - 14 * DAY)
  const current = familyMetrics(runs, nowMs - 7 * DAY, nowMs)
  const previous = familyMetrics(runs, nowMs - 14 * DAY, nowMs - 7 * DAY)
  const families = [...new Set([...current.keys(), ...previous.keys()])].sort((a, b) => {
    const diff = (current.get(b)?.execs ?? 0) - (current.get(a)?.execs ?? 0)
    return diff === 0 ? a.localeCompare(b) : diff
  })

  const counts = BUCKETS.map((bucket) => ({
    ...bucket,
    items: insights.filter((insight) => bucket.pattern.test(`${insight.question}\n${insight.reply}`)),
  }))
  const mode: "insights" | "scripts" = insights.length > 0 ? "insights" : "scripts"
  const patterns: Pattern[] =
    mode === "insights"
      ? counts.filter((bucket) => bucket.items.length > 0).map((bucket) => ({ name: bucket.name, items: [] }))
      : [
          {
            name: "edit without gate",
            items: runs.filter((run) => EDIT_CALL.test(run.script) && !run.gate),
          },
          // "two sequential calls" would measure intra-script latency, not model
          // round-trip, and infers neither dependency nor state; so it left the seminar.
        ]

  let leader: string | null = null
  let leaderCount = 0
  if (mode === "insights") {
    for (const bucket of counts) {
      if (bucket.items.length > leaderCount) {
        leader = bucket.name
        leaderCount = bucket.items.length
      }
    }
  } else {
    for (const pattern of patterns) {
      if (pattern.items.length > leaderCount) {
        leader = pattern.name
        leaderCount = pattern.items.length
      }
    }
  }
  const dominant = leader !== null && leaderCount >= 3
  const date = day(nowMs)
  const lines: string[] = [
    `# Code Mode Seminar · ${date}`,
    "",
    `Insight window: ${day(nowMs - 14 * DAY)} to ${date}. Metrics: last 7 days vs. the previous 7.`,
    ...(aborted > 0 ? [`Aborts in window: ${aborted} (outside metrics).`] : []),
    "",
    "## Metrics by family",
    "",
  ]

  if (families.length === 0) {
    lines.push("No runs in the database for the window.", "")
  } else {
    lines.push(
      "| agent | runs 7d | previous 7d runs | single call | previous single call | gate | previous gate | average calls | previous average |",
      "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    )
    for (const family of families) {
      const cur = current.get(family) ?? { execs: 0, calls: 0, single: 0, gates: 0 }
      const prev = previous.get(family) ?? { execs: 0, calls: 0, single: 0, gates: 0 }
      lines.push(
        `| ${family} | ${cur.execs} | ${prev.execs} | ${percent(cur.single, cur.execs)} | ${percent(prev.single, prev.execs)} | ${percent(cur.gates, cur.execs)} | ${percent(prev.gates, prev.execs)} | ${average(cur.calls, cur.execs)} | ${average(prev.calls, prev.execs)} |`,
      )
    }
    lines.push("")
  }

  lines.push("## Insights by bucket", "")
  for (const bucket of counts) {
    lines.push(`### ${bucket.name} (${bucket.items.length})`)
    const items = evidence(bucket.items, runs)
    lines.push(...(items.length > 0 ? items : ["- no evidence in window"]))
    lines.push("")
  }

  if (mode === "scripts") {
    lines.push("## Direct script analysis", "")
    lines.push(
      "JSONL empty or missing. The report fell back to reading scripts from the database.",
      "Edit heuristic: script with edit, write or apply_patch and no test with exitCode.",
      "",
    )
    for (const pattern of patterns) {
      lines.push(`### ${pattern.name} (${pattern.items.length})`)
      const items = scriptEvidence(pattern.items)
      lines.push(...(items.length > 0 ? items : ["- no evidence in window"]))
      lines.push("")
    }
  }

  if (dominant && leader) {
    const candidate = candidateFor(leader)
    lines.push("## Leading pattern", "")
    lines.push(
      `${leader} with ${leaderCount} occurrences.`,
      "",
      "## Candidate change",
      "",
      `\`${candidate.change}\``,
      "",
      `Target metric: ${candidate.target}.`,
      "Rollback: remove the candidate instruction and keep the previous text.",
      "",
    )
  } else {
    lines.push("## Pattern", "", "No dominant pattern. No change proposed.", "")
  }

  lines.push("The report is a suggestion and does not change contract, guard or config.", "")
  const content = lines.join("\n")
  mkdirSync(outDir, { recursive: true })
  const path = join(outDir, `${date}.md`)
  writeFileSync(path, content)
  return { path, content, mode, leader: dominant ? leader : null }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = runSeminar()
  console.log(result.path)
  console.log(`mode=${result.mode} pattern=${result.leader ?? "no dominant pattern"}`)
}
