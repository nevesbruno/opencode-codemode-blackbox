import { For, Show, createEffect, createMemo, createSignal, onCleanup, onMount, type Accessor } from "solid-js"
import type { InspectResult, InspectRun } from "../rpc"
import { formatAverage, formatBytes, formatClock, formatHourMinute, formatMs, formatPercent, compactCount } from "./format"
import { ChevronIcon, CloseIcon, ExpertIcon } from "./icons"
import { buildIssueUrl, suggestionsForRun, type ChatIssue, type ChatKind, type ChatMessage, type ChatResult } from "../triage"
import { renderMarkdown } from "./markdown"
import { toolPhase } from "./phase"
import {
  average,
  callBuckets,
  chronological,
  latestAverage,
  movingAverageSeries,
  outputBuckets,
  rhythmBlocks,
  type MetricsBuckets,
  type MetricsTotals,
  type OutputBucket,
  type RhythmKind,
} from "./metrics-model"

export type MetricsSection = "summary" | "calls" | "average" | "rhythm" | "output" | "subagents"
export type MetricId = "exec" | "one" | "average" | "output" | "errors"

export const METRIC_SECTION: Record<MetricId, MetricsSection> = {
  exec: "summary",
  one: "calls",
  average: "average",
  output: "output",
  errors: "rhythm",
}

interface MetricsPanelProps {
  data: Accessor<InspectResult | undefined>
  section: MetricsSection
  onClose: () => void
  onRefresh?: () => Promise<void> | void
  fetching?: Accessor<boolean>
  onRenderTime?: (ms: number) => void
  chat?: (input: { sessionID: string; runID: string; history: ChatMessage[]; summary?: string }) => Promise<ChatResult>
  openExternal?: (url: string) => void
}

type ListOrigin =
  | { kind: "chart" }
  | { kind: "bucket"; id: keyof MetricsBuckets }
  | { kind: "output"; id: OutputBucket["id"] }
  | { kind: "block"; index: number }

type MetricsView =
  | { kind: "main" }
  | { kind: "list"; origin: ListOrigin }
  | { kind: "detail"; origin: ListOrigin; id: string }

const SECTIONS: { id: MetricsSection; label: string; index: string }[] = [
  { id: "summary", label: "resumo", index: "00" },
  { id: "calls", label: "chamadas", index: "01" },
  { id: "average", label: "média", index: "02" },
  { id: "rhythm", label: "ritmo", index: "03" },
  { id: "output", label: "saída", index: "04" },
  { id: "subagents", label: "subagentes", index: "05" },
]

const EMPTY_TOTALS: MetricsTotals = {
  execs: 0,
  calls: 0,
  single: 0,
  buckets: { one: 0, twoThree: 0, fourTen: 0, elevenPlus: 0 },
  parallel: 0,
  warns: 0,
  truncs: 0,
  errors: 0,
  bytesOut: 0,
}

const CHART = {
  width: 720,
  height: 220,
  left: 36,
  right: 14,
  top: 18,
  bottom: 30,
}

const sectionID = (section: MetricsSection) => `bb-sec-${section}`

const RHYTHM_LABEL: Record<RhythmKind, string> = {
  error: "erro",
  parallel: "paralelo",
  single: "única",
  multi: "múltiplas",
}

const CALL_BUCKET_LABEL: Record<keyof MetricsBuckets, string> = {
  one: "1 chamada",
  twoThree: "2 a 3 chamadas",
  fourTen: "4 a 10 chamadas",
  elevenPlus: "11+ chamadas",
}

const OUTPUT_BUCKET_LABEL: Record<OutputBucket["id"], string> = {
  underOne: "menos de 1 KB",
  oneToFour: "1 a 4 KB",
  fourToEight: "4 a 8 KB",
  eightPlus: "8 KB ou mais",
}

function inCallBucket(calls: number, id: keyof MetricsBuckets): boolean {
  if (id === "one") return calls <= 1
  if (id === "twoThree") return calls >= 2 && calls <= 3
  if (id === "fourTen") return calls >= 4 && calls <= 10
  return calls >= 11
}

function inOutputBucket(bytes: number, id: OutputBucket["id"]): boolean {
  if (id === "underOne") return bytes < 1024
  if (id === "oneToFour") return bytes >= 1024 && bytes < 4096
  if (id === "fourToEight") return bytes >= 4096 && bytes < 8192
  return bytes >= 8192
}

