import { formatAverage, formatBytes, formatClock, formatMs, formatPercent } from "./format"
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
const CUT_MARKER = "\n\n[... cut ...]"
const ISSUE_BASE = "https://github.com/nevesbruno/codemode-blackbox/issues/new"

export function truncateWithMarker(value: string, max: number, marker = CUT_MARKER): string {
  if (value.length <= max) return value
  const room = Math.max(0, max - marker.length)
  return `${value.slice(0, room).trimEnd()}${marker}`
}

export function bucketForCalls(calls: number): string {
  if (calls <= 1) return "1"
  if (calls <= 3) return "2 to 3"
  if (calls <= 10) return "4 to 10"
  return "11+"
}

export function buildDossier(input: DossierInput): string {
  const { session, run, totals } = input
  const tools = run.tools.length
    ? run.tools.map((tool) => `${tool.name} (${tool.count})`).join(", ")
    : "no tool recorded"
  const singleRate = totals.execs > 0 ? (totals.buckets.one / totals.execs) * 100 : 0
  const averageCalls = totals.execs > 0 ? totals.calls / totals.execs : 0
  const script = truncateWithMarker(run.script, SCRIPT_LIMIT)
  const output = truncateWithMarker(run.output, OUTPUT_LIMIT)

  return [
    "IMMUTABLE FACTS",
    `runID: ${run.id}`,
    `calls: ${run.calls}`,
    `tools: ${tools}`,
    "",
    "SESSION",
    `id: ${session.id}`,
    `title: ${session.title}`,
    `agent: ${session.agent}`,
    "",
    "RUN",
    `runID: ${run.id}`,
    `time: ${formatClock(run.created)}`,
    `calls: ${run.calls}`,
    `loops: ${run.loops}`,
    `parallel: ${run.parallel ? "yes" : "no"}`,
    `gate: ${run.gate ? "yes" : "no"}`,
    `bytes: ${formatBytes(run.bytesOut)}`,
    `duration: ${formatMs(run.ms)}`,
    `status: ${run.status}`,
    `tools: ${tools}`,
    "",
    `script (up to 4 KB):`,
    script || "no script",
    "",
    `output (up to 2 KB):`,
    output || "no output",
    "",
    "SESSION CONTEXT",
    `runs: ${totals.execs}`,
    `single-call rate: ${formatPercent(singleRate)}`,
    `average calls: ${formatAverage(averageCalls)}`,
    `run range: ${bucketForCalls(run.calls)}`,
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
    if (!reply || !kind) throw new Error("incomplete structured response")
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
      reply: text || "Could not structure the specialist response.",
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
  const title = issue.title.trim() || "Code Mode Triage"
  const body = issue.body.trim()
  let url = issueUrl(title, body, issue.label)
  if (url.length <= max) return url

  const marker = "\n\n[... cut ...]"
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
    run.calls <= 1 ? "why only 1 call?" : `why ${run.calls} calls?`,
    run.trunc ? "what was truncated and what was left out?" : "what was discovered and not used?",
    run.calls <= 1 ? "is this script already at the smallest possible number?" : "could this script be 1?",
  ]
}
