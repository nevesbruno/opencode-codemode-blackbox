import { formatBytes } from "./format"

export interface Session {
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

export interface Totals {
  execs: number
  calls: number
  single: number
  buckets: { one: number; twoThree: number; fourTen: number; elevenPlus: number }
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

export interface Run {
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
  kind: string
  label: string
  script: string
  output: string
  error: string | null
}

export interface Child {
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
  session: Session
  totals: Totals
  runs: Run[]
  children: Child[]
}

export interface ChatMessage {
  role: "user" | "assistant"
  content: string
}

export interface ChatIssue {
  title: string
  body: string
  label: "feature" | "correcao" | "bug"
}

export interface ChatResult {
  reply?: string
  kind?: "duvida" | "pedido"
  issue?: ChatIssue | null
  summary?: string
  usage?: { input: number; output: number }
  error?: string
}

export type Filter = "all" | "single" | "errors"

export function isSingle(run: Run): boolean {
  return run.calls <= 1 && run.loops === 0
}

export function rpcPayload<T>(json: unknown): T | null {
  if (!json || typeof json !== "object") return null
  const record = json as Record<string, unknown>
  if ("output" in record) return (record.output as T | undefined) ?? null
  return record as T
}

export function visibleRuns(runs: readonly Run[] | undefined, filter: Filter): Run[] {
  if (!runs) return []
  if (filter === "single") return runs.filter(isSingle)
  if (filter === "errors") return runs.filter((run) => run.status === "error" || Boolean(run.error))
  return [...runs]
}

export function actionLabel(label: string): string {
  return label.replace(/\s*·\s*\d+\s+chamadas?$/u, "").trim()
}

export function toolsOf(run: Run): string[] {
  const label = actionLabel(run.label)
  if (!label) return []
  return label.split(/[,+]| e /u).map((part) => part.trim()).filter(Boolean)
}

export function runError(run: Run): string | null {
  if (run.error && run.error.trim()) return run.error.trim()
  if (run.status === "error") return "execução com erro"
  return null
}

export function errorText(value: unknown): string {
  if (typeof value === "string" && value.trim()) return value
  if (!value || typeof value !== "object") return "rpc indisponível"
  const record = value as Record<string, unknown>
  const data = record.data && typeof record.data === "object" ? (record.data as Record<string, unknown>) : undefined
  const type = record.type ?? data?.type
  if (type === "db_missing") return "sem acesso ao banco"
  if (type === "session_not_found") return "sessão não encontrada"
  if (typeof record.message === "string" && record.message.trim()) return record.message
  return "rpc indisponível"
}

export function summaryFor(data: InspectResult | null): string {
  if (!data) return ""
  const t = data.totals
  return [
    `sessão ${data.session.title} (${data.session.agent})`,
    `${t.execs} execuções`,
    `${t.calls} chamadas`,
    `${t.errors} erros`,
    `${t.parallel} paralelas`,
    `${t.gates} gates`,
    `${formatBytes(t.bytesOut)} de saída`,
  ].join(" · ")
}
