import ui from "@opencode/ui"
import { TYPE } from "./theme"
import { compactCount, formatBytes, formatMs, formatPercent } from "./lib/format"
import { callBuckets, chronological, type CallBucket } from "./lib/metrics-model"
import { actionLabel, type InspectResult, type Run } from "./lib/model"
import { runPhase } from "./lib/phase"
import { bar, button, label, phaseColor, pill, stat } from "./kit"
import {
  closeMetricRun,
  openMetricRun,
  setChartMetric,
  setMetricsSection,
  stateFor,
  stateVersion,
  type ChartMetric,
  type MetricsSection,
  type PanelState,
} from "./state"
import { factsStrip, openDetail, runPanes } from "./detail"

const SECTIONS: { id: MetricsSection; label: string }[] = [
  { id: "summary", label: "Resumo" },
  { id: "chart", label: "Gráfico" },
  { id: "distribution", label: "Distribuição" },
  { id: "runs", label: "Execuções" },
]

const METRICS: { id: ChartMetric; label: string }[] = [
  { id: "calls", label: "chamadas" },
  { id: "ms", label: "duração" },
  { id: "bytesOut", label: "saída" },
]

function metricValue(run: Run, metric: ChartMetric): number {
  if (metric === "ms") return run.ms ?? 0
  if (metric === "bytesOut") return run.bytesOut
  return run.calls
}

function metricText(run: Run, metric: ChartMetric): string {
  if (metric === "ms") return formatMs(run.ms)
  if (metric === "bytesOut") return formatBytes(run.bytesOut)
  return `${compactCount(run.calls)} ch`
}

function metricLabel(metric: ChartMetric): string {
  if (metric === "ms") return "duração por execução"
  if (metric === "bytesOut") return "saída por execução"
  return "chamadas por execução"
}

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
  const chartRuns = chronological(runs, 60)
  return ui.col({ w: "full", h: "full", fill: "bg-base" }, [
    ui.col({ px: 12, pt: 10, pb: 8, gap: 6, border: "border-weak", borderWidth: 1 }, [
      ui.row({ align: "center", gap: 8 }, [
        ui.text("MÉTRICAS", { size: 11, weight: "semibold", mono: true, tracking: 2, color: "text-weak" }),
        pill(`${compactCount(data?.totals.execs ?? 0)} execuções`),
        ui.spacer(),
        ui.button({
          text: "Fechar",
          icon: "close",
          variant: "neutral",
          size: "small",
          onPress: view.Handler(() => ctx.GetService("Dialog").Close()),
        }),
      ]),
      ui.text("resumo, gráfico, distribuição e execuções", { size: TYPE.label, color: "text-faint" }),
    ]),
    ui.tabs({
      items: SECTIONS.map((section) => ({ id: section.id, label: section.label })),
      value: st.metrics ?? "summary",
      variant: "underline",
      onChange: view.Handler((event: UiEvent) => {
        const value = event.value as MetricsSection
        if (value) setMetricsSection(st, value)
      }),
    }),
    !data
      ? ui.col({ grow: 1, center: true }, [ui.text("aguardando dados da sessão", { size: TYPE.meta, color: "text-weak" })])
      : st.metricRun
        ? detailView(view, ctx, st)
        : ui.col({ grow: 1, minH: 0, scrollY: true, pad: 12, gap: 14 }, [
            sectionContent(view, st, data, chartRuns),
          ]),
  ])
}

function sectionContent(view: View, st: PanelState, data: InspectResult, chartRuns: Run[]): UiNode {
  switch (st.metrics ?? "summary") {
    case "chart":
      return chartSection(view, st, chartRuns)
    case "distribution":
      return distributionSection(view, st, data)
    case "runs":
      return runsSection(view, st, data.runs)
    default:
      return summarySection(data)
  }
}

function summarySection(data: InspectResult): UiNode {
  const totals = data.totals
  return ui.col({ gap: 10 }, [
    ui.row({ gap: 8, align: "stretch", wrap: true }, [
      stat("execuções", compactCount(totals.execs)),
      stat("chamadas", compactCount(totals.calls)),
      stat("erros", compactCount(totals.errors), undefined, totals.errors ? "status-danger" : undefined),
    ]),
    ui.row({ gap: 8, align: "stretch", wrap: true }, [
      stat("duração", formatMs(totals.ms)),
      stat("saída", formatBytes(totals.bytesOut)),
      stat("paralelo/gate", `${compactCount(totals.parallel)} / ${compactCount(totals.gates)}`),
    ]),
    ui.row({ gap: 6, wrap: true }, [
      pill(`${compactCount(totals.single)} com 1 chamada`),
      pill(`${compactCount(totals.loops)} loops`),
      pill(`${compactCount(totals.warns)} avisos`),
      pill(`${compactCount(totals.truncs)} truncadas`),
    ]),
  ])
}

