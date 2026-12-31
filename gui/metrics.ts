import ui from "@opencode/ui"
import { TYPE, PHASE_LABEL } from "./theme"
import { compactCount, formatBytes, formatClock, formatMs, formatPercent } from "./lib/format"
import {
  analyze,
  CALL_BUCKET_LABELS,
  chartSeries,
  filterLabel,
  filterRuns,
  matchesChip,
  metricLabel,
  metricText,
  OUTPUT_BUCKET_LABELS,
  statusChips,
  statusLabel,
  statusTone,
  type AnalysisFilter,
  type StatusChip,
} from "./lib/analysis"
import { callBuckets, chronological, outputBuckets } from "./lib/metrics-model"
import { actionLabel, runError, type InspectResult, type Run } from "./lib/model"
import { runPhase, type RunPhase } from "./lib/phase"
import { bar, button, label, phaseColor, pill, statusPill } from "./kit"
import {
  clearMetricFilter,
  closeMetricRun,
  openMetricRun,
  openTriage,
  setChartMetric,
  setHoverPoint,
  setMetricScope,
  setMetricsSection,
  setRunsFilter,
  showAnalysis,
  stateFor,
  stateVersion,
  toggleBucketFilter,
  type ChartMetric,
  type MetricsSection,
  type PanelState,
} from "./state"
import { factsStrip, openDetail, runPanes } from "./detail"

const SECTIONS: { id: MetricsSection; label: string }[] = [
  { id: "summary", label: "Resumo" },
  { id: "analysis", label: "Análise" },
  { id: "runs", label: "Execuções" },
]

const METRICS: { id: ChartMetric; label: string }[] = [
  { id: "calls", label: "Chamadas" },
  { id: "ms", label: "Duração" },
  { id: "bytesOut", label: "Saída" },
]

const PHASE_LEGEND: RunPhase[] = ["discover", "edit", "verify", "error"]

function toneColor(tone: "danger" | "warning" | "success" | "neutral"): Color | undefined {
  if (tone === "danger") return "status-danger"
  if (tone === "warning") return "status-warning"
  if (tone === "success") return "status-success"
  return undefined
}

function formatAverage(value: number): string {
  if (!Number.isFinite(value)) return "0"
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(".", ",")
}

export function renderMetrics(view: View, ctx: WindowContext, sessionId?: string): UiNode | null {
  if (!sessionId) {
    return ui.col({ w: "full", h: "full", center: true, fill: "bg-base" }, [
      ui.text("sem sessão para medir", { size: TYPE.meta, color: "text-weak" }),
    ])
  }
  const st = stateFor(ctx, sessionId)
  return view.Memo("metrics", stateVersion(view, st, [sessionId, st.data?.runs.length ?? 0]), () => build(view, ctx, st))
}

function build(view: View, ctx: WindowContext, st: PanelState): UiNode {
  const data = st.data
  const ordered = chronological(data?.runs ?? [], 200)
  const totals = data?.totals
  return ui.col({ w: "full", h: "full", minH: 560, fill: "bg-base" }, [
    ui.col({ px: 14, pt: 12, pb: 10, gap: 6, border: "border-weak", borderWidth: 1 }, [
      ui.row({ align: "center", gap: 10 }, [
        ui.box({ w: 3, h: 38, radius: 2, fill: "accent" }),
        ui.col({ gap: 3, grow: 1, minW: 0 }, [
          ui.row({ align: "center", gap: 6 }, [
            ui.text("MÉTRICAS", { size: 10, weight: "semibold", mono: true, tracking: 2, color: "text-faint" }),
          ]),
          ui.row({ align: "center", gap: 8, wrap: true }, [
            ui.text(actionLabel(data?.session.title ?? "") || "sessão", { size: TYPE.title, weight: "semibold", truncate: true, grow: 1 }),
            totals
              ? ui.text(
                  `· ${compactCount(totals.execs)} execuções · ${formatMs(totals.ms)} · ${compactCount(totals.calls)} chamadas`,
                  { size: TYPE.label, color: "text-weak", mono: true, truncate: true },
                )
              : null,
          ]),
        ]),
        ui.button({
          text: "Fechar",
          icon: "close",
          variant: "neutral",
          size: "small",
          onPress: view.Handler(() => ctx.GetService("Dialog").Close()),
        }),
      ]),
    ]),
    !data
      ? ui.col({ grow: 1, center: true }, [ui.text("aguardando dados da sessão", { size: TYPE.meta, color: "text-weak" })])
      : st.metricRun
        ? ui.col({ grow: 1, minH: 300, scrollY: true, pad: 14, gap: 12 }, [dossier(view, ctx, st, data, ordered)])
        : ui.col({ grow: 1, minH: 0 }, [
            ui.tabs({
              items: SECTIONS.map((section) => ({ id: section.id, label: section.label })),
              value: st.metrics ?? "summary",
              variant: "underline",
              onChange: view.Handler((event: UiEvent) => {
                const value = event.value as MetricsSection
                if (value) setMetricsSection(st, value)
              }),
            }),
            ui.col({ grow: 1, minH: 320, scrollY: true, pad: 14, gap: 12 }, [
              st.metrics === "analysis"
                ? analysisSection(view, ctx, st, data, ordered)
                : st.metrics === "runs"
                  ? runsSection(view, st, ordered)
                  : summarySection(view, st, data, ordered),
            ]),
          ]),
  ])
}

