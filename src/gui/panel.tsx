import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  type Accessor,
} from "solid-js"
import type { InspectChild, InspectResult, InspectRun } from "../rpc"
import { formatAge, formatAverage, formatBytes, formatBytesParts, formatClock, formatCost, formatMs, formatPercent, formatTokensParts, compactCount } from "./format"
import { CheckIcon, ChevronIcon, CopyIcon, PauseIcon, PlayIcon, RefreshIcon } from "./icons"
import { latestAverage } from "./metrics-model"
import { MetricsPanel, type MetricId, type MetricsSection } from "./metrics"
import type { ChatMessage, ChatResult } from "../triage"
import { Tape } from "./tape"
import { runPhase } from "./phase"

export type Filter = "all" | "single" | "errors"

interface BlackboxProps {
  sessionID: () => string
  load?: (input: { sessionID: string; limit?: number }) => Promise<InspectResult>
  initial?: InspectResult
  initialExpanded?: string
  initialFilter?: Filter
  initialChildrenOpen?: boolean
  onRenderTime?: (ms: number) => void
  chat?: (input: { sessionID: string; runID: string; history: ChatMessage[]; summary?: string }) => Promise<ChatResult>
  openExternal?: (url: string) => void
}

const LIMIT = 120
const WIDE_MIN = 1100
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "tudo" },
  { id: "single", label: "1 chamada" },
  { id: "errors", label: "erros" },
]

function isSingle(run: InspectRun): boolean {
  return run.calls <= 1 && run.loops === 0
}

function errorText(value: unknown): string {
  if (!value || typeof value !== "object") return "rpc indisponível"
  const record = value as Record<string, unknown>
  const data = record.data && typeof record.data === "object" ? (record.data as Record<string, unknown>) : undefined
  const type = record.type ?? data?.type
  if (type === "db_missing") return "sem acesso ao banco"
  if (type === "session_not_found") return "sessão não encontrada"
  if (typeof record.message === "string" && record.message.trim()) return record.message
  return "rpc indisponível"
}

function createTweened(source: Accessor<number>): Accessor<number> {
  const [value, setValue] = createSignal(source())
  let current = source()
  let frame = 0
  let first = true

  createEffect(() => {
    const target = source()
    if (first || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      first = false
      cancelAnimationFrame(frame)
      current = target
      setValue(target)
      return
    }
    if (target === current) return
    const from = current
    const started = performance.now()
    cancelAnimationFrame(frame)
    const step = (time: number) => {
      const progress = Math.min(1, (time - started) / 320)
      const eased = 1 - Math.pow(1 - progress, 3)
      current = from + (target - from) * eased
      setValue(current)
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  })

  onCleanup(() => cancelAnimationFrame(frame))
  return value
}

function railColor(run: InspectRun): string {
  return `var(--bb-ph-${runPhase(run)})`
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // cai para o caminho antigo
  }
  try {
    const node = document.createElement("textarea")
    node.value = text
    node.setAttribute("readonly", "")
    node.style.position = "fixed"
    node.style.opacity = "0"
    document.body.appendChild(node)
    node.select()
    const ok = document.execCommand("copy")
    node.remove()
    return ok
  } catch {
    return false
  }
}

function sameRun(a: InspectRun, b: InspectRun): boolean {
  return (
    a.id === b.id &&
    a.created === b.created &&
    a.completed === b.completed &&
    a.ms === b.ms &&
    a.calls === b.calls &&
    a.loops === b.loops &&
    a.parallel === b.parallel &&
    a.gate === b.gate &&
    a.status === b.status &&
    a.bytesOut === b.bytesOut &&
    a.warn === b.warn &&
    a.trunc === b.trunc &&
    a.kind === b.kind &&
    a.label === b.label &&
    a.script === b.script &&
    a.output === b.output &&
    a.error === b.error
  )
}

function reconcileRuns(previous: readonly InspectRun[], next: readonly InspectRun[]): InspectRun[] {
  const byID = new Map(previous.map((run) => [run.id, run]))
  return next.map((run) => {
    const old = byID.get(run.id)
    return old && sameRun(old, run) ? old : run
  })
}

