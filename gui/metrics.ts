import ui from "@opencode/ui"
import { TYPE } from "./theme"
import { compactCount, formatAverage, formatBytes, formatMs, formatPercent } from "./lib/format"
import {
  callBuckets,
  chronological,
  latestAverage,
  movingAverageSeries,
  outputBuckets,
  rhythmBlocks,
  type CallBucket,
  type OutputBucket,
  type RhythmBlock,
} from "./lib/metrics-model"
import { actionLabel, type InspectResult, type Run } from "./lib/model"
import { runPhase } from "./lib/phase"
import { bar, button, label, phaseColor, pill, stat } from "./kit"
import {
  closeMetricRun,
  openMetricRun,
  setHoverPoint,
  setMetricFilter,
  setMetricsSection,
  stateFor,
  stateVersion,
  stepMetricRun,
  type MetricsSection,
  type PanelState,
} from "./state"
import { factsStrip, openDetail, runPanes } from "./detail"

const SECTIONS: { id: MetricsSection; label: string }[] = [
  { id: "summary", label: "resumo" },
  { id: "calls", label: "chamadas" },
  { id: "average", label: "média" },
  { id: "rhythm", label: "ritmo" },
  { id: "output", label: "saída" },
  { id: "subagents", label: "subagentes" },
]

const RHYTHM_LABEL = { error: "erros", parallel: "paralelas", single: "únicas", multi: "múltiplas" }

export function renderMetrics(view: View, ctx: WindowContext, sessionId?: string): UiNode | null {
  if (!sessionId) {
    return ui.col({ w: "full", h: "full", center: true, fill: "bg-base" }, [
      ui.text("sem sessão para medir", { size: TYPE.meta, color: "text-weak" }),
    ])
  }
  const st = stateFor(ctx, sessionId)
  return view.Memo("metrics", stateVersion(view, st, [sessionId]), () => build(view, ctx, st))
}

function build(view: View, ctx: WindowContext, st: PanelState): UiNode {
  const data = st.data
  const runs = data?.runs ?? []
  const chartRuns = chronological(runs, 100)
  return ui.col({ w: "full", h: "full", fill: "bg-base" }, [
    ui.row({ px: 12, py: 8, align: "center", gap: 8, border: "border-weak", borderWidth: 1 }, [
      ui.text("MÉTRICAS", { size: TYPE.meta, weight: "semibold", mono: true, tracking: 2 }),
      pill(`${compactCount(data?.totals.execs ?? 0)} execuções`),
      ui.spacer(),
      button(view, "atualizar", () => st.changed.Fire(), { icon: "refresh", variant: "ghost" }),
      ui.button({
        icon: "close",
        size: "small",
        variant: "ghost",
        label: "fechar métricas",
        onPress: view.Handler(() => ctx.GetService("Dialog").Close()),
      }),
    ]),
    ui.tabs({
      items: SECTIONS.map((section) => ({ id: section.id, label: section.label })),
      value: st.metrics ?? "summary",
      variant: "underline",
      onChange: view.Handler((event: UiEvent) => {
        if (event.value) setMetricsSection(st, event.value as MetricsSection)
      }),
    }),
    !data
      ? ui.col({ grow: 1, center: true }, [ui.text("aguardando dados da sessão", { size: TYPE.meta, color: "text-weak" })])
      : st.metricRun
        ? detailView(view, ctx, st)
        : ui.col({ grow: 1, minH: 0, scrollY: true, pad: 12, gap: 14 }, [
            sectionContent(view, ctx, st, data, chartRuns),
          ]),
  ])
}

function sectionContent(
  view: View,
  ctx: WindowContext,
  st: PanelState,
  data: InspectResult,
  chartRuns: Run[],
): UiNode {
  switch (st.metrics ?? "summary") {
    case "calls":
      return callsSection(view, st, data)
    case "average":
      return averageSection(view, st, data, chartRuns)
    case "rhythm":
      return rhythmSection(view, st, chartRuns)
    case "output":
      return outputSection(view, st, chartRuns)
    case "subagents":
      return subagentsSection(view, st, data)
    default:
      return summarySection(view, st, data, chartRuns)
  }
}

