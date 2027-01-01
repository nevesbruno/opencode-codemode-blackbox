import ui from "@opencode/ui"
import { TYPE, PHASE_LABEL, type RunPhase } from "./theme"
import {
  compactCount,
  formatAge,
  formatBytes,
  formatClock,
  formatCost,
  formatMs,
  formatPercent,
  formatTokens,
} from "./lib/format"
import { durationBars, errorAlert, homeStats, loopAlert, maxCallsRun, type ErrorAlert, type HomeStats, type LoopAlert } from "./lib/home"
import { actionLabel, runError, visibleRuns, type Filter, type Run } from "./lib/model"
import { runPhase } from "./lib/phase"
import { button, phaseColor, pill } from "./kit"
import {
  clearSelection,
  focusRun,
  load,
  openMetrics,
  openTriage,
  refresh,
  selectRun,
  setFilter,
  stateFor,
  stateVersion,
  toggleChildren,
  togglePause,
  type PanelState,
} from "./state"
import { factsStrip, openDetail, runPanes } from "./detail"

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "todas" },
  { id: "single", label: "1 chamada" },
  { id: "errors", label: "erros" },
]

const PHASES: RunPhase[] = ["discover", "edit", "verify", "error", "neutral"]

export function renderPanel(view: View, props: PanelProps, ctx: WindowContext): UiNode | null {
  const st = stateFor(ctx, props.sessionId)
  if (!st.started) {
    st.started = true
    load(ctx, st)
  }
  return view.Memo("blackbox", stateVersion(view, st, [props.width, props.height, props.placement]), () =>
    build(view, props, st, ctx),
  )
}

function build(view: View, props: PanelProps, st: PanelState, ctx: WindowContext): UiNode {
  const runs = visibleRuns(st.data?.runs, st.filter)
  const allRuns = st.data?.runs ?? []
  const selected = st.selected ? (st.data?.runs?.find((run) => run.id === st.selected) ?? null) : null
  const expanded = st.expanded ? (st.data?.runs?.find((run) => run.id === st.expanded) ?? null) : null
  const wide = props.width >= 840
  return ui.col({ w: "full", h: "full", fill: "bg-base" }, [
    header(view, st, ctx),
    wide
      ? ui.col({ grow: 1, minH: 0 }, [
          dashboard(view, st, allRuns, true),
          ui.row({ grow: 1, minH: 0 }, [
            ui.col({ w: 340, minW: 280, h: "full", border: "border-weak", borderWidth: 1 }, [
              tapeHeading(view, st, runs.length, allRuns.length),
              filterBar(view, st, ctx),
              list(view, st, ctx, runs, true),
            ]),
            ui.col({ grow: 1, minW: 0, h: "full", border: "border-weak", borderWidth: 1 }, [
              selected ? detailCard(view, st, ctx, selected, true) : emptyDetail(),
            ]),
          ]),
        ])
      : ui.col({ grow: 1, minH: 0 }, [
          dashboard(view, st, allRuns, false),
          tapeHeading(view, st, runs.length, allRuns.length),
          filterBar(view, st, ctx),
          list(view, st, ctx, runs, false, expanded),
        ]),
    st.childrenOpen ? children(view, st) : null,
    footer(view, st, ctx),
  ])
}

