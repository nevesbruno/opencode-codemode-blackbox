import { errorText, rpcPayload, summaryFor, type ChatMessage, type ChatResult, type Filter, type InspectResult } from "./lib/model"

export type MetricsSection = "summary" | "chart" | "distribution" | "runs"
export type Pane = "script" | "output"
export type ChartMetric = "calls" | "ms" | "bytesOut"

export interface TriageState {
  runId: string | null
  history: ChatMessage[]
  sending: boolean
  result: ChatResult | null
  error: string | null
}

export interface MetricFilter {
  kind: "calls" | "output" | "rhythm"
  id: string
}

export interface PanelState {
  sessionId: string
  data: InspectResult | null
  error: string | null
  loading: boolean
  paused: boolean
  filter: Filter
  selected: string | null
  expanded: string | null
  pane: Pane
  metrics: MetricsSection | null
  chartMetric: ChartMetric
  metricRun: string | null
  metricOrigin: "chart" | "bucket" | "rhythm" | "list" | null
  metricOrder: string[]
  metricFilter: MetricFilter | null
  hoverPoint: number | null
  childrenOpen: boolean
  scrollToId: string | null
  triage: TriageState
  updated: number
  rev: number
  copied: string | null
  changed: ScriptSignal
  started: boolean
  poll: TaskHandle | null
  pending: TaskHandle | null
  editor: Editor | null
}

interface Prefs {
  filter: Filter
  paused: boolean
}

const states = new Map<string, PanelState>()
let sharedEditor: Editor | null = null

export function setTriageEditor(editor: Editor): void {
  sharedEditor = editor
}

function prefs(ctx: WindowContext): StoreValue<Prefs> {
  return ctx.GetService("Store").Value<Prefs>("panel-ui", { filter: "all", paused: false })
}

function schedule(ctx: WindowContext, st: PanelState): void {
  if (st.paused) return
  st.pending?.cancel()
  st.pending = task.delay(1, () => {
    st.pending = null
    load(ctx, st)
  })
}

export function stateFor(ctx: WindowContext, sessionId: string): PanelState {
  const existing = states.get(sessionId)
  if (existing) return existing
  const saved = prefs(ctx).Get()
  const st: PanelState = {
    sessionId,
    data: null,
    error: null,
    loading: false,
    paused: Boolean(saved.paused),
    filter: saved.filter ?? "all",
    selected: null,
    expanded: null,
    pane: "output",
    metrics: null,
    chartMetric: "calls",
    metricRun: null,
    metricOrigin: null,
    metricOrder: [],
    metricFilter: null,
    hoverPoint: null,
    childrenOpen: false,
    scrollToId: null,
    triage: { runId: null, history: [], sending: false, result: null, error: null },
    updated: 0,
    rev: 0,
    copied: null,
    changed: ctx.CreateSignal(),
    started: false,
    poll: null,
    pending: null,
    editor: sharedEditor,
  }
  states.set(sessionId, st)
  const Server = ctx.GetService("Server")
  Server.OnEvent("session.updated").Connect(() => schedule(ctx, st))
  Server.OnEvent("message.updated").Connect(() => schedule(ctx, st))
  return st
}

export function load(ctx: WindowContext, st: PanelState): void {
  if (st.loading) return
  st.loading = true
  task.spawn(async () => {
    const res = await ctx.GetService("Server").RpcAsync<InspectResult>("codemode-panel", "inspect", {
      sessionID: st.sessionId,
      limit: 200,
    })
    st.loading = false
    st.rev += 1
    const payload = rpcPayload<InspectResult>(res.json)
    if (res.ok && payload) {
      st.data = payload
      st.error = null
      st.updated = Date.now()
      if (st.selected && !payload.runs?.some((run) => run.id === st.selected)) st.selected = null
      if (st.expanded && !payload.runs?.some((run) => run.id === st.expanded)) st.expanded = null
      if (st.metricRun && !payload.runs?.some((run) => run.id === st.metricRun)) st.metricRun = null
    } else {
      st.error = res.error ?? errorText(payload ?? res.json)
    }
    st.changed.Fire()
  })
}

export function startPolling(ctx: WindowContext, st: PanelState): void {
  st.poll?.cancel()
  const tick = () => {
    st.poll = task.delay(2, () => {
      if (!st.paused) load(ctx, st)
      tick()
    })
  }
  tick()
}

export function stopPolling(st: PanelState): void {
  st.poll?.cancel()
  st.poll = null
  st.pending?.cancel()
  st.pending = null
}

export function persist(ctx: WindowContext, st: PanelState): void {
  prefs(ctx).Set({ filter: st.filter, paused: st.paused })
}

export function refresh(ctx: WindowContext, st: PanelState): void {
  load(ctx, st)
}

export function togglePause(ctx: WindowContext, st: PanelState): void {
  st.paused = !st.paused
  persist(ctx, st)
  st.changed.Fire()
}

export function setFilter(ctx: WindowContext, st: PanelState, filter: Filter): void {
  st.scrollToId = null
  st.filter = filter
  persist(ctx, st)
  st.changed.Fire()
}

export function selectRun(_ctx: WindowContext, st: PanelState, id: string, wide: boolean): void {
  st.scrollToId = null
  if (wide) {
    st.selected = st.selected === id ? null : id
  } else {
    st.expanded = st.expanded === id ? null : id
  }
  st.pane = "output"
  st.changed.Fire()
}

