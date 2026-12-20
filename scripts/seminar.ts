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
  { name: "espera fixa", pattern: /espera fixa|\bsleep\b|\bwait\b|aguard|timer|\bdelay\b|polling/i },
  { name: "paralelismo", pattern: /paralel|parallel|promise\.all|simult/i },
  { name: "gate ausente", pattern: /\bgate\b|sem gate|sem teste|não rodou|nao rodou|valida(r|ção|cao)/i },
  { name: "fan-out", pattern: /fan-?out|agrup|descoberta/i },
  { name: "repetição de screenshot/scroll", pattern: /screenshot|scroll|captura de tela|repeti.*(tela|captura)/i },
  { name: "leitura antecipada", pattern: /leitura antecipada|antecip.*leitura|pre-?read|ler antes/i },
  { name: "truncamento", pattern: /trunc|cortad|\bslice\b|corte de (saída|texto)/i },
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
      // linha inválida é ignorada, nunca vira instrução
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
            agent: row.agent?.trim() || "desconhecido",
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
      `- run \`${insight.runID || "?"}\` · sessão \`${insight.sessionID || "?"}\` · ${
        callsValue === undefined ? "chamadas ?" : `${callsValue} chamadas`
      }`,
    )
  }
  return lines
}

function scriptEvidence(items: SeminarRun[]): string[] {
  return items.slice(0, 3).map(
    (run) => `- run \`${run.id || "?"}\` · sessão \`${run.sessionID || "?"}\` · ${run.calls} chamadas`,
  )
}

function candidateFor(name: string): { change: string; target: string } {
  switch (name) {
    case "espera fixa":
      return {
        change: "Substituir espera fixa por verificação de condição com timeout curto.",
        target: "média de chamadas",
      }
    case "paralelismo":
      return {
        change: "Antecipar chamadas independentes num único fan-out paralelo.",
        target: "média de chamadas",
      }
    case "gate ausente":
      return {
        change: "Exigir gate no fim de todo execute que altera arquivo.",
        target: "taxa de gate",
      }
    case "fan-out":
      return {
        change: "Agrupar leituras independentes no primeiro script do execute.",
        target: "média de chamadas",
      }
    case "repetição de screenshot/scroll":
      return {
        change: "Reusar a captura anterior em vez de repetir screenshot ou scroll.",
        target: "média de chamadas",
      }
    case "leitura antecipada":
      return {
        change: "Ler os arquivos necessários antes da primeira edição.",
        target: "média de chamadas",
      }
    case "truncamento":
      return {
        change: "Truncar a saída no ponto de uso e reler só o trecho necessário.",
        target: "média de chamadas",
      }
    case "edição sem gate":
      return {
        change: "Exigir gate no fim de todo execute que altera arquivo.",
        target: "taxa de gate",
      }
    default:
      return {
        change: "Reduzir chamadas repetidas no mesmo execute.",
        target: "média de chamadas",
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
            name: "edição sem gate",
            items: runs.filter((run) => EDIT_CALL.test(run.script) && !run.gate),
          },
          // "duas chamadas sequenciais" mediria latência intra-script, não round-trip de
          // modelo, e não infere dependência nem estado; por isso saiu do seminário.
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
    `# Seminário Code Mode · ${date}`,
    "",
    `Janela de insights: ${day(nowMs - 14 * DAY)} a ${date}. Métricas: últimos 7 dias contra os 7 anteriores.`,
    ...(aborted > 0 ? [`Abortos na janela: ${aborted} (fora das métricas).`] : []),
    "",
    "## Métricas por família",
    "",
  ]

  if (families.length === 0) {
    lines.push("Sem execuções no banco para a janela.", "")
  } else {
    lines.push(
      "| agente | execuções 7d | execuções 7d anteriores | chamada única | chamada única anterior | gate | gate anterior | média de chamadas | média anterior |",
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

  lines.push("## Insights por balde", "")
  for (const bucket of counts) {
    lines.push(`### ${bucket.name} (${bucket.items.length})`)
    const items = evidence(bucket.items, runs)
    lines.push(...(items.length > 0 ? items : ["- sem evidência na janela"]))
    lines.push("")
  }

  if (mode === "scripts") {
    lines.push("## Análise direta de scripts", "")
    lines.push(
      "JSONL vazio ou ausente. O relatório caiu para leitura dos scripts no banco.",
      "Heurística de edição: script com edit, write ou apply_patch e sem teste com exitCode.",
      "",
    )
    for (const pattern of patterns) {
      lines.push(`### ${pattern.name} (${pattern.items.length})`)
      const items = scriptEvidence(pattern.items)
      lines.push(...(items.length > 0 ? items : ["- sem evidência na janela"]))
      lines.push("")
    }
  }

  if (dominant && leader) {
    const candidate = candidateFor(leader)
    lines.push("## Padrão líder", "")
    lines.push(
      `${leader} com ${leaderCount} ocorrências.`,
      "",
      "## Mudança candidata",
      "",
      `\`${candidate.change}\``,
      "",
      `Métrica alvo: ${candidate.target}.`,
      "Rollback: remover a instrução candidata e manter o texto anterior.",
      "",
    )
  } else {
    lines.push("## Padrão", "", "Sem padrão dominante. Nenhuma mudança proposta.", "")
  }

  lines.push("O relatório é sugestão e não altera contrato, guard nem config.", "")
  const content = lines.join("\n")
  mkdirSync(outDir, { recursive: true })
  const path = join(outDir, `${date}.md`)
  writeFileSync(path, content)
  return { path, content, mode, leader: dominant ? leader : null }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = runSeminar()
  console.log(result.path)
  console.log(`modo=${result.mode} padrao=${result.leader ?? "sem padrão dominante"}`)
}
