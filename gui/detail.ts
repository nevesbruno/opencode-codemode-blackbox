import ui from "@opencode/ui"
import { TYPE, PHASE_LABEL } from "./theme"
import { compactCount, formatBytes, formatClock, formatMs } from "./lib/format"
import { actionLabel, runError, toolsOf, type Run } from "./lib/model"
import { runPhase } from "./lib/phase"
import { button, phaseColor, pill } from "./kit"
import { copy, openMetrics, openTriage, setPane, stateFor, stateVersion, type PanelState } from "./state"

export function openDetail(ctx: WindowContext, sessionId: string, runId: string): void {
  ctx.GetService("Dialog").Open("detail", { sessionId, runId })
}

export function factsStrip(_view: View, run: Run): UiNode {
  const facts: [string, string][] = [
    ["chamadas", compactCount(run.calls)],
    ["duração", formatMs(run.ms)],
    ["saída", formatBytes(run.bytesOut)],
    ["fase", PHASE_LABEL[runPhase(run)]],
    ["loop", compactCount(run.loops)],
    ["portão", run.gate ? "sim" : "não"],
  ]
  return ui.row(
    { w: "full", align: "center", px: 8, py: 6, gap: 4, fill: "surface-1", radius: 4, wrap: true },
    facts.map(([title, value]) =>
      ui.col({ grow: 1, minW: 72, gap: 1 }, [
        ui.text(title, { size: 10, color: "text-faint" }),
        ui.text(value, { size: TYPE.label, weight: "medium", truncate: true }),
      ]),
    ),
  )
}

function paneBlock(
  view: View,
  st: PanelState,
  ctx: WindowContext,
  title: "script" | "saída",
  content: string,
  language: string,
): UiNode {
  const key = `${st.sessionId}:${st.metricRun ?? st.expanded ?? st.selected ?? "run"}:${title}`
  return ui.col({ gap: 4, grow: 1, minH: 0 }, [
    ui.row({ align: "center", gap: 6 }, [
      ui.text(title, { size: TYPE.label, color: "text-weaker", weight: "medium", grow: 1 }),
      button(view, st.copied === key ? "copiado" : "copiar", () => copy(ctx, st, key, content), {
        icon: "copy",
        variant: "ghost",
      }),
    ]),
    ui.frame(
      { grow: 1, minH: 120, fill: "surface-1", border: "border-weak", borderWidth: 1, radius: 4, scrollY: true },
      [content.trim() ? ui.code({ content, language, wrap: true }) : ui.text("vazio", { size: TYPE.meta, color: "text-faint", pad: 8 })],
    ),
  ])
}

export function runPanes(view: View, st: PanelState, ctx: WindowContext, run: Run): UiNode {
  const error = runError(run)
  const active = st.pane
  return ui.col({ gap: 8, grow: 1, minH: 0 }, [
    error
      ? ui.frame({ fill: "status-danger-bg", radius: 4, px: 8, py: 6, border: "status-danger", borderWidth: 1 }, [
          ui.row({ gap: 6, align: "start" }, [
            ui.icon("warning", { size: 12, color: "status-danger" }),
            ui.text(error, { size: TYPE.meta, color: "status-danger", wrap: true, grow: 1 }),
          ]),
        ])
      : null,
    ui.row({ gap: 6, align: "center" }, [
      ui.segmented({
        items: [
          { id: "script", label: "script" },
          { id: "output", label: "saída" },
        ],
        value: active,
        onChange: view.Handler((event: UiEvent) => {
          if (event.value === "script" || event.value === "output") setPane(st, event.value)
        }),
      }),
      ui.spacer(),
      ui.text(active === "script" ? "código executado" : "resposta devolvida", { size: TYPE.label, color: "text-faint" }),
    ]),
    active === "script"
      ? paneBlock(view, st, ctx, "script", run.script, "typescript")
      : paneBlock(view, st, ctx, "saída", run.output, "texto"),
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
      ui.col({ px: 12, pt: 10, pb: 8, gap: 6, border: "border-weak", borderWidth: 1 }, [
        ui.row({ align: "center", gap: 8 }, [
          ui.text("DETALHE", { size: 11, weight: "semibold", mono: true, tracking: 2, color: "text-weak" }),
          ui.spacer(),
          ui.button({
            text: "Fechar",
            icon: "close",
            variant: "neutral",
            size: "small",
            onPress: view.Handler(() => ctx.GetService("Dialog").Close()),
          }),
        ]),
        ui.row({ align: "center", gap: 8 }, [
          ui.box({ w: 3, h: 22, radius: 1, fill: phaseColor(phase, view.dark) }),
          ui.text(actionLabel(run.label) || "execução", { size: TYPE.title, weight: "semibold", truncate: true, grow: 1 }),
          pill(run.status, { color: run.status === "error" ? "status-danger" : "text-weak" }),
          ui.text(formatClock(run.created), { size: TYPE.label, mono: true, color: "text-faint" }),
        ]),
      ]),
      ui.col({ grow: 1, minH: 0, scrollY: true, pad: 12, gap: 10 }, [
        factsStrip(view, run),
        runPanes(view, st, ctx, run),
        ui.row({ gap: 6, align: "center", wrap: true }, [
          button(view, "triagem", () => openTriage(ctx, st, run.id), { icon: "speech-bubble" }),
          button(view, "métricas", () => openMetrics(ctx, st), { icon: "window-analytics" }),
          ui.spacer(),
          ui.text(toolsOf(run).join(", ") || "sem ferramenta", { size: TYPE.label, color: "text-faint", truncate: true }),
        ]),
      ]),
    ])
  })
}