/* ---------- summary ---------- */

function statCard(
  view: View,
  title: string,
  value: string,
  sub: string,
  onPress: () => void,
  opts: { color?: Color } = {},
): UiNode {
  return ui.col(
    {
      grow: 1,
      minW: 132,
      gap: 2,
      px: 10,
      py: 9,
      fill: "surface-1",
      border: "border-weak",
      borderWidth: 1,
      radius: 8,
      cursor: "pointer",
      role: "button",
      hover: "surface-hover",
      press: "surface-press",
      onPress: view.Handler(() => onPress()),
    },
    [
      ui.row({ align: "center", gap: 4 }, [
        ui.text(title.toUpperCase(), { size: 10, mono: true, tracking: 1, color: "text-faint", grow: 1, truncate: true }),
        ui.text("↗", { size: 9, color: "text-faint" }),
      ]),
      ui.text(value, { size: 22, weight: "semibold", color: opts.color, tabular: true, truncate: true }),
      ui.text(sub, { size: 10, mono: true, color: "text-faint", truncate: true }),
    ],
  )
}

function summarySection(view: View, st: PanelState, data: InspectResult, ordered: Run[]): UiNode {
  const totals = data.totals
  const stats = analyze(ordered)
  const singleShare = totals.execs > 0 ? (totals.single / totals.execs) * 100 : 0
  const order = ordered.map((run) => run.id)
  const cards: UiNode[] = [
    statCard(view, "execuções", compactCount(totals.execs), `${compactCount(totals.single)} em chamada única · ${formatPercent(singleShare)}`, () => setMetricsSection(st, "runs")),
    statCard(view, "chamadas", compactCount(totals.calls), `média ${formatAverage(stats.avgCalls)} por execução`, () => showAnalysis(st, { metric: "calls" })),
    statCard(view, "erros", compactCount(totals.errors), `${compactCount(totals.loops)} loops · ${compactCount(totals.truncs)} truncadas`, () => showAnalysis(st, { filter: { kind: "status", id: "error" } }), {
      color: totals.errors > 0 ? "status-danger" : undefined,
    }),
    statCard(view, "duração", formatMs(totals.ms), stats.slowest ? `pico ${formatMs(stats.slowest.ms)} em ${actionLabel(stats.slowest.label)}` : "sem execuções", () =>
      showAnalysis(st, { metric: "ms" }),
    ),
    statCard(view, "saída", formatBytes(totals.bytesOut), stats.biggest ? `maior ${formatBytes(stats.biggest.bytesOut)} em ${actionLabel(stats.biggest.label)}` : "sem execuções", () =>
      showAnalysis(st, { metric: "bytesOut" }),
    ),
    statCard(view, "paralelas", compactCount(totals.parallel), "execuções com Promise.all", () => showAnalysis(st, { filter: { kind: "status", id: "parallel" } })),
    statCard(view, "gates", compactCount(totals.gates), "verificações completas aprovadas", () => showAnalysis(st, { filter: { kind: "status", id: "gate" } })),
  ]
  const signals: { color: Color; title: string; sub: string; onPress: () => void; go: string }[] = []
  if (stats.peakCalls) {
    signals.push({
      color: phaseColor("edit", view.dark),
      title: `${stats.peakCalls.calls} chamadas em ${actionLabel(stats.peakCalls.label)}`,
      sub: `maior contagem da sessão · ${formatClock(stats.peakCalls.created)}`,
      onPress: () => openMetricRun(st, stats.peakCalls!.id, "chart", order),
      go: "abrir ›",
    })
  }
  if (stats.slowest) {
    signals.push({
      color: phaseColor("verify", view.dark),
      title: `${formatMs(stats.slowest.ms)} em ${actionLabel(stats.slowest.label)}`,
      sub: `execução mais lenta · ${formatBytes(stats.slowest.bytesOut)} de saída`,
      onPress: () => openMetricRun(st, stats.slowest!.id, "chart", order),
      go: "abrir ›",
    })
  }
  if (stats.biggest) {
    signals.push({
      color: phaseColor("discover", view.dark),
      title: `${formatBytes(stats.biggest.bytesOut)} de saída em ${actionLabel(stats.biggest.label)}`,
      sub: `maior volume de saída · ${formatClock(stats.biggest.created)}`,
      onPress: () => openMetricRun(st, stats.biggest!.id, "chart", order),
      go: "abrir ›",
    })
  }
  if (totals.errors > 0) {
    signals.push({
      color: "status-danger",
      title: `${compactCount(totals.errors)} erros na sessão`,
      sub: "filtrar no gráfico e na lista",
      onPress: () => showAnalysis(st, { filter: { kind: "status", id: "error" } }),
      go: "filtrar ›",
    })
  }
  return ui.col({ gap: 12 }, [
    ui.row({ gap: 8, align: "stretch", wrap: true }, cards),
    signals.length > 0
      ? ui.col({ gap: 8, pad: 12, fill: "surface-2", border: "border-weak", borderWidth: 1, radius: 10 }, [
          ui.row({ align: "center", gap: 6 }, [
            ui.text("PONTOS DE INVESTIGAÇÃO", { size: 10, mono: true, tracking: 1, color: "text-faint", grow: 1 }),
          ]),
          ui.col(
            { gap: 6 },
            signals.map((signal) =>
              ui.row(
                {
                  key: signal.title,
                  gap: 9,
                  px: 10,
                  py: 8,
                  radius: 8,
                  align: "center",
                  fill: "surface-1",
                  border: "border-weak",
                  borderWidth: 1,
                  cursor: "pointer",
                  role: "button",
                  hover: "surface-hover",
                  press: "surface-press",
                  onPress: view.Handler(() => signal.onPress()),
                },
                [
                  ui.box({ w: 8, h: 8, radius: 4, fill: signal.color, shrink: true }),
                  ui.col({ gap: 1, grow: 1, minW: 0 }, [
                    ui.text(signal.title, { size: TYPE.meta, weight: "medium", truncate: true }),
                    ui.text(signal.sub, { size: 10, mono: true, color: "text-faint", truncate: true }),
                  ]),
                  ui.text(signal.go, { size: 10, mono: true, color: "text-weak" }),
                ],
              ),
            ),
          ),
        ])
      : null,
  ])
}