function summarySection(view: View, st: PanelState, data: InspectResult, chartRuns: Run[]): UiNode {
  const totals = data.totals
  const values = chartRuns.map((run) => run.calls)
  const ma = movingAverageSeries(values, 10)
  const avg = latestAverage(data.runs.map((run) => run.calls), 20)
  return ui.col({ gap: 12 }, [
    ui.row({ gap: 12, wrap: true }, [
      stat("execuções", compactCount(totals.execs)),
      stat("chamadas", compactCount(totals.calls)),
      stat("média/execução", formatAverage(totals.execs ? totals.calls / totals.execs : 0), undefined, "accent"),
      stat("saída", formatBytes(totals.bytesOut)),
      stat("duração", formatMs(totals.ms)),
      stat("erros", compactCount(totals.errors), undefined, totals.errors ? "status-danger" : undefined),
    ]),
    chartBlock(view, st, chartRuns, values, ma, avg),
    ui.row({ gap: 6, wrap: true }, [
      pill(`${compactCount(totals.parallel)} paralelas`, { color: "status-warning" }),
      pill(`${compactCount(totals.loops)} loops`),
      pill(`${compactCount(totals.gates)} gates`, { color: "status-success" }),
      pill(`${compactCount(totals.warns)} avisos`),
      pill(`${compactCount(totals.truncs)} truncadas`),
    ]),
  ])
}

function chartBlock(view: View, st: PanelState, runs: Run[], values: number[], ma: number[], avg: number): UiNode {
  const max = Math.max(1, ...values, ...ma)
  const hovered = st.hoverPoint !== null ? runs[st.hoverPoint] : undefined
  return ui.col({ gap: 6 }, [
    ui.row({ align: "center", gap: 6 }, [
      label("chamadas por execução", { grow: 1 }),
      pill(`${runs.length} pontos`),
      pill(`média ${formatAverage(avg)}`, { color: "accent" }),
    ]),
    ui.frame({ h: 120, fill: "surface-1", radius: 4, px: 6, py: 6, border: "border-weak", borderWidth: 1 }, [
      ui.chart({
        kind: "line",
        height: 104,
        series: [
          { name: "chamadas", values, color: "accent" },
          { name: "média móvel 10", values: ma, color: "status-warning" },
        ],
        range: [0, Math.max(1, Math.ceil(max))],
        hoveredIndex: st.hoverPoint ?? undefined,
        onHover: view.Handler((event: UiEvent) => {
          if (event.kind !== "hover") return
          if (!event.entered) {
            setHoverPoint(st, null)
            return
          }
          const nx = event.nx ?? 0
          setHoverPoint(st, Math.max(0, Math.min(values.length - 1, Math.round(nx * (values.length - 1)))))
        }),
      }),
    ]),
    hovered
      ? ui.frame({ fill: "surface-2", radius: 4, px: 8, py: 6, border: "border-weak", borderWidth: 1 }, [
          ui.row({ gap: 8, align: "center" }, [
            ui.box({ w: 6, h: 6, radius: 3, fill: phaseColor(runPhase(hovered), view.dark) }),
            ui.text(actionLabel(hovered.label), { size: TYPE.meta, weight: "medium", grow: 1, truncate: true }),
            ui.text(`${hovered.calls} chamadas`, { size: TYPE.label, mono: true, color: "text-weak" }),
            ui.text(formatMs(hovered.ms), { size: TYPE.label, mono: true, color: "text-weak" }),
            button(view, "detalhe", () => openMetricRun(st, hovered.id, "chart", runs.map((run) => run.id)), {
              variant: "ghost",
            }),
          ]),
        ])
      : ui.text("passe o ponteiro no gráfico para inspecionar um ponto", { size: TYPE.label, color: "text-faint" }),
  ])
}

