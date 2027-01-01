import { errorText, rpcPayload, summaryFor, type ChatMessage, type ChatResult, type Filter, type InspectResult } from "./lib/model"
import { chronological } from "./lib/metrics-model"
import type { AnalysisFilter, AnalysisMetric, AnalysisScope, StatusChip } from "./lib/analysis"

export type MetricsSection = "summary" | "analysis" | "runs"
export type Pane = "script" | "output"
export type ChartMetric = AnalysisMetric

export interface TriageState {
  runId: string | null
  history: ChatMessage[]
  sending: boolean
  result: ChatResult | null
  error: string | null
}

export type MetricFilter = AnalysisFilter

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
  metricScope: AnalysisScope
  metricFocus: string | null
  runsFilter: StatusChip["id"]
  listSelected: string | null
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
  panelOpen: boolean
  subscriptions: { Disconnect(): void }[]
  lastSignature: string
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

interface StoredTriage {
  history: ChatMessage[]
  result: ChatResult | null
}

const TRIAGE_STORE = "triage-history"
const TRIAGE_MAX_RUNS = 30
const TRIAGE_MAX_MESSAGES = 60

function triageStore(ctx: WindowContext): StoreValue<Record<string, StoredTriage>> {
  return ctx.GetService("Store").Value<Record<string, StoredTriage>>(TRIAGE_STORE, {})
}

function triageKey(sessionId: string, runId: string): string {
  return `${sessionId}:${runId}`
}

function loadTriageHistory(ctx: WindowContext, sessionId: string, runId: string): StoredTriage | null {
  const all = triageStore(ctx).Get() ?? {}
  return all[triageKey(sessionId, runId)] ?? null
}

function saveTriageHistory(ctx: WindowContext, sessionId: string, runId: string, history: ChatMessage[], result: ChatResult | null): void {
  const store = triageStore(ctx)
  const all = { ...(store.Get() ?? {}) }
  all[triageKey(sessionId, runId)] = { history: history.slice(-TRIAGE_MAX_MESSAGES), result }
  const keys = Object.keys(all)
  if (keys.length > TRIAGE_MAX_RUNS) {
    for (const key of keys.slice(0, keys.length - TRIAGE_MAX_RUNS)) delete all[key]
  }
  store.Set(all)
}

function eventSessionId(event: unknown): string | null {
  const data = (event as { data?: Record<string, unknown> })?.data ?? (event as Record<string, unknown> | undefined)
  if (!data) return null
  const candidates = [
    data.sessionID,
    data.sessionId,
    (data.info as Record<string, unknown> | undefined)?.sessionID,
    (data.info as Record<string, unknown> | undefined)?.sessionId,
    (data.part as Record<string, unknown> | undefined)?.sessionID,
    (data.properties as Record<string, unknown> | undefined)?.sessionID,
    (data.properties as Record<string, unknown> | undefined)?.sessionId,
  ]
  for (const value of candidates) if (typeof value === "string" && value) return value
  return null
}

