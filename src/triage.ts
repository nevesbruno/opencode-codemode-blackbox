import { formatAverage, formatBytes, formatClock, formatMs, formatPercent } from "./gui/format"
import type { InspectRun, InspectSession, InspectTotals } from "./inspect"

export type ChatRole = "user" | "assistant"
export type ChatKind = "duvida" | "pedido"
export type IssueLabel = "feature" | "correcao" | "bug"

export interface ChatMessage {
  role: ChatRole
  content: string
}

export interface ChatIssue {
  title: string
  body: string
  label: IssueLabel
}

export interface ChatUsage {
  input: number
  output: number
}

export interface ChatReply {
  reply: string
  kind: ChatKind
  issue: ChatIssue | null
  summary?: string
  usage?: ChatUsage
}

export interface ChatResult extends Partial<ChatReply> {
  error?: string
}

export interface RunTool {
  name: string
  count: number
}

export interface DossierRun {
  id: string
  created: number
  calls: number
  loops: number
  parallel: boolean
  gate: boolean
  bytesOut: number
  ms: number | null
  status: string
  script: string
  output: string
  tools: RunTool[]
}

export interface DossierInput {
  session: Pick<InspectSession, "id" | "title" | "agent">
  run: Pick<InspectRun, "id" | "created" | "calls" | "loops" | "parallel" | "gate" | "bytesOut" | "ms" | "status" | "script" | "output"> & {
    tools: RunTool[]
  }
  totals: InspectTotals
}

const SCRIPT_LIMIT = 4096
const OUTPUT_LIMIT = 2048
const CUT_MARKER = "\n\n[... cortado ...]"
const ISSUE_BASE = "https://github.com/nevesbruno/codemode-blackbox/issues/new"

export function truncateWithMarker(value: string, max: number, marker = CUT_MARKER): string {
  if (value.length <= max) return value
  const room = Math.max(0, max - marker.length)
  return `${value.slice(0, room).trimEnd()}${marker}`
}

export function bucketForCalls(calls: number): string {
  if (calls <= 1) return "1"
  if (calls <= 3) return "2 a 3"
  if (calls <= 10) return "4 a 10"
  return "11+"
}

export function buildDossier(input: DossierInput): string {
  const { session, run, totals } = input
  const tools = run.tools.length
    ? run.tools.map((tool) => `${tool.name} (${tool.count})`).join(", ")
    : "nenhuma ferramenta registrada"
  const singleRate = totals.execs > 0 ? (totals.buckets.one / totals.execs) * 100 : 0
  const averageCalls = totals.execs > 0 ? totals.calls / totals.execs : 0
  const script = truncateWithMarker(run.script, SCRIPT_LIMIT)
  const output = truncateWithMarker(run.output, OUTPUT_LIMIT)

  return [
    "FATOS IMUTÁVEIS",
    `runID: ${run.id}`,
    `chamadas: ${run.calls}`,
    `ferramentas: ${tools}`,
    "",
    "SESSÃO",
    `id: ${session.id}`,
    `título: ${session.title}`,
    `agente: ${session.agent}`,
    "",
    "EXECUÇÃO",
    `runID: ${run.id}`,
    `hora: ${formatClock(run.created)}`,
    `chamadas: ${run.calls}`,
    `loops: ${run.loops}`,
    `paralelo: ${run.parallel ? "sim" : "não"}`,
    `gate: ${run.gate ? "sim" : "não"}`,
    `bytes: ${formatBytes(run.bytesOut)}`,
    `duração: ${formatMs(run.ms)}`,
    `status: ${run.status}`,
    `ferramentas: ${tools}`,
    "",
    `script (até 4 KB):`,
    script || "sem script",
    "",
    `saída (até 2 KB):`,
    output || "sem saída",
    "",
    "CONTEXTO DA SESSÃO",
    `execuções: ${totals.execs}`,
    `taxa de 1 chamada: ${formatPercent(singleRate)}`,
    `média de chamadas: ${formatAverage(averageCalls)}`,
    `faixa da execução: ${bucketForCalls(run.calls)}`,
  ].join("\n")
}

export async function prepareHistory(
  messages: readonly ChatMessage[],
  summary: string | undefined,
  summarize: (older: readonly ChatMessage[], previousSummary?: string) => Promise<string>,
): Promise<{ recent: ChatMessage[]; summary?: string }> {
  if (messages.length <= 12) return { recent: [...messages], summary }
  const recent = messages.slice(-8)
  const older = messages.slice(0, -8)
  const next = await summarize(older, summary)
  return { recent: [...recent], summary: next.trim() || summary }
}

export function parseChatResponse(raw: string, usage?: ChatUsage): ChatReply {
  const text = raw.trim()
  try {
    const value = JSON.parse(text) as Record<string, unknown>
    const reply = typeof value.reply === "string" ? value.reply.trim() : ""
    const kind = value.kind === "duvida" || value.kind === "pedido" ? value.kind : null
    if (!reply || !kind) throw new Error("resposta estruturada incompleta")
    const issueValue = value.issue
    let issue: ChatIssue | null = null
    if (issueValue && typeof issueValue === "object") {
      const record = issueValue as Record<string, unknown>
      const title = typeof record.title === "string" ? record.title.trim() : ""
      const body = typeof record.body === "string" ? record.body.trim() : ""
      const label = record.label
      if (title && body && (label === "feature" || label === "correcao" || label === "bug")) {
        issue = { title, body, label }
      }
    }
    return { reply, kind, issue, usage }
  } catch {
    return {
      reply: text || "Não consegui estruturar a resposta do especialista.",
      kind: "duvida",
      issue: null,
      usage,
    }
  }
}

function issueUrl(title: string, body: string, label: IssueLabel): string {
  return `${ISSUE_BASE}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}&labels=${encodeURIComponent(`${label},triagem`)}`
}

export function buildIssueUrl(issue: ChatIssue, max = 7000): string {
  const title = issue.title.trim() || "Triagem Code Mode"
  const body = issue.body.trim()
  let url = issueUrl(title, body, issue.label)
  if (url.length <= max) return url

  const marker = "\n\n[... cortado ...]"
  let low = 0
  let high = body.length
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    const candidate = issueUrl(title, `${body.slice(0, middle)}${marker}`, issue.label)
    if (candidate.length <= max) low = middle
    else high = middle - 1
  }
  url = issueUrl(title, `${body.slice(0, low)}${marker}`, issue.label)
  if (url.length <= max) return url

  const titleMarker = "…"
  low = 0
  high = title.length
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    const candidate = issueUrl(`${title.slice(0, middle)}${titleMarker}`, marker.trim(), issue.label)
    if (candidate.length <= max) low = middle
    else high = middle - 1
  }
  return issueUrl(`${title.slice(0, low)}${titleMarker}`, marker.trim(), issue.label)
}

export function suggestionsForRun(run: Pick<InspectRun, "calls" | "trunc">): string[] {
  return [
    run.calls <= 1 ? "por que só 1 chamada?" : `por que ${run.calls} chamadas?`,
    run.trunc ? "o que foi truncado e o que ficou de fora?" : "o que foi descoberto e não usado?",
    run.calls <= 1 ? "esse script já está no menor número possível?" : "esse script poderia ser 1?",
  ]
}