/* ---------- analysis ---------- */

function bucketPanel(
  view: View,
  st: PanelState,
  kind: "calls" | "output",
  title: string,
  rows: { id: string; label: string; count: number; share: number }[],
): UiNode {
  const width = rows.length > 0 ? Math.max(1, ...rows.map((row) => row.count)) : 1
  return ui.col({ grow: 1, minW: 250, gap: 8, pad: 12, fill: "surface-2", border: "border-weak", borderWidth: 1, radius: 10 }, [
    ui.text(title.toUpperCase(), { size: 10, mono: true, tracking: 1, color: "text-faint" }),
    ui.col(
      { gap: 3 },
      rows.map((row) => {
        const active = Boolean(st.metricFilter && st.metricFilter.kind === kind && st.metricFilter.id === row.id)
        return ui.col(
          {
            key: row.id,
            gap: 3,
            px: 6,
            py: 4,
            radius: 6,
            fill: active ? "surface-selected" : undefined,
            border: active ? "accent" : undefined,
            borderWidth: active ? 1 : 0,
            cursor: "pointer",
            role: "button",
            hover: "surface-hover",
            press: "surface-press",
            onPress: view.Handler(() => toggleBucketFilter(st, kind, row.id)),
          },
          [
            ui.row({ align: "center", gap: 8 }, [
              ui.text(row.label, { size: TYPE.label, mono: true, color: active ? "text-strong" : "text-weak", grow: 1, truncate: true }),
              ui.text(String(row.count), { size: TYPE.label, mono: true, weight: active ? "semibold" : "medium", tabular: true }),
            ]),
            bar((row.count / width) * 100, active ? "accent" : "text-faint", 6),
          ],
        )
      }),
    ),
  ])
}

