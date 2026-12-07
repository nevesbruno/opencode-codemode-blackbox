import { render } from "solid-js/web"
import { Blackbox } from "../src/gui/panel"
import type { MetricId, MetricsSection } from "../src/gui/metrics"
import { styles } from "../src/gui/styles"
import type { InspectResult, InspectRun } from "../src/rpc"
import type { ChatMessage, ChatResult } from "../src/triage"
import fixture from "./fixture.json"
import liveFixture from "./fixture-live.json"
import wideFixture from "./fixture-wide.json"
import "./preview.css"

declare global {
  interface Window {
    __bbBenchStart?: number
    __bbBenchFetches?: number
    __bbBenchMs?: number
    __bbFetchCount?: number
    __bbRuns?: readonly InspectRun[]
    __bbOpenExternal?: string
    __bbChatCalls?: number
  }
}

const params = new URLSearchParams(window.location.search)
const theme = params.get("theme") === "light" ? "light" : "dark"
const mode = params.get("mode") ?? "data"
const requestedWidth = Number(params.get("width") ?? "420")
const width = Number.isFinite(requestedWidth) ? Math.max(280, Math.min(1400, requestedWidth)) : 420
const bench = params.get("bench")
const select = params.get("select")
const panel = params.get("panel")
const wide = params.get("wide") === "1"
const live = params.get("live") === "1"
const source = (live ? liveFixture : wide ? wideFixture : fixture) as unknown as InspectResult
const limit = Number(params.get("limit") ?? "0")
const data =
  Number.isFinite(limit) && limit > 0 ? { ...source, runs: source.runs.slice(0, limit) } : source
window.__bbRuns = data.runs
const chatError = params.get("chaterror")
const realChat = params.get("real") === "1"
const chatEndpoint = params.get("chat") ?? "http://127.0.0.1:9731/chat"

const mockChat = async (input: { history: ChatMessage[] }): Promise<ChatResult> => {
  window.__bbChatCalls = (window.__bbChatCalls ?? 0) + 1
  await new Promise((resolve) => window.setTimeout(resolve, 180))
  if (chatError === "no_key") return { error: "Chave DeepSeek ausente." }
  if (chatError === "timeout") return { error: "DeepSeek excedeu 30 s." }
  const question = input.history[input.history.length - 1]?.content ?? ""
  if (/issue|pedido|corrig|melhor|implement/i.test(question)) {
    return {
      reply:
        "## O que aconteceu\n\nO pedido está claro. A execução agrupou descoberta e edição no mesmo script, mas repetiu leituras que poderiam virar um único fan-out.\n\n## O que custou\n\nCada leitura repetida gastou uma chamada e refez o mesmo contexto.\n\n## O que faria diferente\n\n- Um fan-out inicial para as leituras independentes.\n- Um único execute de edição com gate no fim.\n\n## Pedido\n\nA issue abaixo registra o problema e a proposta.",
      kind: "pedido",
      issue: {
        title: "Agrupar descoberta e edição em um único execute",
        body:
          "## Execução de origem\n\n- sessão: preview\n- runID: preview-run\n- hora: 01:00\n- chamadas: 4\n\n## Problema\n\nLeituras independentes foram feitas em chamadas separadas.\n\n## Proposta\n\nAgrupar as leituras em um fan-out e só então editar.",
        label: "feature",
      },
      usage: { input: 1240, output: 260 },
    }
  }
  return {
    reply:
      "## O que aconteceu\n\nA execução fez 4 chamadas porque separou descoberta e edição. O script não antecipou leituras independentes e não rodou gate.\n\n## O que custou\n\nA descoberta virou duas idas e voltas. A saída não foi truncada, mas o custo apareceu na repetição.\n\n## O que faria diferente\n\n- Um fan-out inicial com as leituras independentes.\n- Um único `execute` de edição e verificação.\n\nO gate rodaria uma vez, no fim, com a saída curta.",
    kind: "duvida",
    issue: null,
    usage: { input: 980, output: 180 },
  }
}

