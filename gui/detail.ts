import ui from "@opencode/ui"
import { TYPE, PHASE_LABEL } from "./theme"
import { formatBytes, formatClock, formatMs } from "./lib/format"
import { statusId, statusLabel, statusTone } from "./lib/analysis"
import { actionLabel, runError, toolsOf, type Run } from "./lib/model"
import { runPhase } from "./lib/phase"
import { button, phaseColor, statusPill } from "./kit"
import { copy, openAnalysis, openMetrics, openRunList, openTriage, setPane, stateFor, stateVersion, type PanelState } from "./state"

export function openDetail(ctx: WindowContext, sessionId: string, runId: string): void {
  ctx.GetService("Dialog").Open("detail", { sessionId, runId })
}

type FactOpts = { color?: Color; onPress?: () => void; help?: string; compact?: boolean }

function factCell(view: View, title: string, value: string, opts: FactOpts = {}): UiNode {
  const clickable = Boolean(opts.onPress)
  const compact = Boolean(opts.compact)
  const body = [
    ui.row({ align: "center", gap: 3 }, [
      ui.text(title, { size: 10, mono: true, color: "text-faint", tracking: 1, truncate: true, grow: 1 }),
      clickable ? ui.text("↗", { size: 9, color: "text-faint" }) : null,
    ]),
    ui.text(value, { size: compact ? TYPE.label : TYPE.body, weight: "semibold", color: opts.color ?? "text-strong", truncate: true, tabular: true }),
  ]
  return ui.col(
    {
      grow: 1,
      minW: compact ? 54 : 86,
      gap: 2,
      px: compact ? 6 : 9,
      py: compact ? 5 : 7,
      fill: "surface-1",
      border: "border-weak",
      borderWidth: 1,
      radius: 6,
      ...(clickable
        ? {
            role: "button" as const,
            cursor: "pointer" as const,
            hover: "surface-hover",
            press: "surface-press",
            label: opts.help,
            help: opts.help,
            onPress: view.Handler(() => opts.onPress?.()),
          }
        : {}),
    },
    body,
  )
}

export function factsStrip(view: View, st: PanelState, ctx: WindowContext, run: Run, compact = false): UiNode {
  const phase = runPhase(run)
  const sid = statusId(run)
  const tone = statusTone(run)
  const statusColor = tone === "danger" ? "status-danger" : tone === "warning" ? "status-warning" : tone === "success" ? "status-success" : undefined
  const facts: UiNode[] = [
    ...(compact
      ? []
      : [
          factCell(view, "quando", formatClock(run.created), {
            onPress: () => openRunList(ctx, st, run.id),
            help: "abrir a lista de execuções com esta destacada",
          }),
        ]),
    factCell(view, "fase", PHASE_LABEL[phase], {
      color: phaseColor(phase, view.dark),
      compact,
      onPress: () => openAnalysis(ctx, st, { filter: { kind: "phase", id: phase }, scope: "filter" }),
      help: "recortar a análise por esta fase",
    }),
    factCell(view, "chamadas", String(run.calls), {
      compact,
      onPress: () => openAnalysis(ctx, st, { metric: "calls", focusId: run.id }),
      help: "abrir a análise de chamadas com esta execução destacada",
    }),
    factCell(view, "duração", formatMs(run.ms), {
      compact,
      onPress: () => openAnalysis(ctx, st, { metric: "ms", focusId: run.id }),
      help: "abrir a análise de duração com esta execução destacada",
    }),
    factCell(view, "saída", formatBytes(run.bytesOut), {
      compact,
      onPress: () => openAnalysis(ctx, st, { metric: "bytesOut", focusId: run.id }),
      help: "abrir a análise de saída com esta execução destacada",
    }),
    factCell(view, "status", statusLabel(run), {
      color: statusColor,
      compact,
      ...(sid !== "completed"
        ? {
            onPress: () => openAnalysis(ctx, st, { filter: { kind: "status", id: sid }, scope: "filter" }),
            help: "recortar a análise por este status",
          }
        : { help: "execução concluída sem alerta" }),
    }),
  ]
  return ui.row({ w: "full", gap: 6, align: "stretch", wrap: true }, facts)
}

function paneFrame(content: string, language: string, emptyLabel: string, error: boolean): UiNode {
  return ui.frame(
    {
      grow: 1,
      minH: 130,
      fill: "surface-1",
      border: "border-weak",
      borderWidth: 1,
      radius: 8,
      scrollY: true,
      px: 4,
      py: 4,
    },
    [
      content.trim()
        ? ui.code({ content, language, wrap: true })
        : ui.text(emptyLabel, { size: TYPE.meta, color: "text-faint", pad: 8 }),
    ],
  )
}