function phasePanel(view: View, st: PanelState, list: Run[]): UiNode {
  const counts = PHASE_LEGEND.map((phase) => ({ phase, count: list.filter((run) => runPhase(run) === phase).length })).filter((item) => item.count > 0)
  const activePhase = st.metricFilter?.kind === "phase" ? st.metricFilter.id : null
  return ui.col({ gap: 8, pad: 12, fill: "surface-2", border: "border-weak", borderWidth: 1, radius: 10 }, [
    ui.row({ align: "center", gap: 6 }, [
      ui.text("COMPOSIÇÃO POR FASE NO RECORTE", { size: 10, mono: true, tracking: 1, color: "text-faint", grow: 1 }),
      ui.text(`${list.length} ${list.length === 1 ? "execução" : "execuções"}`, { size: 10, mono: true, color: "text-faint" }),
    ]),
    counts.length === 0
      ? ui.text("nenhuma execução neste recorte", { size: TYPE.meta, color: "text-faint" })
      : ui.row({ w: "full", h: 8, radius: 4, gap: 2, fill: "surface-3" }, counts.map((item) => ui.box({ key: item.phase, grow: item.count, h: 8, radius: 2, fill: phaseColor(item.phase, view.dark) }))),
    ui.row(
      { gap: 5, wrap: true },
      counts.map((item) => {
        const active = activePhase === item.phase
        return ui.row(
          {
            key: item.phase,
            gap: 4,
            px: 8,
            py: 3,
            radius: 10,
            align: "center",
            fill: active ? "surface-selected" : "surface-1",
            border: active ? "accent" : "border-weak",
            borderWidth: 1,
            cursor: "pointer",
            role: "button",
            hover: "surface-hover",
            press: "surface-press",
            onPress: view.Handler(() => showAnalysis(st, { filter: { kind: "phase", id: item.phase }, scope: "filter" })),
          },
          [
            ui.box({ w: 7, h: 7, radius: 2, fill: phaseColor(item.phase, view.dark) }),
            ui.text(`${PHASE_LABEL[item.phase]} ${item.count}`, { size: 10, mono: true, color: active ? "text-strong" : "text-weak" }),
          ],
        )
      }),
    ),
  ])
}