const realSpecialist = async (input: {
  sessionID: string
  runID: string
  history: ChatMessage[]
  summary?: string
}): Promise<ChatResult> => {
  window.__bbChatCalls = (window.__bbChatCalls ?? 0) + 1
  try {
    const response = await fetch(chatEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    })
    if (!response.ok) return { error: `especialista respondeu ${response.status}` }
    return (await response.json()) as ChatResult
  } catch {
    return { error: "especialista indisponível" }
  }
}

const specialistChat = realChat ? realSpecialist : mockChat

const PANEL_METRIC: Record<string, MetricId> = {
  exec: "exec",
  summary: "exec",
  one: "one",
  calls: "one",
  average: "average",
  output: "output",
  errors: "errors",
  rhythm: "errors",
  subagents: "exec",
}

const targetMetric = panel ? PANEL_METRIC[panel] : bench === "modal" ? "average" : undefined

document.documentElement.dataset.theme = theme
document.documentElement.style.colorScheme = theme
document.body.dataset.theme = theme

const empty: InspectResult = {
  ...data,
  session: {
    ...data.session,
    id: "ses_demo_empty",
    title: "Sessão sem Code Mode",
    cost: 0,
    tokensInput: 0,
    tokensOutput: 0,
    busy: false,
  },
  totals: {
    execs: 0,
    calls: 0,
    single: 0,
    buckets: { one: 0, twoThree: 0, fourTen: 0, elevenPlus: 0 },
    parallel: 0,
    loops: 0,
    gates: 0,
    warns: 0,
    truncs: 0,
    errors: 0,
    bytesOut: 0,
    ms: 0,
  },
  runs: [],
  children: [],
}

function bucketsFor(runs: readonly InspectRun[]) {
  const buckets = { one: 0, twoThree: 0, fourTen: 0, elevenPlus: 0 }
  for (const run of runs) {
    if (run.calls <= 1) buckets.one += 1
    else if (run.calls <= 3) buckets.twoThree += 1
    else if (run.calls <= 10) buckets.fourTen += 1
    else buckets.elevenPlus += 1
  }
  return buckets
}

function benchmark(base: InspectResult): InspectResult {
  const extra = Array.from({ length: 5 }, (_, index) => {
    const source = base.runs[index % base.runs.length]
    return {
      ...source,
      id: `bench_${index}_${source.id}`,
      created: base.session.updated + index + 1,
      completed: source.completed === null ? null : base.session.updated + index + 1 + (source.ms ?? 0),
      script: `${source.script}\n// bench ${index}`,
    }
  })
  const runs = [...extra, ...base.runs]
  return {
    ...base,
    session: { ...base.session, updated: base.session.updated + 10 },
    totals: {
      ...base.totals,
      execs: runs.length,
      single: base.totals.single + 2,
      buckets: bucketsFor(runs),
      bytesOut: base.totals.bytesOut + extra.reduce((sum, run) => sum + run.bytesOut, 0),
    },
    runs,
  }
}

const shown = bench ? benchmark(data) : mode === "empty" ? empty : data
const initial = mode === "loading" || mode === "error" ? undefined : shown
const selectedTarget =
  select === "oldest" ? data.runs[data.runs.length - 1] : select === "newest" ? data.runs[0] : undefined

const loadPanel = async () => {
  window.__bbFetchCount = (window.__bbFetchCount ?? 0) + 1
  if (bench) {
    window.__bbBenchFetches = (window.__bbBenchFetches ?? 0) + 1
    if (bench === "render" || bench === "selection") {
      const next = structuredClone(shown)
      if (bench === "render") window.__bbBenchStart = performance.now()
      return next
    }
    return shown
  }
  if (mode === "error") throw new Error("rpc indisponível")
  return shown
}

render(
  () => (
    <>
      <style>{styles}</style>
      <div class="bb-preview" data-theme={theme}>
        <div class="bb-preview-panel" style={`width:${width}px`}>
          <Blackbox
            sessionID={() => shown.session.id}
            initial={initial}
            initialExpanded={mode === "expanded" ? data.runs[0]?.id : selectedTarget?.id}
            initialFilter={mode === "single" ? "single" : mode === "errors" ? "errors" : "all"}
            initialChildrenOpen={mode === "children"}
            onRenderTime={
              bench === "render"
                ? (ms) => {
                    if (document.getElementById("bench-result")) return
                    const out = document.createElement("pre")
                    out.id = "bench-result"
                    out.textContent = `render_ms=${ms.toFixed(1)} runs=${shown.runs.length} fetches=${window.__bbBenchFetches ?? 0}`
                    document.body.appendChild(out)
                  }
                : undefined
            }
            load={loadPanel}
            chat={specialistChat}
            openExternal={(url) => {
              window.__bbOpenExternal = url
            }}
          />
        </div>
      </div>
    </>
  ),
  document.getElementById("root")!,
)

