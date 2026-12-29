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
    throw new ChatFailure("Chave DeepSeek ausente.")
  }
  if (!parsed || typeof parsed !== "object") throw new ChatFailure("Chave DeepSeek ausente.")
  const deepseek = (parsed as Record<string, unknown>).deepseek
  if (!deepseek || typeof deepseek !== "object") throw new ChatFailure("Chave DeepSeek ausente.")
  const key = (deepseek as Record<string, unknown>).key
  if (typeof key !== "string" || !key.trim()) throw new ChatFailure("Chave DeepSeek ausente.")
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
          const detail = typeof data.error.message === "string" && data.error.message.trim() ? `DeepSeek: ${data.error.message.trim().slice(0, 160)}` : "DeepSeek recusou a requisição."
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
          throw new ChatFailure("DeepSeek sem resposta.")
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
        if (error instanceof Error && error.name === "AbortError") throw new ChatFailure("DeepSeek excedeu 30 s.")
        if (attempt === 0) {
          await pause()
          continue
        }
        throw new ChatFailure("Falha ao falar com o DeepSeek.")
      }
    }
    throw new ChatFailure("DeepSeek sem resposta.")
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
  const prior = previousSummary ? `Resumo anterior:\n${previousSummary}\n\n` : ""
  const history = older.map((message) => `${message.role}: ${message.content}`).join("\n\n")
  const result = await callDeepSeek(
    [
      {
        role: "system",
        content:
          "Resuma a conversa antiga de triagem em português, preservando fatos, decisões, dúvidas e pedidos. Não invente. Responda em texto curto.",
      },
      { role: "user", content: `${prior}Mensagens antigas:\n${history}` },
    ],
    key,
    options,
    false,
    500,
  )
  return { text: result.content.trim(), usage: result.usage }
}

function systemPrompt(dossier: string): string {
  return `Você é um analista de comportamento de agentes em Code Mode.

Analise o dossiê da execução e responda em português, em markdown. Nunca devolva um bloco único de texto e nunca escreva introdução ou fecho. Use exatamente este formato, com lista em todas as seções:
## O que aconteceu
- Um item curto com o fato principal. No máximo 3 frases.
## O que custou
- Um a três itens. No máximo 3 frases por item.
## O que faria diferente
- Dois a três itens. No máximo 3 frases por item.
Quando o assunto for "pedido", acrescente ## Pedido e descreva a issue.

Toda enumeração vira lista com marcador, nunca frase corrida com parênteses. Nomes de ferramenta sempre entre crases, por exemplo read, memory e shell. Nenhum item ou parágrafo pode passar de 3 frases curtas. Não use travessão; use vírgula ou ponto.

Diagnostique por que o script teve a quantidade de chamadas registrada no dossiê, se antecipou ações independentes, se fez fan-out na descoberta, se rodou gate, se truncou saída e onde poderia ter feito mais num script só. Responda dúvidas apenas com base no dossiê; se faltar dado, diga o que falta. Nunca invente.

Os campos "chamadas" e "ferramentas" do dossiê são fatos imutáveis. Nunca escreva um número de chamadas diferente do campo "chamadas" e nunca liste ferramentas diferentes do campo "ferramentas". Se a pergunta citar um número diferente do dossiê, corrija com o número do dossiê. Não repita esses fatos em lista; use os números e as ferramentas dentro do texto.

Classifique o assunto:
- "duvida": pergunta, explicação ou análise. Nesse caso "issue" é null.
- "pedido": pedido de mudança, correção, melhoria ou issue. Nesse caso "issue" é obrigatória.

Quando houver issue, o corpo em markdown deve conter a execução de origem (sessão, runID, hora e chamadas), o problema e a proposta. Use uma label: "feature", "correcao" ou "bug".

Responda somente JSON válido no formato:
{"reply":"texto em português","kind":"duvida"|"pedido","issue":{"title":"...","body":"markdown","label":"feature"|"correcao"|"bug"}|null}

Dossiê:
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
      messages.push({ role: "system", content: `Resumo da conversa anterior:\n${prepared.summary}` })
    }
    messages.push(...prepared.recent.map((message) => ({ role: message.role, content: message.content })))

    const main = await callDeepSeek(messages, key, options, true, 1200)
    usage = { input: usage.input + main.usage.input, output: usage.output + main.usage.output }
    const parsed = parseChatResponse(main.content, usage)
    return { ...parsed, ...(prepared.summary ? { summary: prepared.summary } : {}), usage }
  } catch (error) {
    return { error: error instanceof ChatFailure ? error.message : "Falha ao falar com o especialista." }
  }
}

export type { ChatIssue, ChatMessage, ChatResult, ChatUsage }