function runRow(
  view: View,
  st: PanelState,
  run: Run,
  opts: { order: string[]; origin: NonNullable<PanelState["metricOrigin"]>; selected?: boolean; onPress?: () => void },
): UiNode {
  const phase = runPhase(run)
  const tone = statusTone(run)
  const error = runError(run)
  return ui.row(
    {
      key: run.id,
      gap: 9,
      px: 10,
      py: 7,
      radius: 6,
      align: "center",
      fill: opts.selected ? "surface-selected" : "surface-1",
      border: opts.selected ? "accent" : "border-weak",
      borderWidth: 1,
      cursor: "pointer",
      role: "button",
      hover: "surface-hover",
      press: "surface-press",
      onPress: view.Handler(() => (opts.onPress ? opts.onPress() : openMetricRun(st, run.id, opts.origin, opts.order))),
    },
    [
      ui.box({ w: 3, h: 26, radius: 1, fill: phaseColor(phase, view.dark), shrink: true }),
      ui.col({ gap: 2, grow: 1, minW: 0 }, [
        ui.row({ align: "center", gap: 6 }, [
          ui.text(actionLabel(run.label) || "execução", { size: TYPE.meta, weight: "medium", grow: 1, truncate: true }),
          pill(statusLabel(run), { color: toneColor(tone) }),
          ui.text(formatClock(run.created), { size: 10, mono: true, color: "text-faint" }),
        ]),
        ui.row({ align: "center", gap: 5, wrap: true }, [
          ui.text(`${run.calls} ${run.calls === 1 ? "chamada" : "chamadas"}`, { size: 10, mono: true, color: "text-weak" }),
          ui.text("·", { size: 10, color: "text-faint" }),
          ui.text(formatMs(run.ms), { size: 10, mono: true, color: "text-weak" }),
          ui.text("·", { size: 10, color: "text-faint" }),
          ui.text(formatBytes(run.bytesOut), { size: 10, mono: true, color: "text-weak" }),
          error ? ui.text(`· ${error}`, { size: 10, mono: true, color: "status-danger", truncate: true }) : null,
        ]),
      ]),
      ui.text("abrir ›", { size: 10, mono: true, color: "text-faint" }),
    ],
  )
}

function inspector(view: View, ctx: WindowContext, st: PanelState, scoped: Run[], order: string[]): UiNode {
  const index = st.hoverPoint
  const run = index !== null && index >= 0 && index < scoped.length ? scoped[index] : undefined
  if (!run) {
    return ui.text("passe o ponteiro num ponto do gráfico", { size: 10, mono: true, color: "text-faint", px: 2 })
  }
  const phase = runPhase(run)
  const meta = `${formatClock(run.created)} · ${metricText(run, st.chartMetric)} · ${formatMs(run.ms)} · ${formatBytes(run.bytesOut)} · ${PHASE_LABEL[phase]} · ${statusLabel(run)}`
  return ui.frame({ fill: "surface-1", radius: 8, px: 10, py: 7, border: "border-weak", borderWidth: 1 }, [
    ui.row({ gap: 8, align: "center", wrap: true }, [
      ui.box({ w: 8, h: 8, radius: 4, fill: phaseColor(phase, view.dark), shrink: true }),
      ui.col({ gap: 1, grow: 1, minW: 120 }, [
        ui.text(`#${index! + 1} · ${actionLabel(run.label) || "execução"}`, { size: TYPE.meta, weight: "medium", truncate: true }),
        ui.text(meta, { size: 10, mono: true, color: "text-weak", truncate: true }),
      ]),
      button(view, "Abrir execução", () => openMetricRun(st, run.id, "chart", order), { variant: "primary" }),
      button(view, "Triagem", () => openTriage(ctx, st, run.id), { variant: "ghost" }),
    ]),
  ])
}

function chartLabels(runs: Run[]): string[] | undefined {
  const n = runs.length
  if (n === 0) return undefined
  const labels = new Array<string>(n).fill("")
  const step = Math.max(1, Math.ceil(n / 6))
  for (let i = 0; i < n; i += step) labels[i] = formatClock(runs[i].created).slice(0, 5)
  return labels
}