function header(view: View, st: PanelState, _ctx: WindowContext): UiNode {
  const data = st.data
  const session = data?.session
  const totals = data?.totals
  const live = st.error ? "erro" : st.loading ? "sincronizando" : st.paused ? "pausado" : "ao vivo"
  const dotColor: Color = st.error ? "status-danger" : st.paused ? "text-faint" : st.loading ? "status-warning" : "status-success"
  return ui.col({ px: 12, pt: 10, pb: 8, gap: 5, border: "border-weak", borderWidth: 1 }, [
    ui.row({ align: "center", gap: 8 }, [
      ui.text("BLACKBOX", { size: 11, weight: "semibold", mono: true, tracking: 2, color: "text-weak" }),
      ui.row({ gap: 5, align: "center" }, [
        ui.box({ w: 6, h: 6, radius: 3, fill: dotColor }),
        ui.text(live, { size: 10, mono: true, color: "text-faint" }),
      ]),
      st.loading ? pill("sincronizando", { color: "status-warning", fill: "status-warning-bg" }) : null,
      st.paused ? pill("pausado", { fill: "surface-2" }) : null,
      ui.spacer(),
    ]),
    ui.row({ align: "center", gap: 6, wrap: true }, [
      ui.text(session?.title ?? "Blackbox", {
        size: TYPE.title,
        weight: "medium",
        truncate: true,
        grow: 1,
      }),
      session ? pill(session.agent, { mono: true }) : null,
      session?.busy ? pill("ocupada", { color: "status-warning", fill: "status-warning-bg" }) : null,
    ]),
    totals
      ? ui.text(
          `${compactCount(totals.execs)} exec · ${compactCount(totals.calls)} chamadas · ${formatMs(totals.ms)} · ${formatBytes(totals.bytesOut)} · ${formatCost(session?.cost ?? 0)} · ${formatTokens((session?.tokensInput ?? 0) + (session?.tokensOutput ?? 0))} tokens`,
          { size: 11, color: "text-weak", mono: true, truncate: true },
        )
      : st.error
        ? null
        : ui.text("sem dados carregados ainda", { size: 11, color: "text-faint", mono: true }),
    st.error
      ? ui.frame({ fill: "status-danger-bg", radius: 4, px: 8, py: 5, border: "status-danger", borderWidth: 1 }, [
          ui.row({ gap: 6, align: "center" }, [
            ui.icon("warning", { size: 12, color: "status-danger" }),
            ui.text(st.error, { size: TYPE.label, color: "status-danger", grow: 1, wrap: true }),
            button(view, "tentar de novo", () => refresh(_ctx, st), { variant: "ghost", size: "small" }),
          ]),
        ])
      : null,
  ])
}

function dashboard(view: View, st: PanelState, runs: Run[], wide: boolean): UiNode | null {
  const data = st.data
  if (!data) {
    if (st.loading) return skeleton()
    return null
  }
  const stats = homeStats(data.totals, runs)
  const alert = loopAlert(runs)
  const error = errorAlert(runs)
  const errorCount = Math.max(stats.errors, error ? 1 : 0)
  return ui.col({ px: 12, pt: 10, gap: 8 }, [
    kpis(view, st, stats, runs, wide),
    errorCount > 0 ? errorBanner(view, st, error, errorCount, wide) : null,
    alert ? loopBanner(view, st, alert, wide) : stats.loops > 0 ? loopSummaryBanner(stats.loops) : null,
    durationChart(view, st, runs, wide),
  ])
}

function skeleton(): UiNode {
  const box = () => ui.box({ grow: 1, minW: 0, h: 74, radius: 8, fill: "surface-2" })
  return ui.col({ px: 12, pt: 10, gap: 8 }, [
    ui.row({ gap: 8 }, [box(), box()]),
    ui.row({ gap: 8 }, [box(), box()]),
    ui.box({ w: "full", h: 90, radius: 8, fill: "surface-2" }),
  ])
}

function kpiCard(
  view: View,
  title: string,
  value: string,
  unit: string | null,
  sub: string,
  color?: Color,
  onPress?: () => void,
  help?: string,
): UiNode {
  return ui.col(
    {
      grow: 1,
      minW: 0,
      gap: 2,
      pad: 10,
      fill: "surface-1",
      border: "border-weak",
      borderWidth: 1,
      radius: 8,
      hover: onPress ? "surface-hover" : undefined,
      press: onPress ? "surface-press" : undefined,
      cursor: onPress ? "pointer" : undefined,
      help,
      onPress: onPress ? view.Handler(() => onPress()) : undefined,
    },
    [
      ui.text(title, { size: 10, mono: true, color: "text-faint", tracking: 1, truncate: true }),
      ui.row({ gap: 5, align: "center" }, [
        ui.text(value, { size: 26, weight: "semibold", color, tabular: true }),
        unit ? ui.text(unit, { size: 12, color: "text-weak", truncate: true, grow: 1 }) : null,
      ]),
      ui.text(sub, { size: 10, mono: true, color: "text-faint", truncate: true }),
    ],
  )
}