export function focusRun(st: PanelState, id: string, wide: boolean): void {
  if (wide) st.selected = id
  else st.expanded = id
  if (st.filter !== "all") {
    const run = st.data?.runs.find((item) => item.id === id)
    const hidden = run && (st.filter === "single" ? run.calls !== 1 : st.filter === "errors" ? run.status !== "error" : false)
    if (hidden || !run) st.filter = "all"
  }
  st.scrollToId = id
  st.pane = "output"
  st.changed.Fire()
}

export function clearSelection(st: PanelState, wide: boolean): void {
  if (wide) st.selected = null
  else st.expanded = null
  st.scrollToId = null
  st.changed.Fire()
}

export function setPane(st: PanelState, pane: Pane): void {
  st.pane = pane
  st.changed.Fire()
}

export function toggleChildren(st: PanelState): void {
  st.childrenOpen = !st.childrenOpen
  st.changed.Fire()
}

export function copy(ctx: WindowContext, st: PanelState, key: string, text: string): void {
  ctx.GetService("System").CopyText(text)
  st.copied = key
  st.changed.Fire()
}

export function openTriage(ctx: WindowContext, st: PanelState, runId: string): void {
  if (st.triage.runId !== runId) st.triage = { runId, history: [], sending: false, result: null, error: null }
  st.editor?.SetText("")
  ctx.GetService("Dialog").Open("triage", { sessionId: st.sessionId })
  st.changed.Fire()
}

export function sendChat(ctx: WindowContext, st: PanelState): void {
  const text = st.editor?.Text().trim() ?? ""
  if (!text || st.triage.sending || !st.triage.runId) return
  const history: ChatMessage[] = [...st.triage.history, { role: "user", content: text }]
  st.triage.history = history
  st.triage.result = null
  st.triage.error = null
  st.triage.sending = true
  st.editor?.SetText("")
  st.changed.Fire()
  task.spawn(async () => {
    const res = await ctx.GetService("Server").RpcAsync<ChatResult>("codemode-panel", "chat", {
      sessionID: st.sessionId,
      runID: st.triage.runId,
      history,
      summary: summaryFor(st.data),
    })
    st.triage.sending = false
    const payload = rpcPayload<ChatResult>(res.json)
    if (res.ok && payload) {
      st.triage.result = payload
      if (payload.reply) st.triage.history = [...st.triage.history, { role: "assistant", content: payload.reply }]
      if (payload.error) st.triage.error = payload.error
    } else {
      st.triage.error = res.error ?? errorText(payload ?? res.json)
    }
    st.changed.Fire()
  })
}

export function openMetrics(ctx: WindowContext, st: PanelState, section: MetricsSection = "summary"): void {
  st.metrics = section
  st.metricRun = null
  st.metricOrigin = null
  st.metricOrder = []
  st.metricFilter = null
  st.hoverPoint = null
  ctx.GetService("Dialog").Open("metrics", { sessionId: st.sessionId })
  st.changed.Fire()
}

export function setChartMetric(st: PanelState, metric: ChartMetric): void {
  st.chartMetric = metric
  st.changed.Fire()
}

export function setMetricsSection(st: PanelState, section: MetricsSection): void {
  st.metrics = section
  st.metricFilter = null
  st.changed.Fire()
}

export function openMetricRun(st: PanelState, runId: string, origin: NonNullable<PanelState["metricOrigin"]>, order: string[]): void {
  st.metricRun = runId
  st.metricOrigin = origin
  st.metricOrder = order
  st.changed.Fire()
}

export function closeMetricRun(st: PanelState): void {
  st.metricRun = null
  st.metricOrigin = null
  st.changed.Fire()
}

export function stepMetricRun(st: PanelState, delta: number): void {
  if (!st.metricRun || st.metricOrder.length === 0) return
  const index = st.metricOrder.indexOf(st.metricRun)
  const next = st.metricOrder[(index + delta + st.metricOrder.length) % st.metricOrder.length]
  if (next) st.metricRun = next
  st.changed.Fire()
}

export function setMetricFilter(st: PanelState, filter: MetricFilter | null): void {
  st.metricFilter = filter
  st.changed.Fire()
}

export function setHoverPoint(st: PanelState, index: number | null): void {
  if (st.hoverPoint === index) return
  st.hoverPoint = index
  st.changed.Fire()
}

export function stateVersion(view: View, st: PanelState, extra: (string | number | null | undefined)[] = []): string {
  const filter = st.metricFilter ? st.metricFilter.kind + st.metricFilter.id : "-"
  return [
    st.changed.Version(),
    st.rev,
    view.dark ? 1 : 0,
    st.metrics ?? "-",
    st.chartMetric,
    st.metricRun ?? "-",
    st.metricOrigin ?? "-",
    filter,
    st.hoverPoint ?? "-",
    st.triage.runId ?? "-",
    st.triage.history.length,
    st.triage.sending ? 1 : 0,
    st.pane,
    st.expanded ?? "-",
    st.selected ?? "-",
    st.childrenOpen ? 1 : 0,
    st.copied ?? "-",
    ...extra,
  ].join(":")
}