if (select === "oldest") {
  window.setTimeout(() => {
    const list = document.querySelector(".bb-list")
    if (list) list.scrollTop = list.scrollHeight
  }, 300)
}

if (targetMetric) {
  window.setTimeout(() => {
    document.querySelector<HTMLButtonElement>(`[data-metric="${targetMetric}"]`)?.click()
  }, 450)
  if (panel === "subagents") {
    window.setTimeout(() => {
      document.querySelector<HTMLAnchorElement>('[data-nav-section="subagents"]')?.click()
    }, 750)
  }
}

if (params.get("test") === "metrics") {
  void runMetricsTest()
}

async function runMetricsTest() {
  const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))
  await wait(500)

  const checks: {
    metric: MetricId
    dialog: boolean
    close: boolean
    section: string
    focus: boolean
    fetches: number
    closed: boolean
  }[] = []
  const metrics: MetricId[] = ["exec", "one", "average", "output", "errors"]
  const expected: Record<MetricId, MetricsSection> = {
    exec: "summary",
    one: "calls",
    average: "average",
    output: "output",
    errors: "rhythm",
  }

  for (const metric of metrics) {
    const button = document.querySelector<HTMLButtonElement>(`[data-metric="${metric}"]`)
    const before = window.__bbFetchCount ?? 0
    button?.click()
    await wait(180)

    const dialog = Boolean(document.querySelector(".bb-adv-modal"))
    const active = document.activeElement as HTMLElement | null
    const focus = document.getElementById(`bb-sec-${expected[metric]}`)?.getAttribute("data-focus") === "true"
    const close = Boolean(active?.classList.contains("bb-adv-close"))
    const after = window.__bbFetchCount ?? 0

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    await wait(120)
    const closed = !document.querySelector(".bb-adv-modal")

    checks.push({ metric, dialog, close, section: expected[metric], focus, fetches: after - before, closed })
  }

  const out = document.createElement("pre")
  out.id = "metrics-test"
  out.textContent = JSON.stringify(checks)
  document.body.appendChild(out)
}

if (bench === "render") {
  document.querySelector(".bb-root")?.dispatchEvent(
    new KeyboardEvent("keydown", { key: "r", bubbles: true, composed: true }),
  )
} else if (bench === "selection") {
  const read = () => {
    const row = document.querySelector(".bb-run--selected .bb-row")
    const summary = document.querySelector(".bb-head-summary")
    return {
      rowLabel: row?.querySelector(".bb-label")?.textContent ?? "",
      rowTime: row?.querySelector(".bb-time")?.textContent ?? "",
      detailLabel: summary?.querySelector(".bb-head-summary-label")?.textContent ?? "",
      detailTime: summary?.querySelector(".bb-head-summary-meta span")?.textContent ?? "",
      marker: Boolean(document.querySelector(".bb-tick-marker")),
    }
  }
  window.setTimeout(() => {
    const before = read()
    document.querySelector(".bb-root")?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "r", bubbles: true, composed: true }),
    )
    window.setTimeout(() => {
      const after = read()
      const out = document.createElement("pre")
      out.id = "selection-result"
      out.textContent = JSON.stringify({
        before,
        after,
        ok_before: before.rowLabel === before.detailLabel && before.rowTime === before.detailTime,
        ok_after: after.rowLabel === after.detailLabel && after.rowTime === after.detailTime,
        marker: after.marker,
      })
      document.body.appendChild(out)
    }, 800)
  }, 300)
} else if (bench === "fetch") {
  window.setTimeout(() => {
    const out = document.createElement("pre")
    out.id = "bench-result"
    out.textContent = `fetches=${window.__bbBenchFetches ?? 0} elapsed_s=60 runs=${shown.runs.length}`
    document.body.appendChild(out)
  }, 60_500)
}