function chartSection(view: View, st: PanelState, runs: Run[]): UiNode {
  const metric = st.chartMetric
  const values = runs.map((run) => metricValue(run, metric))
  const max = Math.max(1, ...values)
  const order = runs.map((run) => run.id)
  return ui.col({ gap: 10 }, [
    ui.row({ align: "center", gap: 8, wrap: true }, [
      label(metricLabel(metric), { grow: 1 }),
      ui.segmented({
        items: METRICS.map((item) => ({ id: item.id, label: item.label })),
        value: metric,
        onChange: view.Handler((event: UiEvent) => {
          const value = event.value as ChartMetric
          if (value) setChartMetric(st, value)
        }),
      }),
    ]),
    runs.length === 0
      ? ui.text("sem execuções para o gráfico", { size: TYPE.meta, color: "text-weak" })
      : ui.col({ gap: 4 }, [
          ui.row(
            { h: 140, gap: 2, align: "end", w: "full", px: 4, py: 6, fill: "surface-1", radius: 6, border: "border-weak", borderWidth: 1 },
            runs.map((run) => {
              const value = metricValue(run, metric)
              const h = Math.max(4, Math.round((value / max) * 120))
              return ui.box({
                key: run.id,
                grow: 1,
                minW: 2,
                h,
                radius: 2,
                fill: phaseColor(runPhase(run), view.dark),
                role: "button",
                label: `abrir ${actionLabel(run.label)}`,
                help: `${actionLabel(run.label)} · ${metricText(run, metric)}`,
                onPress: view.Handler(() => openMetricRun(st, run.id, "chart", order)),
              })
            }),
          ),
          ui.row({ align: "center", gap: 6 }, [
            ui.text("mais antigo", { size: 10, color: "text-faint", mono: true }),
            ui.spacer(),
            ui.text("mais recente", { size: 10, color: "text-faint", mono: true }),
          ]),
        ]),
    ui.text("clique em uma barra para abrir o drilldown da execução.", { size: TYPE.label, color: "text-weak" }),
  ])
}

function distributionSection(_view: View, _st: PanelState, data: InspectResult): UiNode {
  const rows = callBuckets(data.totals)
  const max = Math.max(1, ...rows.map((row) => row.count))
  return ui.col({ gap: 10 }, [
    label("distribuição por chamadas"),
    ...rows.map((row) => bucketRow(row, max)),
  ])
}

function bucketRow(row: CallBucket, max: number): UiNode {
  const share = row.count / max
  return ui.col({ key: row.id, gap: 4 }, [
    ui.row({ align: "center", gap: 8 }, [
      ui.text(row.label, { size: TYPE.meta, grow: 1 }),
      ui.text(`${compactCount(row.count)} execuções`, { size: TYPE.label, color: "text-weak", mono: true }),
      ui.text(formatPercent(row.share), { size: TYPE.label, color: "text-faint", mono: true, w: 42, textAlign: "end" }),
    ]),
    bar(share * 100, "accent", 8),
  ])
}

function runsSection(view: View, st: PanelState, runs: Run[]): UiNode {
  const order = runs.map((run) => run.id)
  return ui.col({ gap: 6 }, [
    label("execuções"),
    runs.length === 0 ? ui.text("nenhuma execução", { size: TYPE.meta, color: "text-weak" }) : null,
    ...runs.map((run) =>
      ui.row(
        {
          key: run.id,
          gap: 8,
          px: 8,
          py: 6,
          radius: 6,
          align: "center",
          hover: "surface-hover",
          press: "surface-press",
          role: "button",
          onPress: view.Handler(() => openMetricRun(st, run.id, "list", order)),
        },
        [
          ui.box({ w: 6, h: 6, radius: 3, fill: phaseColor(runPhase(run), view.dark) }),
          ui.text(actionLabel(run.label) || "execução", { size: TYPE.meta, grow: 1, truncate: true }),
          ui.text(`${compactCount(run.calls)} ch`, { size: TYPE.label, mono: true, color: "text-weak" }),
          ui.text(formatMs(run.ms), { size: TYPE.label, mono: true, color: "text-weak" }),
          ui.text(formatBytes(run.bytesOut), { size: TYPE.label, mono: true, color: "text-weak" }),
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
      button(view, "voltar para métricas", () => closeMetricRun(st), { icon: "arrow-left" }),
    ])
  }
  return ui.col({ grow: 1, minH: 0, gap: 8, pad: 12 }, [
    ui.row({ align: "center", gap: 6 }, [
      button(view, "voltar para métricas", () => closeMetricRun(st), { icon: "arrow-left", variant: "ghost" }),
      ui.text(actionLabel(run.label) || "execução", { size: TYPE.title, weight: "semibold", grow: 1, truncate: true }),
      pill(run.status, { color: run.status === "error" ? "status-danger" : "text-weak" }),
    ]),
    factsStrip(view, run),
    runPanes(view, st, ctx, run),
    ui.row({ gap: 6, align: "center" }, [
      button(view, "expandir", () => openDetail(ctx, st.sessionId, run.id), { icon: "expand" }),
      ui.spacer(),
    ]),
  ])
}
