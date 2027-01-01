import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import type { ChatRequest, ChatResult } from "./chat"

export interface InsightRecord {
  ts: string
  sessionID: string
  runID: string
  kind: string
  question: string
  reply: string
  issue: { title: string; label: string } | null
}

export interface InsightOptions {
  path?: string
  maxBytes?: number
  now?: () => Date
  onError?: (error: unknown) => void
}

const MAX_BYTES = 2 * 1024 * 1024
const MAX_QUESTION = 300
const MAX_REPLY = 4096

export function insightsPath(): string {
  const data = process.env.XDG_DATA_HOME?.trim()
  if (data) return join(data, "opencode", "codemode-insights.jsonl")
  return join(homedir(), ".local", "share", "opencode", "codemode-insights.jsonl")
}

export function buildInsight(
  request: ChatRequest,
  result: ChatResult,
  now: () => Date = () => new Date(),
): InsightRecord | null {
  if (result.error || typeof result.reply !== "string" || !result.reply.trim()) return null
  const question = [...request.history].reverse().find((message) => message.role === "user")?.content ?? ""
  return {
    ts: now().toISOString(),
    sessionID: request.sessionID,
    runID: request.runID,
    kind: result.kind === "pedido" ? "pedido" : "duvida",
    question: question.slice(0, MAX_QUESTION),
    reply: result.reply.slice(0, MAX_REPLY),
    issue: result.issue ? { title: result.issue.title, label: result.issue.label } : null,
  }
}

export function captureInsight(
  request: ChatRequest,
  result: ChatResult,
  options: InsightOptions = {},
): boolean {
  try {
    const record = buildInsight(request, result, options.now)
    if (!record) return false
    const path = options.path ?? insightsPath()
    const maxBytes = options.maxBytes ?? MAX_BYTES
    mkdirSync(dirname(path), { recursive: true })
    try {
      if (statSync(path).size >= maxBytes) renameSync(path, `${path}.1`)
    } catch (error) {
      const code = (error as { code?: string } | null)?.code
      if (code !== "ENOENT") {
        if (options.onError) options.onError(error)
        else console.error("captureInsight: falha ao rotacionar insights", error)
      }
    }
    appendFileSync(path, `${JSON.stringify(record)}\n`)
    return true
  } catch (error) {
    if (options.onError) options.onError(error)
    else console.error("captureInsight: falha ao gravar insight", error)
    return false
  }
}