function Badges(props: { run: InspectRun }) {
  return (
    <span class="bb-badges">
      <Show when={props.run.parallel}>
        <span class="bb-badge bb-badge--amber">paralelo</span>
      </Show>
      <Show when={props.run.loops > 0}>
        <span class="bb-badge">loop</span>
      </Show>
      <Show when={props.run.gate}>
        <span class="bb-badge">gate</span>
      </Show>
      <Show when={props.run.trunc}>
        <span class="bb-badge">trunc</span>
      </Show>
      <Show when={props.run.calls > 1}>
        <span class="bb-badge bb-badge--calls" data-phase={runPhase(props.run)}>
          {props.run.calls} chamadas
        </span>
      </Show>
    </span>
  )
}

function actionLabel(label: string): string {
  return label.replace(/\s*·\s*\d+\s+chamadas?$/u, "").trim()
}

function DetailPanes(props: {
  run: InspectRun
  copied: string | null
  onCopy: (key: string, text: string) => void
}) {
  return (
    <div class="bb-detail">
      <section class="bb-pane">
        <header class="bb-pane-head">
          <span class="bb-pane-title">
            <span class="bb-pane-label">prévia do script</span>
            <span class="bb-pane-hint">truncado</span>
          </span>
          <button
            type="button"
            class="bb-copy"
            classList={{ "bb-copy--done": props.copied === `${props.run.id}:script` }}
            aria-label="copiar prévia do script"
            title="copiar prévia"
            onClick={() => props.onCopy(`${props.run.id}:script`, props.run.script)}
          >
            <Show when={props.copied === `${props.run.id}:script`} fallback={<CopyIcon />}>
              <CheckIcon />
            </Show>
          </button>
        </header>
        <pre class="bb-pre">{props.run.script || "sem script"}</pre>
      </section>
      <span class="bb-divider" aria-hidden="true" />
      <section class="bb-pane">
        <header class="bb-pane-head">
          <span class="bb-pane-title">
            <span class="bb-pane-label">prévia da saída</span>
            <span class="bb-pane-hint">truncada</span>
          </span>
          <button
            type="button"
            class="bb-copy"
            classList={{ "bb-copy--done": props.copied === `${props.run.id}:output` }}
            aria-label="copiar prévia da saída"
            title="copiar prévia"
            onClick={() => props.onCopy(`${props.run.id}:output`, props.run.output)}
          >
            <Show when={props.copied === `${props.run.id}:output`} fallback={<CopyIcon />}>
              <CheckIcon />
            </Show>
          </button>
        </header>
        <pre class="bb-pre">{props.run.output || "sem saída"}</pre>
        <Show when={props.run.error}>
          <p class="bb-error-line">{props.run.error}</p>
        </Show>
      </section>
    </div>
  )
}

interface RunRowProps {
  run: InspectRun
  wide: boolean
  expanded: boolean
  selected: boolean
  fresh: boolean
  copied: string | null
  onCopy: (key: string, text: string) => void
  onActivate: () => void
  registerRow: (element: HTMLButtonElement) => void
}