function analysisSection(view: View, ctx: WindowContext, st: PanelState, data: InspectResult, ordered: Run[]): UiNode {
  const scoped = filterRuns(ordered, st.metricFilter, st.metricScope)
  const matched = st.metricFilter ? ordered.filter((run) => filterRuns([run], st.metricFilter, "filter").length > 0).length : ordered.length
  const metric = st.chartMetric
  const chart = chartSeries(scoped, metric)
  const order = scoped.map((run) => run.id)
  const labels = chartLabels(scoped)
  const callRows = callBuckets(data.totals).map((row) => ({ ...row, label: CALL_BUCKET_LABELS[row.id] ?? row.label }))
  const outputRows = outputBuckets(ordered).map((row) => ({ ...row, label: OUTPUT_BUCKET_LABELS[row.id] ?? row.label }))
  const head = ui.row({ align: "center", gap: 8, wrap: true }, [
    ui.segmented({
      items: METRICS.map((item) => ({ id: item.id, label: item.label })),
      value: metric,
      onChange: view.Handler((event: UiEvent) => {
        const value = event.value as ChartMetric
        if (value) setChartMetric(st, value)
      }),
    }),
    st.metricFilter
      ? ui.segmented({
          items: [
            { id: "all", label: `Sessão inteira (${ordered.length})` },
            { id: "filter", label: `Só o recorte (${matched})` },
          ],
          value: st.metricScope,
          onChange: view.Handler((event: UiEvent) => {
            if (event.value === "all" || event.value === "filter") setMetricScope(st, event.value)
          }),
        })
      : null,
    ui.spacer(),
    st.metricFilter
      ? button(view, `recorte: ${filterLabel(st.metricFilter)} ✕`, () => clearMetricFilter(st), { variant: "ghost" })
      : null,
  ])
  const legend = ui.row({ align: "center", gap: 10, wrap: true }, [
    ...PHASE_LEGEND.map((phase) =>
      ui.row({ key: phase, align: "center", gap: 4 }, [
        ui.box({ w: 7, h: 7, radius: 2, fill: phaseColor(phase, view.dark) }),
        ui.text(PHASE_LABEL[phase], { size: 10, color: "text-faint" }),
      ]),
    ),
    ui.row({ align: "center", gap: 4 }, [
      ui.box({ w: 7, h: 2, fill: "status-warning" }),
      ui.text(`média móvel ${chart.window}`, { size: 10, color: "text-faint" }),
    ]),
  ])
  const chartNode =
    scoped.length === 0
      ? ui.text("nenhuma execução neste recorte", { size: TYPE.meta, color: "text-weak", pad: 16 })
      : ui.chart({
          kind: "line",
          height: 128,
          labels,
          series: [
            { name: metricLabel(metric).toLowerCase(), values: chart.values, color: "accent" },
            { name: `média móvel ${chart.window}`, values: chart.ma, color: "status-warning" },
          ],
          range: [0, Math.max(1, Math.ceil(chart.max))],
          hoveredIndex: st.hoverPoint ?? undefined,
          onHover: view.Handler((event: UiEvent) => {
            const raw = event.index as number | null | undefined
            if (typeof raw !== "number") return
            const next = Math.max(0, Math.min(scoped.length - 1, raw))
            if (st.hoverPoint !== next) setHoverPoint(st, next)
          }),
        })
  return ui.col({ gap: 12 }, [
    head,
    ui.col({ gap: 8, pad: 12, fill: "surface-2", border: "border-weak", borderWidth: 1, radius: 10 }, [
      ui.row({ align: "center", gap: 8, wrap: true }, [
        ui.text(`${metricLabel(metric).toUpperCase()} POR EXECUÇÃO`, { size: 10, mono: true, tracking: 1, color: "text-faint" }),
        ui.text(`· ${scoped.length} ${scoped.length === 1 ? "ponto" : "pontos"}`, { size: 10, mono: true, color: "text-faint" }),
        ui.spacer(),
        legend,
      ]),
      ui.frame({ fill: "surface-1", radius: 8, px: 8, py: 8, border: "border-weak", borderWidth: 1 }, [chartNode]),
      inspector(view, ctx, st, scoped, order),
    ]),
    ui.row({ gap: 10, align: "stretch", wrap: true }, [
      bucketPanel(view, st, "calls", "Chamadas por execução", callRows),
      bucketPanel(view, st, "output", "Saída por execução", outputRows),
    ]),
    phasePanel(view, st, scoped),
    ui.col({ gap: 8, pad: 12, fill: "surface-2", border: "border-weak", borderWidth: 1, radius: 10 }, [
      ui.row({ align: "center", gap: 6 }, [
        ui.text("EXECUÇÕES NO RECORTE", { size: 10, mono: true, tracking: 1, color: "text-faint", grow: 1 }),
        ui.text(`${scoped.length} de ${ordered.length}`, { size: 10, mono: true, color: "text-faint" }),
      ]),
      scoped.length === 0
        ? ui.text("nenhuma execução neste recorte", { size: TYPE.meta, color: "text-faint", pad: 8 })
        : ui.col({ gap: 4 }, scoped.map((run) => runRow(view, st, run, { order, origin: "list" }))),
    ]),
  ])
}

/* ---------- runs ---------- */

