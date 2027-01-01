import { readFile } from "node:fs/promises"
import { homedir } from "node:os"
import { join } from "node:path"
import { readRunDossier } from "./inspect"
import {
  buildDossier,
  parseChatResponse,
  prepareHistory,
  type ChatIssue,
  type ChatMessage,
  type ChatResult,
  type ChatUsage,
} from "./triage"

const ENDPOINT = "https://api.deepseek.com/chat/completions"
const MODEL = "deepseek-chat"
const TIMEOUT_MS = 30_000

export interface ChatRequest {
  sessionID: string
  runID: string
  history: readonly ChatMessage[]
  summary?: string
}

export interface ChatOptions {
  dbPath?: string
  authPath?: string
  endpoint?: string
  model?: string
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

export interface DeepSeekCall {
  content: string
  usage: ChatUsage
}

class ChatFailure extends Error {}

const DEFAULT_AUTH_PATH = join(homedir(), ".local", "share", "opencode", "auth.json")

async function readKey(authPath: string): Promise<string> {
  let parsed: unknown
  try {
    parsed = JSON.parse(await readFile(authPath, "utf8"))
  } catch {
    throw new ChatFailure("DeepSeek key missing.")
  }
  if (!parsed || typeof parsed !== "object") throw new ChatFailure("DeepSeek key missing.")
  const deepseek = (parsed as Record<string, unknown>).deepseek
  if (!deepseek || typeof deepseek !== "object") throw new ChatFailure("DeepSeek key missing.")
  const key = (deepseek as Record<string, unknown>).key
  if (typeof key !== "string" || !key.trim()) throw new ChatFailure("DeepSeek key missing.")
  return key
}

async function callDeepSeek(
  messages: { role: string; content: string }[],
  key: string,
  options: ChatOptions,
  json: boolean,
  maxTokens: number,
): Promise<DeepSeekCall> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TIMEOUT_MS)
  const pause = () => new Promise((resolve) => setTimeout(resolve, 300))
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await (options.fetchImpl ?? fetch)(options.endpoint ?? ENDPOINT, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: options.model ?? MODEL,
            messages,
            temperature: 0.2,
            max_tokens: maxTokens,
            response_format: { type: json ? "json_object" : "text" },
          }),
          signal: controller.signal,
        })
        if (!response.ok) {
          const retryable = response.status === 429 || response.status >= 500
          if (retryable && attempt === 0) {
            await pause()
            continue
          }
          throw new ChatFailure(`DeepSeek respondeu ${response.status}.`)
        }
        const data = (await response.json()) as {
          error?: { message?: unknown }
          choices?: {
            finish_reason?: unknown
            message?: { content?: unknown; reasoning_content?: unknown }
          }[]
          usage?: { prompt_tokens?: unknown; completion_tokens?: unknown }
        }
        if (data.error) {
          const detail = typeof data.error.message === "string" && data.error.message.trim() ? `DeepSeek: ${data.error.message.trim().slice(0, 160)}` : "DeepSeek refused the request."
          if (attempt === 0) {
            await pause()
            continue
          }
          throw new ChatFailure(detail)
        }
        const message = data.choices?.[0]?.message
        let content = message?.content
        const reasoning = typeof message?.reasoning_content === "string" ? message.reasoning_content.trim() : ""
        if ((typeof content !== "string" || !content.trim()) && reasoning) {
          content = reasoning.slice(0, 4000)
        }
        if (typeof content !== "string" || !content.trim()) {
          if (attempt === 0) {
            await pause()
            continue
          }
          throw new ChatFailure("DeepSeek returned no response.")
        }
        return {
          content,
          usage: {
            input: typeof data.usage?.prompt_tokens === "number" ? data.usage.prompt_tokens : 0,
            output: typeof data.usage?.completion_tokens === "number" ? data.usage.completion_tokens : 0,
          },
        }
      } catch (error) {
        if (error instanceof ChatFailure) throw error
        if (error instanceof Error && error.name === "AbortError") throw new ChatFailure("DeepSeek timed out after 30 s.")
        if (attempt === 0) {
          await pause()
          continue
        }
        throw new ChatFailure("Failed to talk to DeepSeek.")
      }
    }
    throw new ChatFailure("DeepSeek returned no response.")
  } finally {
    clearTimeout(timer)
  }
}