function RunRow(props: RunRowProps) {
  const detailID = () => `bb-detail-${props.run.id}`
  const label = () => actionLabel(props.run.label)
  const labelParts = () => {
    const value = label()
    const index = value.indexOf(" · ")
    if (index < 0) return { tool: "", rest: value }
    return { tool: value.slice(0, index), rest: value.slice(index) }
  }
  const phase = () => runPhase(props.run)
  const bytes = () => formatBytesParts(props.run.bytesOut)
  let inner: HTMLDivElement | undefined

  createEffect(() => {
    if (inner) inner.inert = !props.expanded
  })

  return (
    <div
      class="bb-run"
      role="listitem"
      classList={{
        "bb-run--selected": props.selected,
        "bb-run--fresh": props.fresh,
        "bb-run--error": props.run.status === "error",
      }}
      style={`--bb-rail:${railColor(props.run)};--bb-phase:${railColor(props.run)}`}
      data-phase={phase()}
    >
      <button
        type="button"
        class="bb-row"
        ref={props.registerRow}
        title={label()}
        aria-expanded={props.wide ? undefined : props.expanded}
        aria-pressed={props.wide ? props.selected : undefined}
        aria-controls={props.wide ? undefined : detailID()}
        onClick={props.onActivate}
      >
        <span class="bb-time">{formatClock(props.run.created)}</span>
        <span class="bb-line1">
          <span class="bb-label">
            <Show when={labelParts().tool}>
              <span class="bb-tool-chip" data-phase={phase()}>
                {labelParts().tool}
              </span>
            </Show>
            {labelParts().rest}
          </span>
          <span class="bb-bytes bb-bytes--narrow">{formatBytes(props.run.bytesOut)}</span>
        </span>
        <span class="bb-line2">
          <Badges run={props.run} />
          <Show when={props.run.calls > 1}>
            <span class="bb-meta-sep" aria-hidden="true">·</span>
          </Show>
          <span class="bb-bytes bb-bytes--wide">
            {bytes().number}
            <span class="bb-unit">{bytes().unit}</span>
          </span>
          <span class="bb-meta-sep" aria-hidden="true">·</span>
          <span class="bb-duration">{formatMs(props.run.ms)}</span>
        </span>
        <span class="bb-chevron" classList={{ "bb-chevron--open": props.expanded }}>
          <ChevronIcon />
        </span>
      </button>

      <Show when={!props.wide}>
        <div class="bb-expand" data-open={props.expanded ? "true" : "false"}>
          <div class="bb-expand-inner" id={detailID()} ref={inner}>
            <DetailPanes run={props.run} copied={props.copied} onCopy={props.onCopy} />
          </div>
        </div>
      </Show>
    </div>
  )
}

function MetricButton(props: {
  id: MetricId
  label: string
  value: string
  sub?: string
  unit?: string
  aria: string
  disabled: boolean
  onClick: (event: MouseEvent & { currentTarget: HTMLButtonElement }) => void
}) {
  return (
    <button
      type="button"
      class="bb-metric"
      data-metric={props.id}
      aria-haspopup="dialog"
      aria-label={props.aria}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      <span class="bb-metric-label">{props.label}</span>
      <span class="bb-metric-line">
        <span class="bb-metric-value" classList={{ "bb-metric-value--text": props.id === "output" }}>
          {props.value}
        </span>
        <Show when={props.unit}>
          <span class="bb-metric-unit">{props.unit}</span>
        </Show>
        <Show when={props.sub}>
          <span class="bb-metric-sub">{props.sub}</span>
        </Show>
      </span>
    </button>
  )
}

