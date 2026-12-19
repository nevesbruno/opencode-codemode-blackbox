import ui from "@opencode/ui"
import { TYPE } from "./theme"
import { compactCount, formatAge, formatBytes, formatClock, formatCost, formatMs, formatTokens } from "./lib/format"
import { actionLabel, runError, visibleRuns, type Filter, type Run } from "./lib/model"
import { runPhase } from "./lib/phase"
import { button, phaseColor, pill } from "./kit"
import {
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
import { renderTape } from "./tape"

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "tudo" },
  { id: "single", label: "1 chamada" },
  { id: "errors", label: "erros" },
]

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
  const runs = st.data ? visibleRuns(st.data.runs, st.filter) : []
  const selected = st.selected ? (st.data?.runs.find((run) => run.id === st.selected) ?? null) : null
  const expanded = st.expanded ? (st.data?.runs.find((run) => run.id === st.expanded) ?? null) : null
  const wide = props.width >= 840
  return ui.col({ w: "full", h: "full", fill: "bg-base" }, [
    header(view, st, ctx),
    renderTape(view, st.data?.runs ?? []),
    wide
      ? ui.row({ grow: 1, minH: 0 }, [
          ui.col({ w: 320, minW: 260, h: "full", border: "border-weak", borderWidth: 1 }, [list(view, st, ctx, runs, true)]),
          ui.col({ grow: 1, minW: 0, h: "full" }, [
            selected ? detail(view, st, ctx, selected, true) : emptyDetail(),
          ]),
        ])
      : ui.col({ grow: 1, minH: 0 }, [
          list(view, st, ctx, runs, false),
          expanded ? ui.col({ maxH: 320, border: "border-weak", borderWidth: 1 }, [detail(view, st, ctx, expanded, false)]) : null,
        ]),
    st.childrenOpen ? children(view, st) : null,
    footer(view, st, ctx),
  ])
}

function header(view: View, st: PanelState, ctx: WindowContext): UiNode {
  const data = st.data
  const session = data?.session
  const totals = data?.totals
  return ui.col({ px: 12, pt: 8, pb: 6, gap: 4, border: "border-weak", borderWidth: 1 }, [
    ui.row({ align: "center", gap: 8 }, [
      ui.text("BLACKBOX", { size: TYPE.meta, weight: "semibold", mono: true, tracking: 2 }),
      statePill(st),
      ui.spacer(),
      ui.text(st.loading ? "sincronizando" : st.paused ? "pausado" : "2 s", {
        size: 10,
        color: "text-faint",
        mono: true,
      }),
    ]),
    ui.row({ align: "center", gap: 6, wrap: true }, [
      ui.text(session?.title ?? "Blackbox", {
        size: TYPE.secondary,
        weight: "medium",
        truncate: true,
        grow: 1,
      }),
      session ? pill(session.agent, { mono: true }) : null,
      session?.busy ? pill("ocupada", { color: "status-warning", fill: "status-warning-bg" }) : null,
    ]),
    totals
      ? ui.text(
          `${compactCount(totals.execs)} exec · ${compactCount(totals.calls)} chamadas · ${compactCount(totals.errors)} erros · ${formatMs(totals.ms)} · ${formatCost(session?.cost ?? 0)} · ${formatTokens((session?.tokensInput ?? 0) + (session?.tokensOutput ?? 0))} tokens`,
          { size: TYPE.label, color: "text-weak", mono: true, truncate: true },
        )
      : null,
    ui.row({ gap: 6, align: "center", wrap: true }, [
      ui.segmented({
        items: FILTERS.map((filter) => ({ id: filter.id, label: filter.label })),
        value: st.filter,
        grow: 1,
        onChange: view.Handler((event: UiEvent) => {
          if (event.value) setFilter(ctx, st, event.value as Filter)
        }),
      }),
      button(view, st.paused ? "retomar" : "pausar", () => togglePause(ctx, st), { variant: "ghost" }),
      button(view, "atualizar", () => refresh(ctx, st), { icon: "refresh", variant: "ghost" }),
      button(view, "métricas", () => openMetrics(ctx, st), { icon: "window-analytics", variant: "ghost" }),
    ]),
    st.error
      ? ui.frame({ fill: "status-danger-bg", radius: 4, px: 8, py: 5, border: "status-danger", borderWidth: 1 }, [
          ui.row({ gap: 6, align: "center" }, [
            ui.icon("warning", { size: 12, color: "status-danger" }),
            ui.text(st.error, { size: TYPE.label, color: "status-danger", grow: 1, wrap: true }),
            button(view, "tentar", () => refresh(ctx, st), { variant: "ghost", size: "small" }),
          ]),
        ])
      : null,
  ])
}