function kpis(view: View, st: PanelState, stats: HomeStats, runs: Run[], wide: boolean): UiNode {
  const maxRunId = maxCallsRun(runs, stats.maxCalls)
  return ui.col({ gap: 8 }, [
    ui.row({ gap: 8, align: "stretch" }, [
      kpiCard(
        view,
        "EXECUÇÕES",
        compactCount(stats.execs),
        `· ${compactCount(stats.single)} únicas`,
        `${formatPercent(stats.singleShare)} em 1 chamada`,
      ),
      kpiCard(
        view,
        "ERROS",
        compactCount(stats.errors),
        `de ${compactCount(stats.execs)}`,
        `${compactCount(stats.loops)} loops · ${compactCount(stats.truncs)} trunc`,
        stats.errors > 0 ? "status-danger" : undefined,
      ),
    ]),
    ui.row({ gap: 8, align: "stretch" }, [
      kpiCard(
        view,
        "MEDIANA",
        Number.isInteger(stats.medianCalls) ? compactCount(stats.medianCalls) : stats.medianCalls.toFixed(1).replace(".", ","),
        "chamadas/exec",
        "mediana de comandos por execução",
      ),
      kpiCard(
        view,
        "MÁX CHAMADAS",
        compactCount(stats.maxCalls),
        "chamadas",
        "execução com mais chamadas",
        undefined,
        maxRunId ? () => focusRun(st, maxRunId, wide) : undefined,
        maxRunId ? "abrir a execução com mais chamadas" : undefined,
      ),
    ]),
  ])
}

function errorBanner(view: View, st: PanelState, alert: ErrorAlert | null, count: number, wide: boolean): UiNode {
  const plural = count === 1 ? "erro" : "erros"
  const text = alert ? `${compactCount(count)} ${plural} na sessão · ${alert.label}` : `${compactCount(count)} ${plural} na sessão`
  return ui.frame(
    { fill: "status-danger-bg", border: "status-danger", borderWidth: 1, radius: 8, px: 10, py: 8 },
    [
      ui.row({ gap: 8, align: "center" }, [
        ui.text(text, {
          size: TYPE.label,
          color: "status-danger",
          grow: 1,
          truncate: true,
          help: alert?.message ?? text,
        }),
        alert ? button(view, "ver execução", () => focusRun(st, alert.runId, wide), { variant: "ghost", size: "small" }) : null,
      ]),
    ],
  )
}

function loopSummaryBanner(count: number): UiNode {
  const plural = count === 1 ? "loop" : "loops"
  return ui.frame(
    { fill: "status-danger-bg", border: "status-danger", borderWidth: 1, radius: 8, px: 10, py: 8 },
    [ui.text(`${compactCount(count)} ${plural} na sessão`, { size: TYPE.label, color: "status-danger", truncate: true })],
  )
}

function loopBanner(view: View, st: PanelState, alert: LoopAlert, wide: boolean): UiNode {
  const plural = alert.count === 1 ? "loop" : "loops"
  return ui.frame(
    { fill: "status-danger-bg", border: "status-danger", borderWidth: 1, radius: 8, px: 10, py: 8 },
    [
      ui.row({ gap: 8, align: "center" }, [
        ui.text(`${compactCount(alert.count)} ${plural} em ${alert.label}`, {
          size: TYPE.label,
          color: "status-danger",
          grow: 1,
          truncate: true,
          help: alert.label,
        }),
        button(view, "ver execução", () => focusRun(st, alert.runId, wide), { variant: "ghost", size: "small" }),
      ]),
    ],
  )
}