async function summarizeOlder(
  older: readonly ChatMessage[],
  previousSummary: string | undefined,
  key: string,
  options: ChatOptions,
): Promise<{ text: string; usage: ChatUsage }> {
  const prior = previousSummary ? `Previous summary:\n${previousSummary}\n\n` : ""
  const history = older.map((message) => `${message.role}: ${message.content}`).join("\n\n")
  const result = await callDeepSeek(
    [
      {
        role: "system",
        content:
          "Summarize the older triage conversation in English, preserving facts, decisions, questions and requests. Do not invent. Reply with short text.",
      },
      { role: "user", content: `${prior}Older messages:\n${history}` },
    ],
    key,
    options,
    false,
    500,
  )
  return { text: result.content.trim(), usage: result.usage }
}

function systemPrompt(dossier: string): string {
  return `You are an analyst of agent behavior in Code Mode.

Analyze the run dossier and respond in English, in markdown. Never return a single block of text and never write an introduction or closing. Use exactly this format, with a list in every section:
## What happened
- One short item with the main fact. At most 3 sentences.
## What it cost
- One to three items. At most 3 sentences per item.
## What I would do differently
- Two or three items. At most 3 sentences per item.
When the subject is "pedido", add ## Request and describe the issue.

Every enumeration becomes a bulleted list, never a run-on sentence with parentheses. Tool names always in backticks, for example read, memory and shell. No item or paragraph may exceed 3 short sentences. Do not use em dash; use a comma or period.

Diagnose why the script had the number of calls recorded in the dossier, whether it anticipated independent actions, whether it did fan-out on discovery, whether it ran a gate, whether it truncated output and where it could have done more in a single script. Answer questions only based on the dossier; if data is missing, say what is missing. Never invent.

The "calls" and "tools" fields of the dossier are immutable facts. Never write a number of calls different from the "calls" field and never list tools different from the "tools" field. If the question cites a number different from the dossier, correct it with the dossier number. Do not repeat these facts in a list; use the numbers and tools inside the text.

Classify the subject:
- "duvida": question, explanation or analysis. In this case "issue" is null.
- "pedido": request for change, fix, improvement or issue. In this case "issue" is required.

When there is an issue, the markdown body must contain the source run (session, runID, time and calls), the problem and the proposal. Use one label: "feature", "correcao" or "bug".

Respond only valid JSON in the format:
{"reply":"text in English","kind":"duvida"|"pedido","issue":{"title":"...","body":"markdown","label":"feature"|"correcao"|"bug"}|null}

Dossier:
${dossier}`
}

export async function chatWithSpecialist(input: ChatRequest, options: ChatOptions = {}): Promise<ChatResult> {
  try {
    const dossier = readRunDossier({ sessionID: input.sessionID, runID: input.runID, dbPath: options.dbPath })
    if (!dossier.ok) return { error: dossier.error.message }
    const prompt = buildDossier({
      session: dossier.value.session,
      run: { ...dossier.value.run, tools: dossier.value.tools },
      totals: dossier.value.totals,
    })
    const key = await readKey(options.authPath ?? DEFAULT_AUTH_PATH)
    let usage: ChatUsage = { input: 0, output: 0 }
    const prepared = await prepareHistory(input.history, input.summary, async (older, previous) => {
      const summary = await summarizeOlder(older, previous, key, options)
      usage = { input: usage.input + summary.usage.input, output: usage.output + summary.usage.output }
      return summary.text
    })

    const messages: { role: string; content: string }[] = [{ role: "system", content: systemPrompt(prompt) }]
    if (prepared.summary) {
      messages.push({ role: "system", content: `Summary of the previous conversation:\n${prepared.summary}` })
    }
    messages.push(...prepared.recent.map((message) => ({ role: message.role, content: message.content })))

    const main = await callDeepSeek(messages, key, options, true, 1200)
    usage = { input: usage.input + main.usage.input, output: usage.output + main.usage.output }
    const parsed = parseChatResponse(main.content, usage)
    return { ...parsed, ...(prepared.summary ? { summary: prepared.summary } : {}), usage }
  } catch (error) {
    return { error: error instanceof ChatFailure ? error.message : "Failed to talk to the specialist." }
  }
}

export type { ChatIssue, ChatMessage, ChatResult, ChatUsage }