function statePill(st: PanelState): UiNode {
  if (st.paused) return pill("pausado")
  if (st.error) return pill("erro", { color: "status-danger", fill: "status-danger-bg" })
  if (!st.data) return pill("conectando")
  return st.data.session.busy
    ? pill("ao vivo", { color: "status-warning", fill: "status-warning-bg" })
    : pill("ocioso")
}

function list(view: View, st: PanelState, ctx: WindowContext, runs: Run[], wide: boolean): UiNode {
  return ui.col({ grow: 1, minH: 0, h: wide ? "full" : undefined, scrollY: true }, [
    runs.length === 0 ? emptyList(st) : null,
    ...runs.map((run) => runRow(view, st, ctx, run, wide)),
  ])
}

function emptyList(st: PanelState): UiNode {
  const text = !st.data
    ? st.error
      ? "painel sem dados"
      : "carregando execuções"
    : st.data.totals.execs === 0
      ? "esta sessão não usou o code mode"
      : st.filter !== "all"
        ? "nenhum execute com esse filtro"
        : "nada gravado ainda"
  return ui.col({ pad: 16, gap: 4, center: true }, [
    ui.text(text, { size: TYPE.meta, color: "text-weak", textAlign: "center" }),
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
  ])
}

function detail(view: View, st: PanelState, ctx: WindowContext, run: Run, wide: boolean): UiNode {
  const phase = runPhase(run)
  return ui.col({ grow: 1, minH: 0, gap: 8, pad: 10 }, [
    ui.row({ align: "center", gap: 6 }, [
      ui.box({ w: 3, h: 20, radius: 1, fill: phaseColor(phase, view.dark) }),
      ui.text(actionLabel(run.label) || "execução", {
        size: TYPE.title,
        weight: "semibold",
        truncate: true,
        grow: 1,
      }),
      run.gate ? pill("gate", { color: "status-success" }) : null,
      button(view, "janela", () => openDetail(ctx, st.sessionId, run.id), { icon: "expand", variant: "ghost" }),
    ]),
    factsStrip(view, run),
    ui.row({ gap: 6, align: "center", wrap: true }, [
      button(view, "métricas", () => openMetrics(ctx, st), { icon: "window-analytics" }),
      button(view, "triagem", () => openTriage(ctx, st, run.id), { icon: "speech-bubble" }),
      ui.spacer(),
      triageBubble(view, st, ctx, run),
    ]),
    runPanes(view, st, ctx, run),
  ])
}

function triageBubble(view: View, st: PanelState, ctx: WindowContext, run: Run): UiNode {
  const count = st.triage.runId === run.id ? st.triage.history.length : 0
  return ui.box(
    {
      w: 52,
      h: 52,
      radius: 26,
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
      ui.icon("speech-bubble", { size: 20, color: "text-on-accent" }),
      count > 0
        ? ui.box(
            { pin: { right: 2, top: 2 }, px: 4, h: 16, radius: 8, fill: "status-danger", center: true },
            [ui.text(String(count), { size: 10, color: "text-on-accent", weight: "semibold" })],
          )
        : null,
    ],
  )
}

function children(view: View, st: PanelState): UiNode {
  const items = st.data?.children ?? []
  return ui.col({ border: "border-weak", borderWidth: 1, maxH: 180, scrollY: true }, [
    ui.row({ px: 10, py: 6, align: "center" }, [
      ui.text("subagentes diretos", { size: TYPE.label, color: "text-weaker", weight: "medium", grow: 1 }),
      button(view, "fechar", () => toggleChildren(st), { variant: "ghost" }),
    ]),
    items.length === 0
      ? ui.text("nenhum subagente nesta sessão", { size: TYPE.meta, color: "text-weak", pad: 10 })
      : null,
    ...items.map((child) =>
      ui.col({ key: child.id, px: 10, py: 5, gap: 1 }, [
        ui.text(child.title, { size: TYPE.meta, weight: "medium", truncate: true }),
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
      totals ? `${compactCount(totals.single)} únicas · ${compactCount(totals.parallel)} paralelas · ${compactCount(totals.gates)} gates` : "sem dados",
      { size: TYPE.label, color: "text-weak", mono: true, truncate: true, grow: 1 },
    ),
    st.updated
      ? ui.text(`há ${formatAge(st.updated, now)}`, { size: TYPE.label, color: "text-faint", mono: true })
      : null,
    ui.button({
      text: `subagentes ${compactCount(st.data?.children.length ?? 0)}`,
      size: "small",
      variant: "ghost",
      onPress: view.Handler(() => toggleChildren(st)),
    }),
  ])
}