export function runPanes(view: View, st: PanelState, ctx: WindowContext, run: Run): UiNode {
  const error = runError(run)
  const active = st.pane
  const key = `${st.sessionId}:${run.id}:${active}`
  const content = active === "script" ? run.script : run.output
  return ui.col({ gap: 8, grow: 1, minH: 0 }, [
    error
      ? ui.frame({ fill: "status-danger-bg", radius: 8, px: 10, py: 8, border: "status-danger", borderWidth: 1 }, [
          ui.row({ gap: 8, align: "start" }, [
            ui.icon("warning", { size: 13, color: "status-danger" }),
            ui.col({ gap: 1, grow: 1, minW: 0 }, [
              ui.text("ERRO NA EXECUÇÃO", { size: 10, mono: true, tracking: 1, color: "status-danger" }),
              ui.text(error, { size: TYPE.meta, color: "status-danger", wrap: true }),
            ]),
          ]),
        ])
      : null,
    ui.row({ gap: 8, align: "center", wrap: true }, [
      ui.segmented({
        items: [
          { id: "script", label: "Script" },
          { id: "output", label: "Saída" },
        ],
        value: active,
        onChange: view.Handler((event: UiEvent) => {
          if (event.value === "script" || event.value === "output") setPane(st, event.value)
        }),
      }),
      ui.spacer(),
      button(view, st.copied === key ? "copiado" : `copiar ${active === "script" ? "script" : "saída"}`, () => copy(ctx, st, key, content), {
        icon: "copy",
        variant: "ghost",
      }),
    ]),
    active === "script"
      ? paneFrame(run.script, "typescript", "script não capturado", false)
      : paneFrame(run.output, "texto", "saída não capturada", Boolean(error)),
  ])
}

export function renderDetailDialog(
  view: View,
  ctx: WindowContext,
  sessionId?: string,
  runId?: string,
): UiNode | null {
  if (!sessionId || !runId) {
    return ui.col({ w: "full", h: "full", center: true, fill: "bg-base" }, [
      ui.text("nenhuma execução selecionada", { size: TYPE.body, color: "text-weak" }),
    ])
  }
  const st = stateFor(ctx, sessionId)
  return view.Memo("detail", stateVersion(view, st, [runId, st.data?.runs.length ?? 0]), () => {
    const run = st.data?.runs.find((item) => item.id === runId)
    if (!run) {
      return ui.col({ w: "full", h: "full", pad: 16, gap: 8, fill: "bg-base" }, [
        ui.row({ align: "center", gap: 8 }, [
          ui.text("execução não encontrada", { size: TYPE.title, weight: "semibold", grow: 1 }),
          ui.button({
            text: "Fechar",
            icon: "close",
            variant: "neutral",
            size: "small",
            onPress: view.Handler(() => ctx.GetService("Dialog").Close()),
          }),
        ]),
        ui.text("atualize o painel e tente de novo.", { size: TYPE.meta, color: "text-weak" }),
      ])
    }
    const phase = runPhase(run)
    return ui.col({ w: "full", h: "full", fill: "bg-base" }, [
      ui.col({ px: 14, pt: 12, pb: 10, gap: 6, border: "border-weak", borderWidth: 1 }, [
        ui.row({ align: "center", gap: 10, wrap: false }, [
          ui.box({ w: 3, h: 40, radius: 2, fill: phaseColor(phase, view.dark) }),
          ui.col({ gap: 3, grow: 1, minW: 0 }, [
            ui.row({ align: "center", gap: 6 }, [
              ui.text("DETALHE", { size: 10, weight: "semibold", mono: true, tracking: 2, color: "text-faint" }),
              ui.text("·", { size: 10, color: "text-faint" }),
              ui.text(PHASE_LABEL[phase].toUpperCase(), { size: 10, weight: "semibold", mono: true, tracking: 1, color: phaseColor(phase, view.dark) }),
            ]),
            ui.row({ align: "center", gap: 8, wrap: true }, [
              ui.text(actionLabel(run.label) || "execução", { size: TYPE.title, weight: "semibold", truncate: true, grow: 1 }),
              statusPill(run),
              ui.text(formatClock(run.created), { size: TYPE.label, mono: true, color: "text-faint" }),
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
      ui.col({ grow: 1, minH: 0, scrollY: true, pad: 14, gap: 10 }, [
        factsStrip(view, st, ctx, run),
        runPanes(view, st, ctx, run),
        ui.row({ gap: 8, align: "center", wrap: true }, [
          button(view, "Triagem desta execução", () => openTriage(ctx, st, run.id), { icon: "speech-bubble", variant: "primary" }),
          button(view, "Métricas da sessão", () => openMetrics(ctx, st), { icon: "window-analytics" }),
          button(view, "Ver execuções parecidas", () => openAnalysis(ctx, st, { filter: { kind: "phase", id: phase }, scope: "filter" }), {
            icon: "search",
          }),
          ui.spacer(),
          ui.text(toolsOf(run).join(", ") || "sem ferramenta", { size: 10, mono: true, color: "text-faint", truncate: true }),
        ]),
      ]),
    ])
  })
}