export function MetricsPanel(props: MetricsPanelProps) {
  const started = performance.now()
  const [active, setActive] = createSignal<MetricsSection>(props.section)
  const [hover, setHover] = createSignal<number | null>(null)
  const [view, setView] = createSignal<MetricsView>({ kind: "main" })
  const [triageOpen, setTriageOpen] = createSignal(false)
  const [copied, setCopied] = createSignal<string | null>(null)
  const [detailMs, setDetailMs] = createSignal(0)
  const [overlayMs, setOverlayMs] = createSignal(0)
  const [chartScale, setChartScale] = createSignal(1)
  let overlayRef: HTMLDivElement | undefined
  let bodyRef: HTMLDivElement | undefined
  let closeRef: HTMLButtonElement | undefined
  let svgRef: SVGSVGElement | undefined
  let copyTimer: number | undefined

  const totals = (): MetricsTotals => props.data()?.totals ?? EMPTY_TOTALS
  const runs = () => props.data()?.runs ?? []
  const children = () => props.data()?.children ?? []

  const callCounts = createMemo(() => {
    const buckets = { one: 0, twoThree: 0, fourTen: 0, elevenPlus: 0 }
    for (const run of runs()) {
      if (run.calls <= 1) buckets.one += 1
      else if (run.calls <= 3) buckets.twoThree += 1
      else if (run.calls <= 10) buckets.fourTen += 1
      else buckets.elevenPlus += 1
    }
    return buckets
  })
  const callRows = createMemo(() => callBuckets({ execs: runs().length, buckets: callCounts() }))
  const chartRuns = createMemo(() => chronological(runs(), 100))
  const chartValues = createMemo(() => chartRuns().map((run) => run.calls))
  const ma10 = createMemo(() => movingAverageSeries(chartValues(), 10))
  const windowAverage = createMemo(() => average(chartValues()))
  const maxCalls = createMemo(() => Math.max(1, ...chartValues(), ...ma10()))
  const maxScale = createMemo(() => Math.max(1, Math.ceil(maxCalls())))
  const avg20 = createMemo(() => latestAverage(runs().map((run) => run.calls), 20))
  const avgWindow = createMemo(() => Math.min(20, runs().length))
  const oneCount = createMemo(() => totals().buckets.one)
  const oneRate = createMemo(() => (totals().execs > 0 ? (oneCount() / totals().execs) * 100 : 0))
  const outputRows = createMemo(() => outputBuckets(chartRuns()))
  const blocks = createMemo(() => rhythmBlocks(chartRuns(), 10))
  const originRuns = createMemo(() => {
    const current = view()
    if (current.kind === "main") return []
    const origin = current.origin
    if (origin.kind === "chart") return chartRuns()
    if (origin.kind === "bucket") return runs().filter((run) => inCallBucket(run.calls, origin.id))
    if (origin.kind === "output") return chartRuns().filter((run) => inOutputBucket(run.bytesOut, origin.id))
    const block = blocks()[origin.index]
    return block ? chartRuns().slice(block.from - 1, block.to) : []
  })
  const detailIndex = createMemo(() => {
    const current = view()
    if (current.kind !== "detail") return -1
    return originRuns().findIndex((run) => run.id === current.id)
  })
  const detailRun = createMemo(() => {
    const index = detailIndex()
    return index >= 0 ? originRuns()[index] : undefined
  })
  let lastTriageRun = ""
  createEffect(() => {
    const id = detailRun()?.id ?? ""
    if (id !== lastTriageRun) {
      lastTriageRun = id
      setTriageOpen(false)
    }
  })
  const listOrigin = createMemo(() => {
    const current = view()
    return current.kind === "list" ? current.origin : null
  })
  const listTitle = createMemo(() => {
    const origin = listOrigin()
    if (!origin) return ""
    if (origin.kind === "bucket") return `chamadas · ${CALL_BUCKET_LABEL[origin.id]}`
    if (origin.kind === "output") return `saída · ${OUTPUT_BUCKET_LABEL[origin.id]}`
    if (origin.kind === "block") {
      const block = blocks()[origin.index]
      return `ritmo · bloco ${String((block?.index ?? origin.index) + 1).padStart(2, "0")}`
    }
    return "média móvel · execuções"
  })

  const plotWidth = CHART.width - CHART.left - CHART.right
  const plotHeight = CHART.height - CHART.top - CHART.bottom
  const pointHitSize = () => 24 / Math.max(0.01, chartScale())

  const xFor = (index: number) => {
    const count = chartRuns().length
    if (count <= 1) return CHART.left + plotWidth / 2
    return CHART.left + (index / (count - 1)) * plotWidth
  }

  const yFor = (value: number) => CHART.top + (1 - value / maxScale()) * plotHeight

  const pointsFor = (values: readonly number[]) =>
    values.map((value, index) => `${xFor(index).toFixed(2)},${yFor(value).toFixed(2)}`).join(" ")

  const callPoints = createMemo(() => pointsFor(chartValues()))
  const maPoints = createMemo(() => pointsFor(ma10()))
  const averageY = createMemo(() => yFor(windowAverage()))
  const xTicks = createMemo(() => {
    const count = chartRuns().length
    if (count === 0) return []
    const candidates = [0, Math.floor((count - 1) / 3), Math.floor(((count - 1) * 2) / 3), count - 1]
    return [...new Set(candidates)].map((index): { x: number; label: string; align: "start" | "middle" | "end" } => ({
      x: xFor(index),
      label: formatHourMinute(chartRuns()[index]?.created ?? 0),
      align: index === 0 ? "start" : index === count - 1 ? "end" : "middle",
    }))
  })
  const yTicks = createMemo(() => {
    const max = maxScale()
    return [...new Set([0, Math.round(max / 2), max])]
  })

  const hovered = createMemo(() => {
    const index = hover()
    const run = index === null ? undefined : chartRuns()[index]
    if (!run || index === null) return null
    return {
      run,
      x: xFor(index),
      ma: ma10()[index] ?? 0,
    }
  })

  const tooltipLeft = createMemo(() => {
    const point = hovered()
    if (!point) return 50
    return Math.max(15, Math.min(85, (point.x / CHART.width) * 100))
  })

  const chartSummary = createMemo(() => {
    const list = chartRuns()
    if (list.length === 0) return "Sem execuções para o gráfico."
    const peak = list.reduce((best, run) => (run.calls > best.calls ? run : best), list[0])
    return `Gráfico de chamadas por execute nos últimos ${list.length} execuções. Média móvel de 10: ${formatAverage(
      ma10()[list.length - 1] ?? 0,
    )}. Média geral da janela: ${formatAverage(windowAverage())}. Pico de ${peak.calls} chamadas em ${formatClock(
      peak.created,
    )}.`
  })

  const callsSummary = createMemo(
    () =>
      `Chamadas por execute: ${callRows()
        .map((row) => `${row.label}: ${row.count}, ${formatPercent(row.share)}`)
        .join("; ")}. Soma ${compactCount(callRows().reduce((sum, row) => sum + row.count, 0))} de ${compactCount(
        totals().execs,
      )} executes.`,
  )

  const rhythmSummary = createMemo(() => {
    const counts = blocks().reduce(
      (sum, block) => ({
        error: sum.error + block.counts.error,
        parallel: sum.parallel + block.counts.parallel,
        single: sum.single + block.counts.single,
        multi: sum.multi + block.counts.multi,
      }),
      { error: 0, parallel: 0, single: 0, multi: 0 },
    )
    return `Ritmo em ${blocks().length} blocos de 10 execuções. ${counts.parallel} paralelos, ${counts.single} únicas, ${counts.multi} múltiplas, ${counts.error} erros.`
  })

  const outputSummary = createMemo(
    () =>
      `Saída em ${chartRuns().length} execuções: ${outputRows()
        .map((row) => `${row.label}: ${row.count}`)
        .join("; ")}. ${compactCount(totals().warns)} avisos e ${compactCount(totals().truncs)} truncamentos.`,
  )

  const summaryRows = () => {
    const value = totals()
    return [
      { label: "execuções", value: compactCount(value.execs) },
      { label: "chamadas", value: compactCount(value.calls) },
      { label: "1 chamada", value: compactCount(oneCount()), sub: formatPercent(oneRate()) },
      { label: "média 20", value: formatAverage(avg20()), sub: avgWindow() > 0 ? `${avgWindow()} exec` : "sem exec" },
      { label: "saída", value: formatBytes(value.bytesOut) },
      { label: "erros", value: compactCount(value.errors) },
      { label: "avisos", value: compactCount(value.warns) },
      { label: "truncamentos", value: compactCount(value.truncs) },
    ]
  }

  const scrollToSection = (section: MetricsSection) => {
    setActive(section)
    const target = document.getElementById(sectionID(section))
    if (!bodyRef || !target) return
    const nav = bodyRef.querySelector<HTMLElement>(".bb-adv-nav")
    bodyRef.scrollTo({
      top: Math.max(0, target.offsetTop - (nav?.offsetHeight ?? 0) - 8),
      behavior: "auto",
    })
  }

  const resetScroll = () => {
    if (bodyRef) bodyRef.scrollTop = 0
  }

  const sectionForOrigin = (origin: ListOrigin): MetricsSection => {
    if (origin.kind === "bucket") return "calls"
    if (origin.kind === "output") return "output"
    if (origin.kind === "block") return "rhythm"
    return "average"
  }

  const openList = (origin: ListOrigin) => {
    setCopied(null)
    setView({ kind: "list", origin })
    resetScroll()
  }

  const openDetail = (origin: ListOrigin, id: string) => {
    setCopied(null)
    setDetailMs(0)
    const startedDetail = performance.now()
    setView({ kind: "detail", origin, id })
    setDetailMs(performance.now() - startedDetail)
    resetScroll()
  }

  const backToMain = () => {
    const current = view()
    const section = current.kind === "main" ? active() : sectionForOrigin(current.origin)
    setView({ kind: "main" })
    requestAnimationFrame(() => scrollToSection(section))
  }

  const backFromDetail = () => {
    const current = view()
    if (current.kind !== "detail") return
    if (current.origin.kind === "chart") {
      setView({ kind: "main" })
      requestAnimationFrame(() => scrollToSection("average"))
      return
    }
    setView({ kind: "list", origin: current.origin })
    resetScroll()
  }

  const moveDetail = (delta: number) => {
    const current = view()
    if (current.kind !== "detail") return
    const list = originRuns()
    const index = list.findIndex((run) => run.id === current.id)
    const next = list[index + delta]
    if (next) openDetail(current.origin, next.id)
  }

  const copyRun = (key: string, text: string) => {
    const result = navigator.clipboard?.writeText(text)
    if (result) void result.catch(() => {})
    setCopied(key)
    if (copyTimer !== undefined) window.clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => setCopied(null), 1200)
  }

  const chartIndexAt = (clientX: number): number | null => {
    if (!svgRef || chartRuns().length === 0) return null
    const rect = svgRef.getBoundingClientRect()
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * CHART.width
    const index = Math.round(((x - CHART.left) / Math.max(1, plotWidth)) * (chartRuns().length - 1))
    return Math.max(0, Math.min(chartRuns().length - 1, index))
  }

  const onChartMove = (event: MouseEvent) => {
    setHover(chartIndexAt(event.clientX))
  }

  const onChartClick = (event: MouseEvent) => {
    const index = chartIndexAt(event.clientX)
    const run = index === null ? undefined : chartRuns()[index]
    if (run) openDetail({ kind: "chart" }, run.id)
  }

  const focusPoint = (index: number) => {
    const count = chartRuns().length
    if (count === 0) return
    const target = Math.max(0, Math.min(count - 1, index))
    const element = svgRef?.querySelector<SVGElement>(`.bb-adv-point[data-point-index="${target}"]`)
    element?.focus()
    setHover(target)
  }

  const onPointKey = (event: KeyboardEvent, index: number) => {
    if (event.key === "ArrowRight") {
      event.preventDefault()
      focusPoint(index + 1)
      return
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault()
      focusPoint(index - 1)
      return
    }
    if (event.key === "Home") {
      event.preventDefault()
      focusPoint(0)
      return
    }
    if (event.key === "End") {
      event.preventDefault()
      focusPoint(chartRuns().length - 1)
      return
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      const run = chartRuns()[index]
      if (run) openDetail({ kind: "chart" }, run.id)
    }
  }

  const focusables = () => {
    if (!overlayRef) return []
    return [...overlayRef.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )].filter((element) => element.getClientRects().length > 0)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Tab") {
      const list = focusables()
      if (list.length === 0) return
      const first = list[0]
      const last = list[list.length - 1]
      const active = document.activeElement
      if (!overlayRef?.contains(active)) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
        return
      }
      if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
      return
    }
    if (event.key !== "Escape") return
    if (triageOpen()) {
      event.preventDefault()
      setTriageOpen(false)
      return
    }
    const current = view()
    if (current.kind === "detail") {
      event.preventDefault()
      backFromDetail()
      return
    }
    event.preventDefault()
    props.onClose()
  }

  onMount(() => {
    window.addEventListener("keydown", onKeyDown)
    const elapsed = performance.now() - started
    setOverlayMs(elapsed)
    props.onRenderTime?.(elapsed)
    const chartResize = new ResizeObserver(() => {
      if (svgRef) setChartScale(svgRef.getBoundingClientRect().width / CHART.width || 1)
    })
    if (svgRef) {
      chartResize.observe(svgRef)
      setChartScale(svgRef.getBoundingClientRect().width / CHART.width || 1)
    }
    const frame = requestAnimationFrame(() => {
      closeRef?.focus()
      scrollToSection(props.section)
    })
    const focusTimer = window.setTimeout(() => closeRef?.focus(), 60)
    onCleanup(() => {
      cancelAnimationFrame(frame)
      window.clearTimeout(focusTimer)
      if (copyTimer !== undefined) window.clearTimeout(copyTimer)
      chartResize.disconnect()
      window.removeEventListener("keydown", onKeyDown)
    })
  })

  return (
    <div
      ref={overlayRef}
      class="bb-adv-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bb-adv-title"
      tabindex="-1"
      data-render-ms={overlayMs().toFixed(1)}
    >
      <div class="bb-adv-modal">
        <header class="bb-adv-head">
          <div class="bb-adv-heading">
            <h2 id="bb-adv-title" class="bb-adv-kicker">
              MÉTRICAS · CODE MODE
            </h2>
            <p class="bb-adv-session">{props.data()?.session.title ?? "sem leitura"}</p>
          </div>
          <div class="bb-adv-actions">
            <button
              type="button"
              class="bb-adv-button"
              aria-label="atualizar métricas"
              disabled={props.fetching?.() ?? false}
              onClick={() => void props.onRefresh?.()}
            >
              {props.fetching?.() ? "atualizando" : "atualizar"}
            </button>
            <button
              ref={closeRef}
              type="button"
              class="bb-adv-close"
              aria-label="fechar métricas"
              onClick={() => props.onClose()}
            >
              <CloseIcon />
              <span>fechar</span>
            </button>
          </div>
        </header>

        <div class="bb-adv-body" ref={bodyRef}>
          <Show
            when={view().kind === "main"}
            fallback={
              <Show
                when={view().kind === "list"}
                fallback={
                  <Show when={detailRun()}>
                    {(run) => (
                      <RunDetailView
                        run={run()}
                        index={detailIndex()}
                        total={originRuns().length}
                        renderMs={detailMs()}
                        copied={copied()}
                        onCopy={copyRun}
                        onBack={backFromDetail}
                        onPrev={() => moveDetail(-1)}
                        onNext={() => moveDetail(1)}
                      />
                    )}
                  </Show>
                }
              >
                <RunListView
                  title={listTitle()}
                  runs={originRuns()}
                  onBack={backToMain}
                  onOpen={(id) => {
                    const origin = listOrigin()
                    if (origin) openDetail(origin, id)
                  }}
                />
              </Show>
            }
          >
          <nav class="bb-adv-nav" aria-label="seções de métricas">
            <For each={SECTIONS}>
              {(section) => (
                <a
                  href={`#${sectionID(section.id)}`}
                  class="bb-adv-navlink"
                  data-nav-section={section.id}
                  aria-current={active() === section.id ? "location" : undefined}
                  onClick={(event) => {
                    event.preventDefault()
                    scrollToSection(section.id)
                  }}
                >
                  <span class="bb-adv-navindex">{section.index}</span>
                  {section.label}
                </a>
              )}
            </For>
          </nav>

          <section
            id={sectionID("summary")}
            class="bb-adv-sec"
            classList={{ "bb-adv-sec--focus": active() === "summary" }}
            data-focus={active() === "summary" ? "true" : undefined}
            tabindex="-1"
            aria-labelledby={`${sectionID("summary")}-title`}
          >
            <div class="bb-adv-sec-head">
              <h3 id={`${sectionID("summary")}-title`} class="bb-adv-sec-title">
                <span>00</span> Resumo da sessão
              </h3>
              <span class="bb-adv-sec-note">totais da sessão inteira</span>
            </div>
            <div class="bb-adv-summary">
              <For each={summaryRows()}>
                {(row) => (
                  <div class="bb-adv-stat">
                    <span class="bb-adv-stat-label">{row.label}</span>
                    <span class="bb-adv-stat-line">
                      <span class="bb-adv-stat-value">{row.value}</span>
                      <Show when={row.sub}>
                        <span class="bb-adv-stat-sub">{row.sub}</span>
                      </Show>
                    </span>
                  </div>
                )}
              </For>
            </div>
            <p class="bb-adv-scope">
              resumo da sessão inteira · média móvel e gráficos usam os últimos runs disponíveis
            </p>
          </section>

          <section
            id={sectionID("calls")}
            class="bb-adv-sec"
            classList={{ "bb-adv-sec--focus": active() === "calls" }}
            data-focus={active() === "calls" ? "true" : undefined}
            tabindex="-1"
            aria-labelledby={`${sectionID("calls")}-title`}
          >
            <p class="bb-sr">{callsSummary()}</p>
            <div class="bb-adv-sec-head">
              <h3 id={`${sectionID("calls")}-title`} class="bb-adv-sec-title">
                <span>01</span> Chamadas por execute
              </h3>
              <span class="bb-adv-sec-note">{runs().length} execuções</span>
            </div>
            <div class="bb-adv-bars">
              <For each={callRows()}>
                {(row) => (
                  <button
                    type="button"
                    class="bb-adv-bar-row"
                    data-bucket={row.id}
                    aria-label={`Abrir execuções com ${CALL_BUCKET_LABEL[row.id]}`}
                    onClick={() => openList({ kind: "bucket", id: row.id })}
                  >
                    <span class="bb-adv-bar-label">{row.label}</span>
                    <span class="bb-adv-bar-track">
                      <span class="bb-adv-bar-fill" style={{ width: `${row.share}%` }} />
                    </span>
                    <span class="bb-adv-bar-count">{compactCount(row.count)}</span>
                    <span class="bb-adv-bar-pct">{formatPercent(row.share)}</span>
                  </button>
                )}
              </For>
            </div>
            <p class="bb-adv-note">
              a faixa 1 inclui executes sem chamada para fechar a soma com {compactCount(runs().length)} execuções
            </p>
          </section>

          <section
            id={sectionID("average")}
            class="bb-adv-sec"
            classList={{ "bb-adv-sec--focus": active() === "average" }}
            data-focus={active() === "average" ? "true" : undefined}
            tabindex="-1"
            aria-labelledby={`${sectionID("average")}-title`}
          >
            <p class="bb-sr">{chartSummary()}</p>
            <div class="bb-adv-sec-head">
              <h3 id={`${sectionID("average")}-title`} class="bb-adv-sec-title">
                <span>02</span> Média móvel
              </h3>
              <span class="bb-adv-sec-note">
                {chartRuns().length > 0 ? `${chartRuns().length} execuções` : "sem execuções"}
              </span>
            </div>
            <Show
              when={chartRuns().length > 0}
              fallback={<div class="bb-adv-empty">sem execuções nesta janela</div>}
            >
              <div class="bb-adv-chart" onMouseLeave={() => setHover(null)}>
                <div class="bb-adv-legend">
                  <span class="bb-adv-legend-item">
                    <span class="bb-adv-swatch bb-adv-swatch--calls" />
                    chamadas
                  </span>
                  <span class="bb-adv-legend-item">
                    <span class="bb-adv-swatch bb-adv-swatch--ma" />
                    média móvel 10
                  </span>
                  <span class="bb-adv-legend-item">
                    <span class="bb-adv-swatch bb-adv-swatch--avg" />
                    média geral
                  </span>
                </div>
                <svg
                  ref={svgRef}
                  class="bb-adv-svg"
                  viewBox={`0 0 ${CHART.width} ${CHART.height}`}
                  role="img"
                  aria-label={chartSummary()}
                >
                  <For each={yTicks()}>
                    {(tick) => (
                      <g>
                        <line
                          x1={CHART.left}
                          x2={CHART.width - CHART.right}
                          y1={yFor(tick)}
                          y2={yFor(tick)}
                          class="bb-adv-grid"
                        />
                        <text
                          x={CHART.left - 8}
                          y={yFor(tick) + 3}
                          text-anchor="end"
                          class="bb-adv-axis"
                        >
                          {tick}
                        </text>
                      </g>
                    )}
                  </For>
                  <For each={xTicks()}>
                    {(tick) => (
                      <text
                        x={tick.x}
                        y={CHART.height - 8}
                        text-anchor={tick.align}
                        class="bb-adv-axis"
                      >
                        {tick.label}
                      </text>
                    )}
                  </For>
                  <rect
                    class="bb-adv-plot-hit"
                    x={CHART.left}
                    y={CHART.top}
                    width={plotWidth}
                    height={plotHeight}
                    fill="transparent"
                    onMouseMove={onChartMove}
                    onClick={onChartClick}
                  />
                  <Show when={hovered()}>
                    {(point) => {
                      const band = plotWidth / Math.max(1, chartRuns().length)
                      return (
                        <rect
                          class="bb-adv-point-surface"
                          x={point().x - band / 2}
                          y={CHART.top}
                          width={band}
                          height={plotHeight}
                        />
                      )
                    }}
                  </Show>
                  <line
                    x1={CHART.left}
                    x2={CHART.width - CHART.right}
                    y1={averageY()}
                    y2={averageY()}
                    class="bb-adv-line bb-adv-line--avg"
                  />
                  <polyline points={callPoints()} class="bb-adv-line bb-adv-line--calls" />
                  <polyline points={maPoints()} class="bb-adv-line bb-adv-line--ma" />
                  <Show when={hovered()}>
                    {(point) => (
                      <>
                        <line
                          x1={point().x}
                          x2={point().x}
                          y1={CHART.top}
                          y2={CHART.top + plotHeight}
                          class="bb-adv-hover"
                        />
                        <circle cx={point().x} cy={yFor(point().run.calls)} r="3" class="bb-adv-dot" />
                      </>
                    )}
                  </Show>
                  <For each={chartRuns()}>
                    {(run, index) => (
                      <rect
                        class="bb-adv-point"
                        classList={{ "bb-adv-point--active": hover() === index() }}
                        tabindex="0"
                        role="button"
                        x={xFor(index()) - pointHitSize() / 2}
                        y={yFor(run.calls) - pointHitSize() / 2}
                        width={pointHitSize()}
                        height={pointHitSize()}
                        fill="transparent"
                        data-point-index={index()}
                        data-run-id={run.id}
                        data-run-created={run.created}
                        data-run-calls={run.calls}
                        aria-label={`${formatClock(run.created)}, ${compactCount(run.calls)} chamadas`}
                        onFocus={() => setHover(index())}
                        onBlur={() => setHover(null)}
                        onKeyDown={(event) => onPointKey(event, index())}
                      />
                    )}
                  </For>
                </svg>
                <Show when={hovered()}>
                  {(point) => (
                    <div class="bb-adv-tooltip" style={{ left: `${tooltipLeft()}%` }}>
                      <span class="bb-adv-tooltip-time">{formatClock(point().run.created)}</span>
                      <strong>{compactCount(point().run.calls)} chamadas</strong>
                      <span>média 10: {formatAverage(point().ma)}</span>
                    </div>
                  )}
                </Show>
              </div>
              <p class="bb-adv-note">
                chamadas por execute · média móvel de 10 · média geral {formatAverage(windowAverage())} em{" "}
                {chartRuns().length} execuções
              </p>
            </Show>
          </section>

          <section
            id={sectionID("rhythm")}
            class="bb-adv-sec"
            classList={{ "bb-adv-sec--focus": active() === "rhythm" }}
            data-focus={active() === "rhythm" ? "true" : undefined}
            tabindex="-1"
            aria-labelledby={`${sectionID("rhythm")}-title`}
          >
            <p class="bb-sr">{rhythmSummary()}</p>
            <div class="bb-adv-sec-head">
              <h3 id={`${sectionID("rhythm")}-title`} class="bb-adv-sec-title">
                <span>03</span> Ritmo
              </h3>
              <span class="bb-adv-sec-note">{chartRuns().length} execuções em blocos de 10</span>
            </div>
            <div class="bb-adv-legend">
              <For each={(["parallel", "single", "multi", "error"] as RhythmKind[])}>
                {(kind) => (
                  <span class="bb-adv-legend-item">
                    <span class={`bb-adv-swatch bb-adv-swatch--${kind}`} />
                    {RHYTHM_LABEL[kind]}
                  </span>
                )}
              </For>
            </div>
            <Show
              when={blocks().length > 0}
              fallback={<div class="bb-adv-empty">sem execuções nesta janela</div>}
            >
              <div class="bb-adv-rhythm">
                <For each={blocks()}>
                  {(block) => (
                    <button
                      type="button"
                      class="bb-adv-block"
                      data-block-index={block.index}
                      title={`${block.from}-${block.to}: ${block.counts.parallel} paralelos, ${block.counts.single} únicas, ${block.counts.multi} múltiplas, ${block.counts.error} erros · ${formatHourMinute(block.start)} a ${formatHourMinute(block.end)}`}
                      aria-label={`Abrir as ${block.total} execuções do bloco ${String(block.index + 1).padStart(2, "0")}`}
                      onClick={() => openList({ kind: "block", index: block.index })}
                    >
                      <span class="bb-adv-block-plot">
                        <span class="bb-adv-block-bar" style={{ height: `${(block.total / 10) * 100}%` }}>
                          <For each={(["error", "parallel", "single", "multi"] as RhythmKind[])}>
                            {(kind) => (
                              <span
                                class={`bb-adv-seg bb-adv-seg--${kind}`}
                                style={{
                                  height: `${block.total > 0 ? (block.counts[kind] / block.total) * 100 : 0}%`,
                                }}
                              />
                            )}
                          </For>
                        </span>
                      </span>
                      <span class="bb-adv-block-label">{String(block.index + 1).padStart(2, "0")}</span>
                    </button>
                  )}
                </For>
              </div>
              <p class="bb-adv-note">blocos de 10 execuções · altura proporcional ao bloco</p>
            </Show>
          </section>

          <section
            id={sectionID("output")}
            class="bb-adv-sec"
            classList={{ "bb-adv-sec--focus": active() === "output" }}
            data-focus={active() === "output" ? "true" : undefined}
            tabindex="-1"
            aria-labelledby={`${sectionID("output")}-title`}
          >
            <p class="bb-sr">{outputSummary()}</p>
            <div class="bb-adv-sec-head">
              <h3 id={`${sectionID("output")}-title`} class="bb-adv-sec-title">
                <span>04</span> Saída
              </h3>
              <span class="bb-adv-sec-note">{chartRuns().length} execuções</span>
            </div>
            <Show
              when={chartRuns().length > 0}
              fallback={<div class="bb-adv-empty">sem execuções nesta janela</div>}
            >
              <div class="bb-adv-bars">
                <For each={outputRows()}>
                  {(row) => (
                    <button
                      type="button"
                      class="bb-adv-bar-row"
                      data-output={row.id}
                      aria-label={`Abrir execuções com saída ${OUTPUT_BUCKET_LABEL[row.id]}`}
                      onClick={() => openList({ kind: "output", id: row.id })}
                    >
                      <span class="bb-adv-bar-label">{row.label}</span>
                      <span class="bb-adv-bar-track">
                        <span class="bb-adv-bar-fill bb-adv-bar-fill--output" style={{ width: `${row.share}%` }} />
                      </span>
                      <span class="bb-adv-bar-count">{compactCount(row.count)}</span>
                      <span class="bb-adv-bar-pct">{formatPercent(row.share)}</span>
                    </button>
                  )}
                </For>
              </div>
              <p class="bb-adv-note">
                <span class="bb-adv-warn">{compactCount(totals().warns)} avisos</span>
                <span class="bb-adv-sep"> · </span>
                <span class="bb-adv-error-ink">{compactCount(totals().truncs)} truncamentos</span>
                <span class="bb-adv-sep"> · </span>
                saída total {formatBytes(totals().bytesOut)}
              </p>
            </Show>
          </section>

          <section
            id={sectionID("subagents")}
            class="bb-adv-sec"
            classList={{ "bb-adv-sec--focus": active() === "subagents" }}
            data-focus={active() === "subagents" ? "true" : undefined}
            tabindex="-1"
            aria-labelledby={`${sectionID("subagents")}-title`}
          >
            <div class="bb-adv-sec-head">
              <h3 id={`${sectionID("subagents")}-title`} class="bb-adv-sec-title">
                <span>05</span> Subagentes
              </h3>
              <span class="bb-adv-sec-note">{children().length} diretos</span>
            </div>
            <Show
              when={children().length > 0}
              fallback={<div class="bb-adv-empty">nenhum subagente nesta sessão</div>}
            >
              <div class="bb-adv-table-wrap">
                <table class="bb-adv-table">
                  <thead>
                    <tr>
                      <th>agente</th>
                      <th>execs</th>
                      <th>1 chamada</th>
                      <th>erros</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={children()}>
                      {(child) => (
                        <tr>
                          <td title={child.title}>
                            <span class="bb-adv-agent">{child.agent || "sem agente"}</span>
                          </td>
                          <td>{compactCount(child.execs)}</td>
                          <td>{compactCount(child.single)}</td>
                          <td classList={{ "bb-adv-error-ink": child.errors > 0 }}>{compactCount(child.errors)}</td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
            </Show>
          </section>
          </Show>
        </div>

        <Show when={detailRun()}>
          {(run) => (
            <TriageDock
              run={run()}
              sessionID={props.data()?.session.id ?? ""}
              open={triageOpen()}
              onOpenChange={setTriageOpen}
              chat={props.chat}
              openExternal={props.openExternal}
            />
          )}
        </Show>
      </div>
    </div>
  )
}

function RunListView(props: {
  title: string
  runs: readonly InspectRun[]
  onBack: () => void
  onOpen: (id: string) => void
}) {
  return (
    <div class="bb-adv-view">
      <div class="bb-adv-view-head">
        <button type="button" class="bb-adv-back" onClick={props.onBack}>
          ← métricas
        </button>
        <span class="bb-adv-view-title">{props.title}</span>
        <span class="bb-adv-view-count">{props.runs.length} execuções</span>
      </div>
      <Show
        when={props.runs.length > 0}
        fallback={<div class="bb-adv-empty">nenhuma execução nesta faixa</div>}
      >
        <div class="bb-adv-run-list">
          <For each={props.runs}>
            {(run) => (
              <button
                type="button"
                class="bb-adv-run"
                data-run-id={run.id}
                data-calls={run.calls}
                aria-label={`${formatClock(run.created)} ${run.label}, ${compactCount(run.calls)} chamadas, ${formatBytes(
                  run.bytesOut,
                )}, ${formatMs(run.ms)}`}
                onClick={() => props.onOpen(run.id)}
              >
                <span class="bb-adv-run-time">{formatClock(run.created)}</span>
                <span class="bb-adv-run-label">{run.label}</span>
                <span class="bb-adv-run-calls">{compactCount(run.calls)} chamadas</span>
                <span class="bb-adv-run-bytes">{formatBytes(run.bytesOut)}</span>
                <span class="bb-adv-run-ms">{formatMs(run.ms)}</span>
                <span class="bb-adv-chevron" aria-hidden="true">
                  <ChevronIcon />
                </span>
              </button>
            )}
          </For>
        </div>
      </Show>
      <p class="bb-adv-note">clique em uma linha para abrir o detalhe da execução</p>
    </div>
  )
}

type TriageEntry = {
  role: "user" | "assistant"
  content: string
  kind?: ChatKind
  issue?: ChatIssue | null
}

type SheetPoint = { x: number; y: number }
type SheetSize = { width: number; height: number }

function TriageDock(props: {
  run: InspectRun
  sessionID: string
  open: boolean
  onOpenChange: (open: boolean) => void
  chat?: (input: { sessionID: string; runID: string; history: ChatMessage[]; summary?: string }) => Promise<ChatResult>
  openExternal?: (url: string) => void
}) {
  const [messages, setMessages] = createSignal<TriageEntry[]>([])
  const [summary, setSummary] = createSignal("")
  const [input, setInput] = createSignal("")
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal("")
  const [lastText, setLastText] = createSignal("")
  const [position, setPosition] = createSignal<SheetPoint | null>(null)
  const [size, setSize] = createSignal<SheetSize>({ width: 440, height: 560 })
  const [expanded, setExpanded] = createSignal(false)
  let restorePosition: SheetPoint | null = null
  const suggestions = createMemo(() => suggestionsForRun(props.run))
  const tools = createMemo(() => {
    const names = new Set<string>()
    for (const match of props.run.script.matchAll(/tools\.([A-Za-z_][\w-]*)/g)) names.add(match[1])
    if (names.size === 0) {
      const first = props.run.label.split(" · ")[0]?.trim()
      if (first) names.add(first)
    }
    return [...names].slice(0, 4)
  })
  let dockRef: HTMLDivElement | undefined
  let sheetRef: HTMLElement | undefined
  let bubbleRef: HTMLButtonElement | undefined
  let inputRef: HTMLTextAreaElement | undefined
  let request = 0
  let lastRun = props.run.id
  let wasOpen = false
  let detachDrag: (() => void) | undefined

  const reset = () => {
    request += 1
    setMessages([])
    setSummary("")
    setInput("")
    setBusy(false)
    setError("")
    setLastText("")
  }

  createEffect(() => {
    const id = props.run.id
    if (lastRun && lastRun !== id) reset()
    lastRun = id
  })

  const headerBottom = (rect: DOMRect) => {
    const header = dockRef?.parentElement?.querySelector<HTMLElement>(".bb-adv-head")
    if (!header) return 0
    return Math.max(0, header.getBoundingClientRect().bottom - rect.top)
  }

  const layout = () => {
    const dock = dockRef
    if (!dock) return
    const rect = dock.getBoundingClientRect()
    const top = headerBottom(rect)
    const compact = rect.width <= 520
    const baseWidth = compact ? 348 : 440
    const baseHeight = compact ? 480 : 560
    const width = expanded()
      ? Math.max(240, Math.floor(rect.width * 0.92))
      : Math.min(baseWidth, Math.max(0, rect.width - 32))
    const height = expanded()
      ? Math.max(240, Math.floor((rect.height - top) * 0.92))
      : Math.min(baseHeight, Math.max(240, rect.height - top - 24))
    const minX = 8
    const minY = top + 8
    const maxX = Math.max(minX, rect.width - width - 8)
    const maxY = Math.max(minY, rect.height - height - 8)
    setSize({ width, height })
    if (expanded()) {
      setPosition({
        x: Math.max(minX, Math.floor((rect.width - width) / 2)),
        y: Math.max(minY, top + Math.floor((rect.height - top - height) / 2)),
      })
      return
    }
    const current = position()
    if (!current) {
      setPosition({
        x: Math.max(minX, Math.min(maxX, rect.width - width - 16)),
        y: Math.max(minY, Math.min(maxY, rect.height - height - 16)),
      })
      return
    }
    setPosition({
      x: Math.max(minX, Math.min(maxX, current.x)),
      y: Math.max(minY, Math.min(maxY, current.y)),
    })
  }

  const toggleExpanded = () => {
    if (!expanded()) {
      restorePosition = position()
      setExpanded(true)
      requestAnimationFrame(layout)
      return
    }
    const saved = restorePosition
    setExpanded(false)
    requestAnimationFrame(() => {
      if (saved) setPosition(saved)
      layout()
    })
  }

  const openSheet = () => {
    layout()
    props.onOpenChange(true)
  }

  createEffect(() => {
    const open = props.open
    if (open) {
      requestAnimationFrame(() => {
        layout()
        inputRef?.focus()
      })
    } else if (wasOpen) {
      requestAnimationFrame(() => bubbleRef?.focus())
    }
    wasOpen = open
  })

  onCleanup(() => detachDrag?.())

  const startDrag = (event: PointerEvent) => {
    const dock = dockRef
    const sheet = sheetRef
    if (!dock || !sheet) return
    event.preventDefault()
    detachDrag?.()
    const dockRect = dock.getBoundingClientRect()
    const sheetRect = sheet.getBoundingClientRect()
    const top = headerBottom(dockRect)
    const startX = event.clientX
    const startY = event.clientY
    const originX = sheetRect.left - dockRect.left
    const originY = sheetRect.top - dockRect.top
    const minX = 8
    const minY = top + 8
    const maxX = Math.max(minX, dockRect.width - size().width - 8)
    const maxY = Math.max(minY, dockRect.height - size().height - 8)
    const move = (moveEvent: PointerEvent) => {
      setPosition({
        x: Math.max(minX, Math.min(maxX, originX + moveEvent.clientX - startX)),
        y: Math.max(minY, Math.min(maxY, originY + moveEvent.clientY - startY)),
      })
    }
    const up = () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      detachDrag = undefined
    }
    detachDrag = up
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
  }

  const contextChip = () =>
    `execução + ${messages().length} ${messages().length === 1 ? "mensagem" : "mensagens"}`

  const send = async (text: string, appendUser = true) => {
    const clean = text.trim()
    if (!clean || busy()) return
    if (!props.chat) {
      setError("Especialista indisponível.")
      return
    }
    const next = appendUser ? [...messages(), { role: "user" as const, content: clean }] : messages()
    if (appendUser) setMessages(next)
    setInput("")
    setError("")
    setLastText(clean)
    setBusy(true)
    const ticket = ++request
    const history = (summary() ? next.slice(-8) : next).map((message) => ({
      role: message.role,
      content: message.content,
    }))
    try {
      const result = await props.chat({
        sessionID: props.sessionID,
        runID: props.run.id,
        history,
        summary: summary() || undefined,
      })
      if (ticket !== request) return
      if (result.error) {
        setError(result.error)
        setBusy(false)
        return
      }
      if (typeof result.reply !== "string" || !result.reply.trim()) {
        setError("O especialista não devolveu uma resposta.")
        setBusy(false)
        return
      }
      setMessages([
        ...next,
        {
          role: "assistant",
          content: result.reply,
          kind: result.kind === "pedido" ? "pedido" : "duvida",
          issue: result.issue ?? null,
        },
      ])
      if (result.summary) setSummary(result.summary)
      setBusy(false)
    } catch {
      if (ticket !== request) return
      setError("Falha ao falar com o especialista.")
      setBusy(false)
    }
  }

  const cancel = () => {
    request += 1
    setBusy(false)
  }

  return (
    <div class="bb-adv-dock" ref={dockRef}>
      <Show when={!props.open}>
        <button
          ref={bubbleRef}
          type="button"
          class="bb-adv-bubble"
          aria-label="abrir triagem da execução"
          aria-controls="bb-adv-sheet"
          onClick={openSheet}
        >
          <ExpertIcon />
          <Show when={messages().length > 0}>
            <span class="bb-adv-bubble-badge">{messages().length}</span>
          </Show>
        </button>
      </Show>

      <Show when={props.open}>
        <div class="bb-adv-veil" aria-hidden="true" />
        <section
          ref={sheetRef}
          id="bb-adv-sheet"
          class="bb-adv-sheet"
          classList={{ "bb-adv-sheet--expanded": expanded() }}
          role="dialog"
          aria-label="triagem da execução"
          style={{
            left: `${position()?.x ?? 16}px`,
            top: `${position()?.y ?? 16}px`,
            width: `${size().width}px`,
            height: `${size().height}px`,
          }}
        >
          <header class="bb-adv-sheet-head">
            <span
              class="bb-adv-sheet-grip"
              data-sheet-handle
              title="arrastar"
              aria-hidden="true"
              onPointerDown={startDrag}
            >
              ⋮⋮
            </span>
            <span class="bb-adv-brand" aria-hidden="true" />
            <span class="bb-adv-triage-chip" title={contextChip()}>{contextChip()}</span>
            <button
              type="button"
              class="bb-adv-copy bb-adv-sheet-restart"
              aria-label="reiniciar triagem"
              title="reiniciar"
              onClick={reset}
            >
              ↻
            </button>
            <button
              type="button"
              class="bb-adv-copy bb-adv-sheet-expand"
              aria-label={expanded() ? "voltar ao tamanho normal" : "expandir triagem"}
              title={expanded() ? "voltar" : "expandir"}
              aria-pressed={expanded()}
              onClick={toggleExpanded}
            >
              {expanded() ? "⤡" : "⤢"}
            </button>
            <button
              type="button"
              class="bb-adv-copy bb-adv-sheet-collapse"
              aria-label="recolher triagem"
              title="recolher"
              onClick={() => props.onOpenChange(false)}
            >
              <CloseIcon />
            </button>
          </header>

          <div class="bb-adv-facts-strip" aria-label="fatos da execução">
            <span class="bb-fact-chip" data-tone="calls">
              {props.run.calls} chamadas
            </span>
            <For each={tools()}>
              {(tool) => (
                <span class="bb-fact-chip" data-phase={toolPhase(tool)}>
                  {tool}
                </span>
              )}
            </For>
            <span class="bb-fact-chip" data-tone="duration">
              {formatMs(props.run.ms)}
            </span>
            <Show when={props.run.gate}>
              <span class="bb-fact-chip" data-tone="gate">portão</span>
            </Show>
          </div>

          <div
            class="bb-adv-sheet-log bb-adv-triage-log"
            onClick={(event) => {
              const target = event.target as HTMLElement | null
              const copy = target?.closest<HTMLElement>("[data-md-copy]")
              if (copy) {
                const code = copy.closest(".bb-adv-md-code")?.querySelector("code")?.textContent ?? ""
                void navigator.clipboard?.writeText(code).then(() => {
                  copy.textContent = "copiado"
                  window.setTimeout(() => {
                    copy.textContent = "copiar"
                  }, 1200)
                })
                return
              }
              const link = target?.closest<HTMLAnchorElement>("a[data-external]")
              if (link) {
                event.preventDefault()
                props.openExternal?.(link.href)
              }
            }}
          >
            <Show when={messages().length === 0}>
              <div class="bb-adv-triage-empty">
                <p class="bb-adv-triage-empty-title">Pergunte sobre esta execução</p>
                <p class="bb-adv-triage-empty-copy">
                  O especialista lê o dossiê do execute e responde sem inventar.
                </p>
                <div class="bb-adv-triage-suggestions">
                  <For each={suggestions()}>
                    {(question, index) => (
                      <button
                        type="button"
                        class="bb-adv-suggestion"
                        data-phase={["discover", "edit", "verify"][index()] ?? "neutral"}
                        onClick={() => void send(question)}
                      >
                        {question}
                      </button>
                    )}
                  </For>
                </div>
              </div>
            </Show>

            <For each={messages()}>
              {(entry) => (
                <div
                  class="bb-adv-msg"
                  classList={{ "bb-adv-msg--user": entry.role === "user" }}
                  style={
                    entry.role === "assistant"
                      ? `--bb-seal:var(--bb-ph-${entry.kind === "pedido" ? "verify" : "discover"})`
                      : undefined
                  }
                >
                  <span class="bb-adv-msg-role">
                    {entry.role === "user" ? "você" : "especialista"}
                  </span>
                  <Show when={entry.role === "assistant" && entry.kind}>
                    <span class="bb-adv-triage-kind" data-kind={entry.kind}>
                      {entry.kind === "pedido" ? "PEDIDO" : "DÚVIDA"}
                    </span>
                  </Show>
                  <Show
                    when={entry.role === "assistant"}
                    fallback={<div class="bb-adv-msg-body bb-adv-msg-body--user">{entry.content}</div>}
                  >
                    <div class="bb-adv-msg-body" innerHTML={renderMarkdown(entry.content)} />
                  </Show>
                  <Show when={entry.issue}>
                    {(issue) => (
                      <div class="bb-adv-issue">
                        <div class="bb-adv-issue-head">
                          <span class="bb-adv-issue-title">{issue().title}</span>
                          <span class="bb-adv-issue-label">{issue().label}</span>
                        </div>
                        <button
                          type="button"
                          class="bb-adv-copy"
                          disabled={!props.openExternal}
                          onClick={() => {
                            if (props.openExternal) props.openExternal(buildIssueUrl(issue()))
                          }}
                        >
                          abrir issue
                        </button>
                      </div>
                    )}
                  </Show>
                </div>
              )}
            </For>

            <Show when={busy()}>
              <div class="bb-adv-triage-thinking">
                <span>pensando</span>
                <button type="button" class="bb-adv-copy" onClick={cancel}>
                  cancelar
                </button>
              </div>
            </Show>

            <Show when={error()}>
              <div class="bb-adv-triage-error">
                <span>{error()}</span>
                <button type="button" class="bb-adv-copy" onClick={() => void send(lastText(), false)}>
                  tentar de novo
                </button>
              </div>
            </Show>
          </div>

          <div class="bb-adv-sheet-compose bb-adv-triage-compose">
            <textarea
              ref={inputRef}
              class="bb-adv-triage-input"
              rows="2"
              value={input()}
              placeholder="pergunte sobre esta execução"
              aria-label="mensagem para o especialista"
              onInput={(event) => setInput(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault()
                  void send(input())
                }
              }}
            />
            <button
              type="button"
              class="bb-adv-copy bb-adv-triage-send"
              disabled={busy() || !input().trim()}
              onClick={() => void send(input())}
            >
              enviar
            </button>
          </div>
        </section>
      </Show>
    </div>
  )
}