function durationChart(view: View, st: PanelState, runs: Run[], wide: boolean): UiNode {
  const bars = durationBars(runs)
  const gap = bars.length > 40 ? 1 : 2
  return ui.col(
    { gap: 6, pad: 10, fill: "surface-1", border: "border-weak", borderWidth: 1, radius: 8 },
    [
      ui.row({ align: "center", gap: 6 }, [
        ui.text("DURAÇÃO POR EXECUÇÃO", {
          size: 10,
          mono: true,
          color: "text-faint",
          tracking: 1,
          grow: 1,
          truncate: true,
        }),
        ui.text("cronológico", { size: 10, mono: true, color: "text-faint" }),
      ]),
      bars.length === 0
        ? ui.text("sem execuções ainda", { size: TYPE.label, color: "text-weak" })
        : ui.row(
            { h: 54, gap, align: "end", w: "full" },
            bars.map((bar) =>
              ui.box({
                key: bar.id,
                grow: 1,
                minW: 1,
                h: `${bar.height}%`,
                fill: phaseColor(bar.phase, view.dark),
                corners: [2, 2, 0, 0],
                help: bar.help,
                role: "button",
                label: `abrir ${bar.label}`,
                onPress: view.Handler(() => focusRun(st, bar.id, wide)),
              }),
            ),
          ),
      ui.row(
        { gap: 10, align: "center", wrap: true },
        PHASES.map((phase) =>
          ui.row({ key: phase, gap: 3, align: "center" }, [
            ui.box({ w: 6, h: 6, radius: 2, fill: phaseColor(phase, view.dark) }),
            ui.text(PHASE_LABEL[phase], { size: 10, mono: true, color: "text-faint" }),
          ]),
        ),
      ),
    ],
  )
}

function tapeHeading(_view: View, st: PanelState, shown: number, total: number): UiNode {
  const count = st.filter === "all" ? `${compactCount(total)} execuções` : `${compactCount(shown)} de ${compactCount(total)}`
  return ui.row({ px: 12, pt: 10, pb: 4, align: "center", gap: 8 }, [
    ui.text("FITA RECENTE", { size: 10, mono: true, color: "text-faint", tracking: 1, grow: 1 }),
    ui.text(count, { size: 10, mono: true, color: "text-faint" }),
  ])
}

function filterBar(view: View, st: PanelState, ctx: WindowContext): UiNode {
  return ui.row({ px: 12, pb: 6, gap: 6, align: "center", wrap: true }, [
    ui.segmented({
      items: FILTERS.map((filter) => ({ id: filter.id, label: filter.label })),
      value: st.filter,
      grow: 1,
      onChange: view.Handler((event: UiEvent) => {
        if (event.value) setFilter(ctx, st, event.value as Filter)
      }),
    }),
    button(view, st.paused ? "retomar" : "pausar", () => togglePause(ctx, st), { variant: "ghost", size: "small" }),
    button(view, "atualizar", () => refresh(ctx, st), { icon: "refresh", variant: "ghost", size: "small" }),
    button(view, "métricas", () => openMetrics(ctx, st), { icon: "window-analytics", variant: "ghost", size: "small" }),
  ])
}

function list(view: View, st: PanelState, ctx: WindowContext, runs: Run[], wide: boolean, expanded?: Run | null): UiNode {
  if (runs.length === 0) return emptyList(st)
  const items: Array<{ kind: "run" | "detail"; run: Run }> = []
  for (const run of runs) {
    items.push({ kind: "run", run })
    if (!wide && expanded && expanded.id === run.id) items.push({ kind: "detail", run })
  }
  const scrollIndex = st.scrollToId
    ? items.findIndex((item) => item.kind === "run" && item.run.id === st.scrollToId)
    : -1
  return ui.virtualList({
    grow: 1,
    minH: 0,
    count: items.length,
    estimatedRowHeight: 52,
    version: stateVersion(view, st, [runs.length, items.length]),
    rowKey: (index) => (items[index].kind === "run" ? items[index].run.id : `${items[index].run.id}:detail`),
    scrollToIndex: scrollIndex >= 0 ? scrollIndex : undefined,
    scrollY: true,
    gap: 0,
    onScroll: view.Handler(() => {
      if (st.scrollToId) {
        st.scrollToId = null
        st.changed.Fire()
      }
    }),
    renderRow: (index) => {
      const item = items[index]
      return item.kind === "detail"
        ? detailCard(view, st, ctx, item.run, false)
        : runRow(view, st, ctx, item.run, wide)
    },
  })
}