function chipRow(view: View, st: PanelState, chip: StatusChip): UiNode {
  const active = st.runsFilter === chip.id
  return ui.row(
    {
      key: chip.id,
      gap: 4,
      px: 9,
      py: 4,
      radius: 12,
      align: "center",
      fill: active ? "accent" : "surface-1",
      border: active ? "accent" : "border-weak",
      borderWidth: 1,
      cursor: "pointer",
      role: "button",
      hover: active ? "accent-hover" : "surface-hover",
      press: "surface-press",
      onPress: view.Handler(() => setRunsFilter(st, chip.id)),
    },
    [
      ui.text(`${chip.label} ${chip.count}`, { size: 10, mono: true, weight: active ? "semibold" : "medium", color: active ? "text-on-accent" : "text-weak" }),
    ],
  )
}

function runsSection(view: View, st: PanelState, ordered: Run[]): UiNode {
  const chips = statusChips(ordered)
  const list = ordered.filter((run) => matchesChip(run, st.runsFilter))
  const order = list.map((run) => run.id)
  return ui.col({ gap: 8 }, [
    ui.row({ gap: 5, wrap: true, align: "center" }, chips.map((chip) => chipRow(view, st, chip))),
    list.length === 0
      ? ui.text("nenhuma execução neste filtro", { size: TYPE.meta, color: "text-faint", pad: 8 })
      : ui.col(
          { gap: 4 },
          list.map((run) =>
            runRow(view, st, run, {
              order,
              origin: "list",
              selected: st.listSelected === run.id,
            }),
          ),
        ),
  ])
}

/* ---------- dossier ---------- */

function dossier(view: View, ctx: WindowContext, st: PanelState, data: InspectResult, ordered: Run[]): UiNode {
  const run = data.runs.find((item) => item.id === st.metricRun)
  if (!run) {
    return ui.col({ pad: 12, gap: 8 }, [
      ui.text("execução não encontrada", { size: TYPE.meta, color: "text-weak" }),
      button(view, "voltar para análise", () => closeMetricRun(st), { icon: "arrow-left" }),
    ])
  }
  const phase = runPhase(run)
  const similar = ordered.filter((item) => item.id !== run.id && (item.label === run.label || runPhase(item) === phase)).slice(-8)
  const similarOrder = similar.map((item) => item.id)
  return ui.col({ gap: 12 }, [
    ui.row({ align: "center", gap: 8 }, [
      button(view, "voltar para análise", () => closeMetricRun(st), { icon: "arrow-left", variant: "ghost" }),
      ui.spacer(),
      button(view, "Expandir em modal", () => openDetail(ctx, st.sessionId, run.id), { icon: "expand" }),
      button(view, "Triagem desta execução", () => openTriage(ctx, st, run.id), { icon: "speech-bubble" }),
    ]),
    ui.row({ align: "center", gap: 8, wrap: true }, [
      ui.box({ w: 3, h: 24, radius: 1, fill: phaseColor(phase, view.dark) }),
      ui.text(actionLabel(run.label) || "execução", { size: TYPE.title, weight: "semibold", truncate: true, grow: 1 }),
      statusPill(run),
      ui.text(formatClock(run.created), { size: TYPE.label, mono: true, color: "text-faint" }),
    ]),
    factsStrip(view, st, ctx, run),
    runPanes(view, st, ctx, run),
    ui.col({ gap: 8, pad: 12, fill: "surface-2", border: "border-weak", borderWidth: 1, radius: 10 }, [
      ui.row({ align: "center", gap: 6 }, [
        ui.text("EXECUÇÕES PARECIDAS", { size: 10, mono: true, tracking: 1, color: "text-faint", grow: 1 }),
        ui.text(`mesmo rótulo ou mesma fase · ${similar.length} de ${Math.max(0, ordered.length - 1)}`, { size: 10, mono: true, color: "text-faint" }),
      ]),
      similar.length === 0
        ? ui.text("nenhuma execução parecida", { size: TYPE.meta, color: "text-faint", pad: 6 })
        : ui.col({ gap: 4 }, similar.map((item) => runRow(view, st, item, { order: similarOrder, origin: "list" }))),
    ]),
  ])
}