function RunDetailView(props: {
  run: InspectRun
  index: number
  total: number
  renderMs: number
  copied: string | null
  onCopy: (key: string, text: string) => void
  onBack: () => void
  onPrev: () => void
  onNext: () => void
}) {
  const scriptKey = () => `${props.run.id}:script`
  const outputKey = () => `${props.run.id}:output`
  return (
    <div
      class="bb-adv-view bb-adv-detail"
      data-detail-run={props.run.id}
      data-detail-calls={props.run.calls}
      data-detail-created={props.run.created}
      data-render-ms={props.renderMs.toFixed(1)}
    >
      <div class="bb-adv-view-head">
        <button type="button" class="bb-adv-back" onClick={props.onBack}>
          ← lista
        </button>
        <div class="bb-adv-pager">
          <button type="button" class="bb-adv-back" disabled={props.index <= 0} onClick={props.onPrev}>
            anterior
          </button>
          <span class="bb-adv-pager-count">
            {props.index + 1} de {props.total}
          </span>
          <button
            type="button"
            class="bb-adv-back"
            disabled={props.index >= props.total - 1}
            onClick={props.onNext}
          >
            próxima
          </button>
        </div>
      </div>

      <h3 class="bb-adv-detail-title">{props.run.label}</h3>
      <div class="bb-adv-detail-facts">
        <div class="bb-adv-fact">
          <span class="bb-adv-fact-label">hora</span>
          <span class="bb-adv-fact-value">{formatClock(props.run.created)}</span>
        </div>
        <div class="bb-adv-fact">
          <span class="bb-adv-fact-label">chamadas</span>
          <span class="bb-adv-fact-value">{compactCount(props.run.calls)}</span>
        </div>
        <div class="bb-adv-fact">
          <span class="bb-adv-fact-label">loops</span>
          <span class="bb-adv-fact-value">{compactCount(props.run.loops)}</span>
        </div>
        <div class="bb-adv-fact">
          <span class="bb-adv-fact-label">paralelo</span>
          <span class="bb-adv-fact-value">{props.run.parallel ? "sim" : "não"}</span>
        </div>
        <div class="bb-adv-fact">
          <span class="bb-adv-fact-label">gate</span>
          <span class="bb-adv-fact-value">{props.run.gate ? "sim" : "não"}</span>
        </div>
        <div class="bb-adv-fact">
          <span class="bb-adv-fact-label">bytes</span>
          <span class="bb-adv-fact-value">{formatBytes(props.run.bytesOut)}</span>
        </div>
        <div class="bb-adv-fact">
          <span class="bb-adv-fact-label">duração</span>
          <span class="bb-adv-fact-value">{formatMs(props.run.ms)}</span>
        </div>
        <div class="bb-adv-fact">
          <span class="bb-adv-fact-label">status</span>
          <span
            class="bb-adv-fact-value"
            classList={{ "bb-adv-error-ink": props.run.status === "error" }}
          >
            {props.run.status}
          </span>
        </div>
      </div>

      <Show when={props.run.error}>
        <p class="bb-adv-detail-error">{props.run.error}</p>
      </Show>

      <section class="bb-adv-detail-pane">
        <header class="bb-adv-detail-pane-head">
          <span class="bb-adv-detail-pane-title">script</span>
          <button
            type="button"
            class="bb-adv-copy"
            onClick={() => props.onCopy(scriptKey(), props.run.script)}
          >
            {props.copied === scriptKey() ? "copiado" : "copiar"}
          </button>
        </header>
        <pre class="bb-adv-detail-pre">{props.run.script || "sem script"}</pre>
      </section>

      <section class="bb-adv-detail-pane">
        <header class="bb-adv-detail-pane-head">
          <span class="bb-adv-detail-pane-title">saída</span>
          <button
            type="button"
            class="bb-adv-copy"
            onClick={() => props.onCopy(outputKey(), props.run.output)}
          >
            {props.copied === outputKey() ? "copiado" : "copiar"}
          </button>
        </header>
        <pre class="bb-adv-detail-pre">{props.run.output || "sem saída"}</pre>
      </section>
    </div>
  )
}