function emptyList(st: PanelState): UiNode {
  const text = !st.data
    ? st.loading
      ? "carregando execuções"
      : st.error
        ? "painel sem dados"
        : "carregando execuções"
    : st.data.totals.execs === 0
      ? "esta sessão não usou o code mode"
      : st.filter !== "all"
        ? "nenhum execute com esse filtro"
        : "nada gravado ainda"
  return ui.col({ pad: 16, gap: 4, center: true }, [
    ui.text(text, { size: TYPE.meta, color: "text-weak", textAlign: "center" }),
    !st.data && st.loading ? ui.text("sincronizando a sessão...", { size: TYPE.label, color: "text-faint" }) : null,
  ])
}

function runRow(view: View, st: PanelState, ctx: WindowContext, run: Run, wide: boolean): UiNode {
  const selected = wide ? st.selected === run.id : st.expanded === run.id
  const phase = runPhase(run)
  const error = runError(run)
  return ui.row(
    {
      key: run.id,
      gap: 8,
      px: 10,
      py: 7,
      align: "center",
      fill: selected ? "surface-selected" : "bg-base",
      hover: "surface-hover",
      press: "surface-press",
      role: "listitem",
      onPress: view.Handler(() => selectRun(ctx, st, run.id, wide)),
    },
    [
      ui.box({ w: 2, h: 30, radius: 1, fill: phaseColor(phase, view.dark) }),
      ui.col({ grow: 1, minW: 0, gap: 2 }, [
        ui.row({ gap: 6, align: "center" }, [
          ui.text(actionLabel(run.label) || "execução", {
            size: TYPE.body,
            weight: "medium",
            truncate: true,
            grow: 1,
          }),
          ui.text(formatClock(run.created), { size: TYPE.label, mono: true, color: "text-faint" }),
        ]),
        ui.row({ gap: 5, align: "center", wrap: true }, [
          ui.text(`${compactCount(run.calls)} ${run.calls === 1 ? "chamada" : "chamadas"}`, {
            size: TYPE.meta,
            color: "text-weak",
          }),
          ui.text("·", { size: TYPE.meta, color: "text-faint" }),
          ui.text(formatMs(run.ms), { size: TYPE.meta, color: "text-weak", mono: true }),
          ui.text("·", { size: TYPE.meta, color: "text-faint" }),
          ui.text(formatBytes(run.bytesOut), { size: TYPE.meta, color: "text-weak", mono: true }),
          run.parallel ? pill("paralelo", { fill: "status-warning-bg", color: "status-warning" }) : null,
          run.loops > 0 ? pill("loop") : null,
          run.gate ? pill("gate", { color: "status-success" }) : null,
          run.trunc ? pill("trunc", { color: "status-warning" }) : null,
        ]),
        error ? ui.text(error, { size: TYPE.label, color: "status-danger", truncate: true }) : null,
      ]),
    ],
  )
}

function emptyDetail(): UiNode {
  return ui.col({ w: "full", h: "full", center: true, gap: 4, pad: 16 }, [
    ui.text("selecione uma execução", { size: TYPE.meta, color: "text-weak" }),
    ui.text("o detalhe aparece aqui", { size: TYPE.label, color: "text-faint" }),
  ])
}

function detailCard(view: View, st: PanelState, ctx: WindowContext, run: Run, wide: boolean): UiNode {
  const phase = runPhase(run)
  return ui.col(
    {
      grow: wide ? 1 : undefined,
      minH: 0,
      gap: 8,
      pad: 10,
      m: wide ? 0 : 8,
      radius: 8,
      fill: "surface-1",
      border: "accent",
      borderWidth: 1,
    },
    [
      ui.row({ align: "center", gap: 6 }, [
        ui.box({ w: 3, h: 20, radius: 1, fill: phaseColor(phase, view.dark) }),
        ui.text(actionLabel(run.label) || "execução", {
          size: TYPE.title,
          weight: "semibold",
          truncate: true,
          grow: 1,
        }),
        pill(run.status, { color: run.status === "error" ? "status-danger" : "text-weak" }),
        ui.text(formatClock(run.created), { size: TYPE.label, mono: true, color: "text-faint" }),
        button(view, "fechar", () => clearSelection(st, wide), { icon: "close", variant: "ghost" }),
      ]),
      factsStrip(view, st, ctx, run, true),
      runPanes(view, st, ctx, run),
      ui.row({ gap: 6, align: "center", wrap: true }, [
        button(view, "expandir", () => openDetail(ctx, st.sessionId, run.id), { icon: "expand", variant: "ghost" }),
        button(view, "métricas", () => openMetrics(ctx, st), { icon: "window-analytics" }),
        button(view, "triagem", () => openTriage(ctx, st, run.id), { icon: "speech-bubble" }),
        ui.spacer(),
        triageBubble(view, st, ctx, run),
      ]),
    ],
  )
}