function schedule(ctx: WindowContext, st: PanelState): void {
  if (st.paused) return
  st.pending?.cancel()
  st.pending = task.delay(0.3, () => {
    st.pending = null
    if (!ctx.GetService("Dialog").AnyOpen()) load(ctx, st)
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
    metricScope: "all",
    metricFocus: null,
    runsFilter: "all",
    listSelected: null,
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
    panelOpen: false,
    subscriptions: [],
    lastSignature: "",
  }
  states.set(sessionId, st)
  return st
}

function connectEvents(ctx: WindowContext, st: PanelState): void {
  if (st.subscriptions.length > 0) return
  const Server = ctx.GetService("Server")
  const watch = (prefix: string) =>
    Server.OnEvent(prefix).Connect((event: unknown) => {
      const sessionID = eventSessionId(event)
      if (sessionID && sessionID !== st.sessionId) return
      schedule(ctx, st)
    })
  st.subscriptions.push(watch("session.updated"), watch("message.updated"), watch("session.idle"), watch("session.status"))
}

function payloadSignature(payload: InspectResult): string {
  const first = payload.runs?.[0]
  return [
    payload.runs?.length ?? 0,
    first?.id ?? "-",
    first?.completed ?? "-",
    first?.status ?? "-",
    first?.calls ?? "-",
    first?.loops ?? "-",
    first?.bytesOut ?? "-",
    payload.session?.updated ?? "-",
    payload.session?.busy ? 1 : 0,
    payload.totals?.execs ?? "-",
    payload.totals?.calls ?? "-",
    payload.totals?.errors ?? "-",
    payload.totals?.loops ?? "-",
  ].join(":")
}

export function resumeAfterDialog(ctx: WindowContext): void {
  task.delay(1, () => {
    releaseIdleStates(ctx)
    if (ctx.GetService("Dialog").AnyOpen()) return
    for (const st of states.values()) {
      if (st.panelOpen && !st.paused) load(ctx, st)
    }
  })
}

export function releaseIdleStates(ctx: WindowContext): void {
  if (ctx.GetService("Dialog").AnyOpen()) return
  for (const [id, st] of [...states.entries()]) {
    if (st.panelOpen) continue
    stopPolling(st)
    for (const connection of st.subscriptions) connection.Disconnect()
    st.subscriptions = []
    st.data = null
    st.triage = { runId: null, history: [], sending: false, result: null, error: null }
    states.delete(id)
  }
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
    const payload = rpcPayload<InspectResult>(res.json)
    if (res.ok && payload) {
      const signature = payloadSignature(payload)
      st.data = payload
      st.error = null
      st.updated = Date.now()
      if (st.selected && !payload.runs?.some((run) => run.id === st.selected)) st.selected = null
      if (st.expanded && !payload.runs?.some((run) => run.id === st.expanded)) st.expanded = null
      if (st.metricRun && !payload.runs?.some((run) => run.id === st.metricRun)) st.metricRun = null
      if (signature === st.lastSignature) return
      st.lastSignature = signature
      st.rev += 1
    } else {
      st.error = res.error ?? errorText(payload ?? res.json)
      st.rev += 1
    }
    st.changed.Fire()
  })
}

export function startPolling(ctx: WindowContext, st: PanelState): void {
  connectEvents(ctx, st)
  st.poll?.cancel()
  st.poll = null
  load(ctx, st)
}

export function stopPolling(st: PanelState): void {
  st.poll?.cancel()
  st.poll = null
  st.pending?.cancel()
  st.pending = null
  for (const connection of st.subscriptions) connection.Disconnect()
  st.subscriptions = []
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
  if (!st.paused) load(ctx, st)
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
  if (st.triage.runId !== runId) {
    const saved = loadTriageHistory(ctx, st.sessionId, runId)
    st.triage = saved
      ? { runId, history: saved.history, sending: false, result: saved.result, error: null }
      : { runId, history: [], sending: false, result: null, error: null }
  }
  st.editor?.SetText("")
  ctx.GetService("Dialog").Open("triage", { sessionId: st.sessionId })
  st.changed.Fire()
}

export function sendChat(ctx: WindowContext, st: PanelState): void {
  const text = st.editor?.Text().trim() ?? ""
  const runId = st.triage.runId
  if (!text || st.triage.sending || !runId) return
  const previous = st.triage.history[st.triage.history.length - 1]
  const retry = previous && previous.role === "user" && previous.content === text && Boolean(st.triage.error)
  const history: ChatMessage[] = retry ? [...st.triage.history] : [...st.triage.history, { role: "user", content: text }]
  st.triage.history = history
  st.triage.result = null
  st.triage.error = null
  st.triage.sending = true
  st.editor?.SetText("")
  st.changed.Fire()
  task.spawn(async () => {
    const res = await ctx.GetService("Server").RpcAsync<ChatResult>("codemode-panel", "chat", {
      sessionID: st.sessionId,
      runID: runId,
      history,
      summary: summaryFor(st.data),
    })
    st.triage.sending = false
    const payload = rpcPayload<ChatResult>(res.json)
    if (res.ok && payload) {
      st.triage.result = payload
      if (payload.error) st.triage.error = payload.error
    } else {
      st.triage.error = res.error ?? errorText(payload ?? res.json)
    }
    const reply = st.triage.result?.reply
    const nextHistory = reply ? [...st.triage.history, { role: "assistant" as const, content: reply }] : st.triage.history
    st.triage.history = nextHistory
    saveTriageHistory(ctx, st.sessionId, runId, nextHistory, st.triage.result)
    st.changed.Fire()
  })
}