export function Blackbox(props: BlackboxProps) {
  const [data, setData] = createSignal<InspectResult | undefined>(props.initial)
  const [phase, setPhase] = createSignal<"loading" | "ready" | "error">(props.initial ? "ready" : "loading")
  const [stale, setStale] = createSignal(false)
  const [failure, setFailure] = createSignal("")
  const [paused, setPaused] = createSignal(false)
  const [filter, setFilter] = createSignal<Filter>(props.initialFilter ?? "all")
  const [expanded, setExpanded] = createSignal<ReadonlySet<string>>(
    new Set(props.initialExpanded ? [props.initialExpanded] : []),
  )
  const [selected, setSelected] = createSignal<string | null>(props.initialExpanded ?? null)
  const [fresh, setFresh] = createSignal<ReadonlySet<string>>(new Set())
  const [copied, setCopied] = createSignal<string | null>(null)
  const [childrenOpen, setChildrenOpen] = createSignal(Boolean(props.initialChildrenOpen))
  const [lastUpdated, setLastUpdated] = createSignal(Date.now())
  const [now, setNow] = createSignal(Date.now())
  const [fetching, setFetching] = createSignal(false)
  const [visible, setVisible] = createSignal(true)
  const [wide, setWide] = createSignal(false)
  const [lastChange, setLastChange] = createSignal(Date.now())
  const [metricsSection, setMetricsSection] = createSignal<MetricsSection | null>(null)

  let metricsTrigger: HTMLButtonElement | undefined
  let rootRef: HTMLDivElement | undefined
  let pollTimer: number | undefined
  let clock: number | undefined
  let freshTimer: number | undefined
  let copyTimer: number | undefined
  let intersection: IntersectionObserver | undefined
  let resize: ResizeObserver | undefined
  let request = 0
  let inFlight = false
  let pending = false
  let disposed = false
  let lastSignature = ""
  const rowRefs = new Map<string, HTMLButtonElement>()

  const runs = () => data()?.runs ?? []
  const totals = () => data()?.totals
  const filtered = createMemo(() => {
    const list = runs()
    if (filter() === "single") return list.filter(isSingle)
    if (filter() === "errors") return list.filter((run) => run.status === "error")
    return list
  })
  const selectedRun = createMemo(() => {
    const id = selected()
    return id ? runs().find((run) => run.id === id) : undefined
  })

  const execs = createTweened(() => data()?.totals.execs ?? 0)
  const oneCount = createTweened(() => data()?.totals.buckets.one ?? 0)
  const oneRate = createTweened(() => {
    const value = data()?.totals
    return value && value.execs > 0 ? (value.buckets.one / value.execs) * 100 : 0
  })
  const avg20 = createMemo(() => latestAverage(runs().map((run) => run.calls), 20))
  const avgWindow = createMemo(() => Math.min(20, runs().length))
  const bytes = createTweened(() => data()?.totals.bytesOut ?? 0)
  const output = createMemo(() => formatBytesParts(bytes()))
  const tokenParts = createMemo(() =>
    formatTokensParts((data()?.session.tokensInput ?? 0) + (data()?.session.tokensOutput ?? 0)),
  )
  const errors = createTweened(() => data()?.totals.errors ?? 0)

  const stateLabel = () => {
    if (phase() === "error" && !data()) return "SEM SINAL"
    if (stale()) return "SEM SINAL"
    if (paused()) return "PAUSADO"
    return "GRAVANDO"
  }
  const stateTone = () => {
    if (phase() === "error" || stale()) return "error"
    if (paused()) return "muted"
    return "live"
  }
  const breathing = () => stateTone() === "live" && Boolean(data()?.session.busy)

  const apply = (next: InspectResult) => {
    const current = data()
    const signature = [
      next.session.updated,
      next.totals.execs,
      next.totals.calls,
      next.totals.single,
      next.totals.buckets.one,
      next.totals.buckets.twoThree,
      next.totals.buckets.fourTen,
      next.totals.buckets.elevenPlus,
      next.totals.bytesOut,
      next.totals.errors,
      next.session.busy,
    ].join("|")
    if (signature !== lastSignature) {
      lastSignature = signature
      setLastChange(Date.now())
    }

    if (current) {
      const previous = new Set(current.runs.map((run) => run.id))
      const added = next.runs.filter((run) => !previous.has(run.id)).map((run) => run.id)
      if (added.length > 0) {
        setFresh(new Set(added))
        if (freshTimer !== undefined) window.clearTimeout(freshTimer)
        freshTimer = window.setTimeout(() => setFresh(new Set<string>()), 900)
      }
    }

    const reconciled = reconcileRuns(current?.runs ?? [], next.runs)
    const started = performance.now()
    setData({ ...next, runs: reconciled })
    props.onRenderTime?.(performance.now() - started)
    setPhase("ready")
    setStale(false)
    setFailure("")
    setLastUpdated(Date.now())
  }

  const refresh = async (): Promise<void> => {
    const load = props.load
    if (disposed || !load) return
    const id = props.sessionID()
    if (!id) return
    if (inFlight) {
      pending = true
      return
    }

    inFlight = true
    const sequence = ++request
    setFetching(true)
    try {
      const next = await load({ sessionID: id, limit: LIMIT })
      if (sequence !== request) return
      apply(next)
    } catch (error) {
      if (sequence !== request) return
      setFailure(errorText(error))
      setStale(true)
      if (!data()) setPhase("error")
    } finally {
      if (sequence === request) setFetching(false)
      inFlight = false
      if (pending && !disposed) {
        pending = false
        void refresh()
      }
    }
  }

  const pollDelay = () => {
    if (data()?.session.busy) return 1500
    if (Date.now() - lastChange() >= 60_000) return 15_000
    return 6000
  }

  const clearPoll = () => {
    if (pollTimer !== undefined) window.clearTimeout(pollTimer)
    pollTimer = undefined
  }

  const schedule = () => {
    clearPoll()
    if (disposed || !props.load || paused() || !visible() || document.hidden) return
    pollTimer = window.setTimeout(() => {
      pollTimer = undefined
      void refresh().finally(() => schedule())
    }, pollDelay())
  }

  createEffect(() => {
    schedule()
  })

  onMount(() => {
    clock = window.setInterval(() => setNow(Date.now()), 5000)

    if (rootRef) {
      resize = new ResizeObserver((entries) => {
        const entry = entries[0]
        if (entry) setWide(entry.contentRect.width >= WIDE_MIN)
      })
      resize.observe(rootRef)
      setWide(rootRef.clientWidth >= WIDE_MIN)

      intersection = new IntersectionObserver(
        (entries) => {
          const entry = entries[0]
          if (!entry) return
          const wasVisible = visible()
          setVisible(entry.isIntersecting)
          if (entry.isIntersecting && !wasVisible && !paused()) void refresh()
        },
        { threshold: 0 },
      )
      intersection.observe(rootRef)
    }

    const onFocus = () => {
      if (document.hidden || paused()) return
      setVisible(true)
      void refresh()
    }
    const onVisibility = () => {
      if (document.hidden) {
        schedule()
        return
      }
      setVisible(true)
      if (!paused()) void refresh()
    }
    window.addEventListener("focus", onFocus)
    document.addEventListener("visibilitychange", onVisibility)

    if (!props.initial) void refresh()

    onCleanup(() => {
      disposed = true
      request++
      clearPoll()
      if (clock !== undefined) window.clearInterval(clock)
      if (freshTimer !== undefined) window.clearTimeout(freshTimer)
      if (copyTimer !== undefined) window.clearTimeout(copyTimer)
      resize?.disconnect()
      intersection?.disconnect()
      window.removeEventListener("focus", onFocus)
      document.removeEventListener("visibilitychange", onVisibility)
    })
  })

  createEffect(
    on(
      () => props.sessionID(),
      (_id, previous) => {
        if (previous === undefined) return
        request++
        lastSignature = ""
        setData(undefined)
        setPhase("loading")
        setStale(false)
        setFailure("")
        setExpanded(new Set<string>())
        setSelected(null)
        setChildrenOpen(false)
        setLastChange(Date.now())
        void refresh()
      },
      { defer: true },
    ),
  )

  createEffect(() => {
    if (!wide()) return
    const list = filtered()
    if (list.length === 0) return
    if (!list.some((run) => run.id === selected())) setSelected(list[0].id)
  })

  const scrollTo = (id: string) => {
    requestAnimationFrame(() => {
      rowRefs.get(id)?.scrollIntoView({ block: "nearest", inline: "nearest" })
    })
  }

  const selectFromTape = (id: string) => {
    setFilter("all")
    setSelected(id)
    scrollTo(id)
  }

  const toggleExpand = (id: string) => {
    setSelected(id)
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const activateRun = (id: string) => {
    if (wide()) {
      setSelected(id)
      return
    }
    toggleExpand(id)
  }

  const openMetrics = (section: MetricsSection, trigger?: HTMLButtonElement) => {
    metricsTrigger = trigger ?? (document.activeElement instanceof HTMLButtonElement ? document.activeElement : undefined)
    setMetricsSection(section)
  }

  const closeMetrics = () => {
    setMetricsSection(null)
    requestAnimationFrame(() => metricsTrigger?.focus({ preventScroll: true }))
  }

  const selectStep = (delta: number) => {
    const list = filtered()
    if (list.length === 0) return
    const index = list.findIndex((run) => run.id === selected())
    const nextIndex = index < 0 ? 0 : Math.max(0, Math.min(list.length - 1, index + delta))
    const id = list[nextIndex].id
    setSelected(id)
    scrollTo(id)
    requestAnimationFrame(() => rowRefs.get(id)?.focus({ preventScroll: true }))
  }

  const cycleFilter = () => {
    const index = FILTERS.findIndex((item) => item.id === filter())
    const next = FILTERS[(index + 1) % FILTERS.length]
    setFilter(next.id)
    setSelected(null)
  }

  const copy = async (key: string, text: string) => {
    const ok = await writeClipboard(text)
    if (!ok) return
    setCopied(key)
    if (copyTimer !== undefined) window.clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => setCopied(null), 900)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const target = event.target as HTMLElement | null
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return

    if (event.key === "j" || event.key === "k") {
      event.preventDefault()
      selectStep(event.key === "j" ? 1 : -1)
      return
    }
    if (event.key === "f") {
      event.preventDefault()
      cycleFilter()
      return
    }
    if (event.key === "r") {
      event.preventDefault()
      void refresh()
      return
    }
    if (event.key === "Escape") {
      setChildrenOpen(false)
      return
    }
    if (event.key === " " && target === rootRef) {
      event.preventDefault()
      setPaused((value) => !value)
      return
    }
    if (event.key === "Enter" && !(target instanceof HTMLButtonElement)) {
      const id = selected()
      if (!id) return
      event.preventDefault()
      activateRun(id)
    }
  }

  const filterIndex = () => FILTERS.findIndex((item) => item.id === filter())
  const children = (): readonly InspectChild[] => data()?.children ?? []

  return (
    <div class="bb-root" ref={rootRef} tabIndex={0} onKeyDown={onKeyDown}>
      <span class="bb-sr" role="status" aria-live="polite">
        {copied() ? "prévia copiada" : ""}
      </span>
      <header class="bb-head">
        <div class="bb-head-top">
          <span class="bb-wordmark">BLACKBOX</span>
          <Show
            when={stateTone() === "error"}
            fallback={
              <span class="bb-state" data-tone={stateTone()} aria-live="polite">
                <span class="bb-live" classList={{ "bb-live--breath": breathing() }} />
                {stateLabel()}
              </span>
            }
          >
            <button
              type="button"
              class="bb-state bb-state--button"
              data-tone="error"
              onClick={() => void refresh()}
              aria-label="sem sinal, tentar de novo"
            >
              <span class="bb-live" />
              SEM SINAL
              <span class="bb-retry">tentar</span>
            </button>
          </Show>
        </div>

        <div class="bb-title-row">
          <span class="bb-title">
            {data()?.session.title ?? (phase() === "error" ? "sem leitura" : "carregando sessão")}
          </span>
          <Show when={data()?.session.agent}>
            <span class="bb-agent">agente {data()?.session.agent}</span>
          </Show>
          <Show when={data()}>
            <button
              type="button"
              class="bb-metrics-hint"
              aria-label="abrir o resumo das métricas"
              onClick={(event) => openMetrics("summary", event.currentTarget)}
            >
              clique para detalhar
            </button>
          </Show>
        </div>

        <div class="bb-head-split">
          <div class="bb-head-master">
            <div class="bb-metrics">
          <MetricButton
            id="exec"
            label="EXEC"
            value={compactCount(Math.round(execs()))}
            aria={`Abrir métricas de execuções. Total ${compactCount(Math.round(execs()))}.`}
            disabled={!data()}
            onClick={(event) => openMetrics("summary", event.currentTarget)}
          />
          <MetricButton
            id="one"
            label="1 CHAMADA"
            value={compactCount(Math.round(oneCount()))}
            sub={formatPercent(oneRate())}
            aria={`Abrir métricas de 1 chamada. ${compactCount(Math.round(oneCount()))} execuções com até 1 chamada, ${formatPercent(
              oneRate(),
            )}.`}
            disabled={!data()}
            onClick={(event) => openMetrics("calls", event.currentTarget)}
          />
          <MetricButton
            id="average"
            label="MÉDIA"
            value={formatAverage(avg20())}
            sub={avgWindow() > 0 ? `${avgWindow()} exec` : "sem exec"}
            aria={`Abrir métricas de média móvel. ${formatAverage(avg20())} chamadas nas últimas ${avgWindow()} execuções.`}
            disabled={!data()}
            onClick={(event) => openMetrics("average", event.currentTarget)}
          />
          <MetricButton
            id="output"
            label="SAÍDA"
            value={output().number}
            unit={output().unit}
            aria={`Abrir métricas de saída. Total ${formatBytes(bytes())}.`}
            disabled={!data()}
            onClick={(event) => openMetrics("output", event.currentTarget)}
          />
          <MetricButton
            id="errors"
            label="ERROS"
            value={compactCount(Math.round(errors()))}
            aria={`Abrir métricas de erros. ${compactCount(Math.round(errors()))} erros.`}
            disabled={!data()}
            onClick={(event) => openMetrics("rhythm", event.currentTarget)}
          />
        </div>

          </div>
          <div class="bb-head-detail">
            <Show when={selectedRun()}>
              {(run) => (
                <div class="bb-head-summary">
                  <span
                    class="bb-head-summary-label"
                    classList={{ "bb-head-summary-label--error": run().status === "error" }}
                  >
                    {run().label}
                  </span>
                  <div class="bb-head-summary-meta">
                    <span>{formatClock(run().created)}</span>
                    <span>{formatBytes(run().bytesOut)}</span>
                    <span>{formatMs(run().ms)}</span>
                  </div>
                </div>
              )}
            </Show>
          </div>
        </div>
      </header>

      <Tape runs={runs()} selected={selected()} onSelect={selectFromTape} />

      <div class="bb-toolbar">
        <div class="bb-filters" style={`--bb-filter-index:${filterIndex()}`}>
          <span class="bb-filter-indicator" aria-hidden="true" />
          <For each={FILTERS}>
            {(item) => (
              <button
                type="button"
                class="bb-filter"
                aria-pressed={filter() === item.id}
                onClick={() => {
                  setFilter(item.id)
                  setSelected(null)
                }}
              >
                {item.label}
              </button>
            )}
          </For>
        </div>
        <div class="bb-toolbar-right">
          <span class="bb-count" title="execuções no filtro">
            {compactCount(filtered().length)}
          </span>
          <button
            type="button"
            class="bb-icon-button"
            aria-pressed={paused()}
            aria-label={paused() ? "retomar atualização" : "pausar atualização"}
            title={paused() ? "retomar" : "pausar"}
            onClick={() => setPaused((value) => !value)}
          >
            <Show when={paused()} fallback={<PauseIcon />}>
              <PlayIcon />
            </Show>
          </button>
          <button
            type="button"
            class="bb-icon-button"
            classList={{ "bb-icon-button--fetching": fetching() }}
            aria-label="atualizar agora"
            title="atualizar"
            onClick={() => void refresh()}
          >
            <RefreshIcon />
          </button>
        </div>
      </div>

      <div class="bb-body">
        <Show when={!data() && phase() === "loading"}>
          <div class="bb-loading" aria-label="carregando">
            <span class="bb-skeleton" />
            <span class="bb-skeleton" />
            <span class="bb-skeleton" />
          </div>
        </Show>

        <Show when={!data() && phase() === "error"}>
          <div class="bb-center">
            <span class="bb-cross" aria-hidden="true" />
            <p class="bb-empty-title">sem sinal</p>
            <p class="bb-empty-sub">{failure() || "rpc indisponível"}</p>
            <button type="button" class="bb-link-button" onClick={() => void refresh()}>
              tentar de novo
            </button>
          </div>
        </Show>

        <Show when={data()}>
          <Show when={runs().length === 0}>
            <div class="bb-center">
              <span class="bb-cross" aria-hidden="true" />
              <p class="bb-empty-title">nada gravado ainda</p>
              <p class="bb-empty-sub">esta sessão não usou o code mode</p>
            </div>
          </Show>

          <Show when={runs().length > 0}>
            <div class="bb-workspace">
              <div class="bb-list" role="list">
                <Show
                  when={filtered().length > 0}
                  fallback={<div class="bb-filter-empty">nenhum execute com esse filtro</div>}
                >
                  <For each={filtered()}>
                    {(run) => (
                      <RunRow
                        run={run}
                        wide={wide()}
                        expanded={expanded().has(run.id)}
                        selected={selected() === run.id}
                        fresh={fresh().has(run.id)}
                        copied={copied()}
                        onCopy={(key, text) => void copy(key, text)}
                        onActivate={() => activateRun(run.id)}
                        registerRow={(element) => rowRefs.set(run.id, element)}
                      />
                    )}
                  </For>
                </Show>
              </div>

              <aside class="bb-detail-pane">
                <Show
                  when={selectedRun()}
                  fallback={<div class="bb-detail-empty">selecione uma execução</div>}
                >
                  {(run) => (
                    <div class="bb-detail-wide">
                      <header class="bb-detail-head">
                        <div class="bb-detail-action">
                          <span
                            class="bb-detail-label"
                            classList={{ "bb-detail-label--error": run().status === "error" }}
                          >
                            {run().label}
                          </span>
                          <Badges run={run()} />
                        </div>
                        <div class="bb-detail-meta">
                          <span>{formatClock(run().created)}</span>
                          <span>{formatBytes(run().bytesOut)}</span>
                          <span>{formatMs(run().ms)}</span>
                        </div>
                      </header>
                      <DetailPanes run={run()} copied={copied()} onCopy={(key, text) => void copy(key, text)} />
                    </div>
                  )}
                </Show>
              </aside>
            </div>
          </Show>
        </Show>
      </div>

      <footer class="bb-foot">
        <div class="bb-foot-main">
          <span class="bb-foot-item bb-foot-item--cost">
            <span class="bb-foot-key">custo</span>
            {formatCost(data()?.session.cost ?? 0)}
          </span>
          <span class="bb-foot-sep" aria-hidden="true">
            ·
          </span>
          <span class="bb-foot-item bb-foot-item--tokens">
            <span class="bb-foot-key">tokens</span>
            {tokenParts().number}
            <span class="bb-unit bb-unit--foot">{tokenParts().unit}</span>
          </span>
          <span class="bb-foot-sep" aria-hidden="true">
            ·
          </span>
          <span class="bb-foot-item bb-foot-item--age">atualizado há {formatAge(lastUpdated(), now())}</span>
        </div>
        <button
          type="button"
          class="bb-sub-chip"
          aria-expanded={childrenOpen()}
          aria-controls="bb-children"
          onClick={() => setChildrenOpen((value) => !value)}
        >
          subagentes {compactCount(children().length)}
        </button>
      </footer>

      <Show when={childrenOpen()}>
        <div class="bb-children" id="bb-children">
          <div class="bb-children-head">
            <span>subagentes diretos</span>
            <button
              type="button"
              class="bb-children-close"
              aria-label="fechar lista de subagentes"
              onClick={() => setChildrenOpen(false)}
            >
              fechar
            </button>
          </div>
          <Show
            when={children().length > 0}
            fallback={<p class="bb-children-empty">nenhum subagente nesta sessão</p>}
          >
            <For each={children()}>
              {(child) => (
                <div class="bb-child">
                  <span class="bb-child-title">{child.title}</span>
                  <span class="bb-child-meta">
                    {compactCount(child.execs)} execuções · {compactCount(child.single)} com 1 chamada ·{" "}
                    {compactCount(child.errors)} erros
                  </span>
                </div>
              )}
            </For>
          </Show>
        </div>
      </Show>

      <Show when={metricsSection()}>
        {(section) => (
          <MetricsPanel
            section={section()}
            data={data}
            onRefresh={refresh}
            fetching={fetching}
            onClose={closeMetrics}
            chat={props.chat}
            openExternal={props.openExternal}
          />
        )}
      </Show>
    </div>
  )
}