function triageBubble(view: View, st: PanelState, ctx: WindowContext, run: Run): UiNode {
  const count = st.triage.runId === run.id ? st.triage.history.length : 0
  return ui.box(
    {
      w: 44,
      h: 44,
      radius: 22,
      fill: "accent",
      hover: "accent-hover",
      press: "accent-subtle",
      center: true,
      shrink: true,
      label: "abrir triagem da execução",
      role: "button",
      onPress: view.Handler(() => openTriage(ctx, st, run.id)),
    },
    [
      ui.icon("speech-bubble", { size: 18, color: "text-on-accent" }),
      count > 0
        ? ui.box(
            { pin: { right: 1, top: 1 }, px: 4, h: 16, radius: 8, fill: "status-danger", center: true },
            [ui.text(String(count), { size: 10, color: "text-on-accent", weight: "semibold" })],
          )
        : null,
    ],
  )
}

function children(view: View, st: PanelState): UiNode {
  const items = st.data?.children ?? []
  return ui.col({ border: "border-weak", borderWidth: 1, maxH: 180, scrollY: true }, [
    ui.row({ px: 10, py: 6, align: "center", gap: 6 }, [
      ui.icon("chevron-down", { size: 12, color: "text-faint" }),
      ui.text("subagentes diretos", { size: TYPE.label, color: "text-weaker", weight: "medium", grow: 1 }),
      ui.text(`${compactCount(items.length)}`, { size: TYPE.label, color: "text-faint", mono: true }),
      button(view, "fechar", () => toggleChildren(st), { variant: "ghost" }),
    ]),
    items.length === 0
      ? ui.text("nenhum subagente nesta sessão", { size: TYPE.meta, color: "text-weak", pad: 10 })
      : null,
    ...items.map((child) =>
      ui.col({ key: child.id, px: 10, py: 5, gap: 1, border: "border-weak", borderWidth: 1 }, [
        ui.row({ gap: 6, align: "center" }, [
          ui.text(child.title, { size: TYPE.meta, weight: "medium", truncate: true, grow: 1 }),
          pill(child.agent, { mono: true }),
        ]),
        ui.text(
          `${compactCount(child.execs)} execuções · ${compactCount(child.single)} com 1 chamada · ${compactCount(child.errors)} erros · ${formatBytes(child.bytesOut)}`,
          { size: TYPE.label, color: "text-weak", truncate: true },
        ),
      ]),
    ),
  ])
}

function footer(view: View, st: PanelState, ctx: WindowContext): UiNode {
  const totals = st.data?.totals
  const now = Date.now()
  return ui.row({ h: 26, px: 12, align: "center", gap: 8, border: "border-weak", borderWidth: 1 }, [
    ui.text(
      totals
        ? `${compactCount(totals.single)} únicas · ${compactCount(totals.parallel)} paralelas · ${compactCount(totals.gates)} gates`
        : st.loading
          ? "sincronizando..."
          : st.error
            ? "erro de leitura"
            : "sem dados",
      { size: TYPE.label, color: "text-weak", mono: true, truncate: true, grow: 1 },
    ),
    st.updated
      ? ui.text(`há ${formatAge(st.updated, now)}`, { size: TYPE.label, color: "text-faint", mono: true })
      : null,
    ui.button({
      text: `${st.childrenOpen ? "ocultar" : "subagentes"} ${compactCount(st.data?.children.length ?? 0)}`,
      size: "small",
      variant: "ghost",
      onPress: view.Handler(() => toggleChildren(st)),
    }),
  ])
}