export function openMetrics(ctx: WindowContext, st: PanelState, section: MetricsSection = "summary"): void {
  st.metrics = section
  st.metricRun = null
  st.metricOrigin = null
  st.metricOrder = []
  st.metricFilter = null
  st.metricScope = "all"
  st.metricFocus = null
  st.listSelected = null
  st.hoverPoint = null
  ctx.GetService("Dialog").Open("metrics", { sessionId: st.sessionId })
  st.changed.Fire()
}

function analysisIndex(st: PanelState, runId: string | null): number | null {
  if (!runId) return null
  const ordered = chronological(st.data?.runs ?? [], 200)
  const index = ordered.findIndex((run) => run.id === runId)
  return index >= 0 ? index : null
}

export function showAnalysis(
  st: PanelState,
  opts: {
    metric?: ChartMetric
    filter?: MetricFilter | null
    scope?: AnalysisScope
    focusId?: string
    listSelected?: string | null
  } = {},
): void {
  st.metrics = "analysis"
  if (opts.metric) st.chartMetric = opts.metric
  st.metricFilter = opts.filter ?? null
  st.metricScope = opts.filter ? (opts.scope ?? "filter") : "all"
  st.metricFocus = opts.focusId ?? null
  st.listSelected = opts.listSelected ?? null
  st.metricRun = null
  st.metricOrigin = null
  st.metricOrder = []
  st.hoverPoint = opts.focusId ? analysisIndex(st, opts.focusId) : null
  st.changed.Fire()
}

export function openAnalysis(
  ctx: WindowContext,
  st: PanelState,
  opts: {
    metric?: ChartMetric
    filter?: MetricFilter | null
    scope?: AnalysisScope
    focusId?: string
    listSelected?: string | null
  } = {},
): void {
  showAnalysis(st, opts)
  ctx.GetService("Dialog").Open("metrics", { sessionId: st.sessionId })
}

export function openRunList(ctx: WindowContext, st: PanelState, runId: string): void {
  st.metrics = "runs"
  st.metricRun = null
  st.metricOrigin = null
  st.metricOrder = []
  st.runsFilter = "all"
  st.listSelected = runId
  ctx.GetService("Dialog").Open("metrics", { sessionId: st.sessionId })
  st.changed.Fire()
}

export function setRunsFilter(st: PanelState, filter: StatusChip["id"]): void {
  st.runsFilter = filter
  st.listSelected = null
  st.changed.Fire()
}

export function setListSelected(st: PanelState, id: string | null): void {
  st.listSelected = id
  st.changed.Fire()
}

export function setChartMetric(st: PanelState, metric: ChartMetric): void {
  st.chartMetric = metric
  st.metricFocus = null
  st.hoverPoint = null
  st.changed.Fire()
}

export function setMetricScope(st: PanelState, scope: AnalysisScope): void {
  st.metricScope = scope
  st.hoverPoint = null
  st.changed.Fire()
}

export function clearMetricFilter(st: PanelState): void {
  st.metricFilter = null
  st.metricScope = "all"
  st.metricFocus = null
  st.hoverPoint = null
  st.changed.Fire()
}

export function toggleBucketFilter(st: PanelState, kind: "calls" | "output", id: string): void {
  const same = st.metricFilter && st.metricFilter.kind === kind && st.metricFilter.id === id
  showAnalysis(st, same ? {} : { filter: { kind, id }, scope: "filter" })
}

export function setMetricsSection(st: PanelState, section: MetricsSection): void {
  st.metrics = section
  st.metricRun = null
  st.metricFocus = null
  st.hoverPoint = null
  if (section !== "analysis") {
    st.metricFilter = null
    st.metricScope = "all"
  }
  st.changed.Fire()
}

export function openMetricRun(st: PanelState, runId: string, origin: NonNullable<PanelState["metricOrigin"]>, order: string[]): void {
  st.metricRun = runId
  st.metricOrigin = origin
  st.metricOrder = order
  st.metricFocus = null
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
  if (index === -1) return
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
  const filter = st.metricFilter ? st.metricFilter.kind + ":" + st.metricFilter.id : "-"
  return [
    st.changed.Version(),
    st.rev,
    view.dark ? 1 : 0,
    st.metrics ?? "-",
    st.chartMetric,
    st.metricScope,
    st.metricRun ?? "-",
    st.metricOrigin ?? "-",
    st.metricFocus ?? "-",
    st.runsFilter,
    st.listSelected ?? "-",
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