function inCallBucket(calls: number, id: CallBucket["id"]): boolean {
  if (id === "one") return calls === 1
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

function filteredRuns(st: PanelState, runs: readonly Run[]): Run[] {
  const filter = st.metricFilter
  if (!filter) return [...runs].slice(0, 60)
  if (filter.kind === "calls") return runs.filter((run) => inCallBucket(run.calls, filter.id as CallBucket["id"]))
  if (filter.kind === "output") return runs.filter((run) => inOutputBucket(run.bytesOut, filter.id as OutputBucket["id"]))
  return [...runs].slice(0, 60)
}

function callsSection(view: View, st: PanelState, data: InspectResult): UiNode {
  const rows = callBuckets(data.totals)
  return ui.col({ gap: 8 }, [
    label("distribuição de chamadas por execução"),
    ...rows.map((bucket) =>
      ui.col({ gap: 3, key: bucket.id }, [
        ui.row({ align: "center", gap: 6 }, [
          ui.text(bucket.label, { size: TYPE.label, mono: true, w: 50 }),
          ui.text(compactCount(bucket.count), { size: TYPE.label, mono: true, color: "text-weak" }),
          ui.spacer(),
          ui.text(formatPercent(bucket.share), { size: TYPE.label, mono: true, color: "text-faint" }),
          button(view, "lista", () => setMetricFilter(st, { kind: "calls", id: bucket.id }), { variant: "ghost" }),
        ]),
        bar(bucket.share, phaseColor("neutral", view.dark)),
      ]),
    ),
    runList(view, st, filteredRuns(st, data.runs), "bucket"),
  ])
}

function averageSection(view: View, st: PanelState, data: InspectResult, chartRuns: Run[]): UiNode {
  const values = chartRuns.map((run) => run.calls)
  const ma = movingAverageSeries(values, 10)
  const window = Math.min(20, data.runs.length)
  const avg = latestAverage(data.runs.map((run) => run.calls), 20)
  const overall = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
  return ui.col({ gap: 10 }, [
    ui.row({ gap: 12, wrap: true }, [
      stat("média da janela", formatAverage(avg), `últimas ${window} execuções`, "accent"),
      stat("média geral", formatAverage(overall)),
      stat("pico", String(Math.max(0, ...values))),
    ]),
    ui.col({ gap: 4 }, [
      label("média móvel de 10"),
      ui.frame({ h: 70, fill: "surface-1", radius: 4, px: 6, py: 6, border: "border-weak", borderWidth: 1 }, [
        ui.chart({ kind: "sparkline", height: 58, series: [{ name: "média móvel", values: ma, color: "status-warning" }] }),
      ]),
    ]),
    runList(view, st, filteredRuns(st, data.runs), "list"),
  ])
}

function blockRuns(chartRuns: Run[], block: RhythmBlock): Run[] {
  return chartRuns.slice(block.from - 1, block.to)
}

function rhythmSection(view: View, st: PanelState, chartRuns: Run[]): UiNode {
  const blocks = rhythmBlocks(chartRuns, 10)
  const kinds = Object.keys(RHYTHM_LABEL) as (keyof typeof RHYTHM_LABEL)[]
  const legend = kinds.map((kind) => {
    const phase = kind === "error" ? "error" : kind === "parallel" ? "verify" : kind === "single" ? "neutral" : "edit"
    return ui.row({ gap: 3, align: "center" }, [
      ui.box({ w: 6, h: 6, radius: 3, fill: phaseColor(phase, view.dark) }),
      ui.text(RHYTHM_LABEL[kind], { size: 10, color: "text-faint" }),
    ])
  })
  const rows = blocks.map((block) => {
    const runs = blockRuns(chartRuns, block)
    const order = runs.map((run) => run.id)
    const squares = runs.map((run) =>
      ui.box({ w: 6, h: 10, radius: 1, fill: phaseColor(runPhase(run), view.dark) }),
    )
    const summary = `${block.counts.single} únicas · ${block.counts.parallel} paralelas · ${block.counts.multi} múltiplas · ${block.counts.error} erros`
    return ui.row(
      {
        key: String(block.index),
        gap: 6,
        px: 6,
        py: 4,
        radius: 3,
        align: "center",
        hover: "surface-hover",
        onPress: view.Handler(() => {
          if (runs[0]) openMetricRun(st, runs[0].id, "rhythm", order)
        }),
      },
      [
        ui.text(`${block.from}-${block.to}`, { size: 11, mono: true, color: "text-faint", w: 56 }),
        ui.row({ gap: 1, grow: 1 }, squares),
        ui.text(summary, { size: 11, color: "text-weak", mono: true }),
      ],
    )
  })
  return ui.col({ gap: 6 }, [ui.row({ gap: 10, wrap: true }, legend), ...rows])
}

function outputSection(view: View, st: PanelState, chartRuns: Run[]): UiNode {
  const rows = outputBuckets(chartRuns)
  return ui.col({ gap: 8 }, [
    label("saída por execução"),
    ...rows.map((bucket) =>
      ui.col({ gap: 3, key: bucket.id }, [
        ui.row({ align: "center", gap: 6 }, [
          ui.text(bucket.label, { size: TYPE.label, mono: true, w: 60 }),
          ui.text(compactCount(bucket.count), { size: TYPE.label, mono: true, color: "text-weak" }),
          ui.spacer(),
          ui.text(formatPercent(bucket.share), { size: TYPE.label, mono: true, color: "text-faint" }),
          button(view, "lista", () => setMetricFilter(st, { kind: "output", id: bucket.id }), { variant: "ghost" }),
        ]),
        bar(bucket.share, phaseColor("discover", view.dark)),
      ]),
    ),
    runList(view, st, filteredRuns(st, chartRuns), "bucket"),
  ])
}

function subagentsSection(view: View, st: PanelState, data: InspectResult): UiNode {
  const children = data.children
  if (children.length === 0) return ui.text("nenhum subagente nesta sessão", { size: TYPE.meta, color: "text-weak" })
  return ui.col(
    { gap: 4 },
    children.map((child) =>
      ui.col({ key: child.id, gap: 2, px: 8, py: 6, fill: "surface-1", radius: 4 }, [
        ui.row({ align: "center", gap: 6 }, [
          ui.text(child.title, { size: TYPE.meta, weight: "medium", grow: 1, truncate: true }),
          pill(child.agent, { mono: true }),
        ]),
        ui.text(
          `${compactCount(child.execs)} execuções · ${compactCount(child.single)} com 1 chamada · ${compactCount(child.errors)} erros · ${formatBytes(child.bytesOut)}`,
          { size: TYPE.label, color: "text-weak", mono: true },
        ),
      ]),
    ),
  )
}

function runList(view: View, st: PanelState, runs: Run[], origin: NonNullable<PanelState["metricOrigin"]>): UiNode {
  const order = runs.map((run) => run.id)
  return ui.col({ gap: 2 }, [
    ui.row({ align: "center", gap: 6 }, [
      label(st.metricFilter ? "execuções da faixa" : "execuções", { grow: 1 }),
      st.metricFilter ? button(view, "limpar", () => setMetricFilter(st, null), { variant: "ghost" }) : null,
    ]),
    runs.length === 0 ? ui.text("nenhuma execução nesta faixa", { size: TYPE.label, color: "text-faint" }) : null,
    ...runs.map((run) =>
      ui.row(
        {
          key: run.id,
          gap: 6,
          px: 6,
          py: 4,
          radius: 3,
          align: "center",
          hover: "surface-hover",
          onPress: view.Handler(() => openMetricRun(st, run.id, origin, order)),
        },
        [
          ui.box({ w: 6, h: 6, radius: 3, fill: phaseColor(runPhase(run), view.dark) }),
          ui.text(actionLabel(run.label), { size: TYPE.meta, grow: 1, truncate: true }),
          ui.text(compactCount(run.calls), { size: TYPE.label, mono: true, color: "text-weak" }),
          ui.text(formatMs(run.ms), { size: TYPE.label, mono: true, color: "text-weak" }),
          run.status === "error" ? pill("erro", { color: "status-danger" }) : null,
        ],
      ),
    ),
  ])
}

function detailView(view: View, ctx: WindowContext, st: PanelState): UiNode {
  const run = st.data?.runs?.find((item) => item.id === st.metricRun)
  if (!run) {
    return ui.col({ pad: 12, gap: 6 }, [
      ui.text("execução não encontrada", { size: TYPE.meta, color: "text-weak" }),
      button(view, "voltar", () => closeMetricRun(st), { icon: "arrow-left" }),
    ])
  }
  const index = st.metricOrder.indexOf(run.id)
  return ui.col({ grow: 1, minH: 0, gap: 8, pad: 12 }, [
    ui.row({ align: "center", gap: 6 }, [
      button(view, "voltar", () => closeMetricRun(st), { icon: "arrow-left", variant: "ghost" }),
      ui.text(actionLabel(run.label), { size: TYPE.title, weight: "semibold", grow: 1, truncate: true }),
      ui.text(`${index + 1} / ${st.metricOrder.length}`, { size: TYPE.label, mono: true, color: "text-weak" }),
      button(view, "anterior", () => stepMetricRun(st, -1), { icon: "arrow-left", variant: "ghost" }),
      button(view, "próximo", () => stepMetricRun(st, 1), { icon: "arrow-right", variant: "ghost" }),
      button(view, "expandir", () => openDetail(ctx, st.sessionId, run.id), { icon: "expand" }),
    ]),
    factsStrip(view, run),
    runPanes(view, st, ctx, run),
  ])
}
