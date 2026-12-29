import ui from "@opencode/ui"
import { TYPE } from "./theme"
import { compactCount, formatBytes, formatClock, formatMs } from "./lib/format"
import { actionLabel, type ChatIssue } from "./lib/model"
import { md, phaseColor, pill, statusPill } from "./kit"
import { runPhase } from "./lib/phase"
import { factsStrip } from "./detail"
import { copy, sendChat, stateFor, stateVersion } from "./state"

const SUGGESTIONS = ["o que este script fez?", "houve erro?", "como melhorar?"]

function issueUrl(issue: ChatIssue): string {
  const params = [
    `title=${encodeURIComponent(issue.title)}`,
    `body=${encodeURIComponent(issue.body)}`,
    `labels=${encodeURIComponent(`${issue.label},triagem`)}`,
  ].join("&")
  return `https://github.com/nevesbruno/codemode-blackbox/issues/new?${params}`
}

function stamp(kind: "duvida" | "pedido"): UiNode {
  const text = kind === "duvida" ? "DÚVIDA" : "PEDIDO"
  const color: Color = kind === "duvida" ? "status-warning" : "accent"
  return ui.box({ px: 8, py: 2, border: color, borderWidth: 2, radius: 3, rotate: -4, opacity: 0.85 }, [
    ui.text(text, { size: TYPE.label, weight: "bold", mono: true, tracking: 2, color }),
  ])
}

export function renderTriage(view: View, ctx: WindowContext, sessionId?: string): UiNode | null {
  if (!sessionId) {
    return ui.col({ w: "full", h: "full", center: true, fill: "bg-base" }, [
      ui.text("sem execução para triar", { size: TYPE.meta, color: "text-weak" }),
    ])
  }
  const st = stateFor(ctx, sessionId)
  return view.Memo("triage", stateVersion(view, st, [sessionId]), () => build(view, ctx, st))
}

function build(view: View, ctx: WindowContext, st: ReturnType<typeof stateFor>): UiNode {
  const run = st.data?.runs.find((item) => item.id === st.triage.runId) ?? null
  const result = st.triage.result
  const context = run
    ? `Execução: ${actionLabel(run.label) || "execução"} · ${compactCount(run.calls)} chamadas · ${formatMs(run.ms)} · ${formatBytes(run.bytesOut)}${run.error ? ` · erro: ${run.error}` : ""}`
    : "Execução não encontrada. Atualize o painel e tente de novo."

  const phase = run ? runPhase(run) : "neutral"
  return ui.col({ w: "full", h: "full", minH: 520, fill: "bg-base" }, [
    ui.col({ gap: 6, px: 14, pt: 12, pb: 10, border: "border-weak", borderWidth: 1 }, [
      ui.row({ align: "center", gap: 10 }, [
        ui.box({ w: 3, h: 40, radius: 2, fill: phaseColor(phase, view.dark) }),
        ui.col({ gap: 3, grow: 1, minW: 0 }, [
          ui.row({ align: "center", gap: 6, wrap: true }, [
            ui.text("TRIAGEM", { size: 10, weight: "semibold", mono: true, tracking: 2, color: "text-faint" }),
            ui.text("·", { size: 10, color: "text-faint" }),
            ui.text("ESPECIALISTA POR EXECUÇÃO", { size: 10, weight: "semibold", mono: true, tracking: 1, color: "text-weak" }),
            result?.kind ? stamp(result.kind) : null,
            result?.usage ? pill(`${result.usage.input + result.usage.output} tokens`, { mono: true }) : null,
          ]),
          ui.row({ align: "center", gap: 8, wrap: true }, [
            run ? ui.text(actionLabel(run.label) || "execução", { size: TYPE.title, weight: "semibold", truncate: true, grow: 1 }) : ui.text("sem execução", { size: TYPE.title, weight: "semibold" }),
            run ? statusPill(run) : null,
            run ? ui.text(formatClock(run.created), { size: TYPE.label, mono: true, color: "text-faint" }) : null,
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

    ui.col({ grow: 1, minH: 300, scrollY: true, px: 14, py: 12, gap: 10 }, [
      run ? factsStrip(view, st, ctx, run, true) : null,
      ui.row({ gap: 8, align: "start", w: "full" }, [
        ui.box({ w: 28, h: 28, radius: 14, fill: "surface-3", center: true, shrink: true }, [
          ui.icon("brain", { size: 14, color: "text-weak" }),
        ]),
        ui.col({ gap: 4, grow: 1, minW: 0, w: "full" }, [
          ui.text("especialista", { size: 10, color: "text-faint", mono: true }),
          ui.frame({ fill: "surface-1", radius: 8, px: 10, py: 8, border: "border-weak", borderWidth: 1, w: "full" }, [
            ui.text(context, { size: TYPE.meta, color: "text-weak", wrap: true }),
          ]),
        ]),
      ]),

      ...st.triage.history.map((message, index) =>
        message.role === "user"
          ? ui.row({ key: String(index), justify: "end", w: "full" }, [
              ui.box({ maxW: 340, px: 10, py: 8, radius: 8, fill: "surface-3" }, [
                ui.text(message.content, { size: TYPE.meta, wrap: true }),
              ]),
            ])
          : ui.row({ key: String(index), gap: 8, align: "start", w: "full" }, [
              ui.box({ w: 28, h: 28, radius: 14, fill: "surface-3", center: true, shrink: true }, [
                ui.icon("brain", { size: 14, color: "text-weak" }),
              ]),
              ui.col({ gap: 2, grow: 1, minW: 0, w: "full" }, [
                ui.text("especialista", { size: 10, color: "text-faint", mono: true }),
                ui.col({ gap: 4, w: "full", px: 2, pt: 2, pb: 4 }, [
                  md(view, message.content, { size: TYPE.meta, compact: true }),
                ]),
              ]),
            ]),
      ),

      st.triage.error
        ? ui.frame({ fill: "status-danger-bg", px: 8, py: 6, border: "status-danger", borderWidth: 1, radius: 6 }, [
            ui.text(st.triage.error, { size: TYPE.label, color: "status-danger", wrap: true }),
          ])
        : null,

      result?.issue
        ? ui.col({ gap: 6, pad: 10, fill: "surface-1", border: "border-weak", borderWidth: 1, radius: 8 }, [
            ui.row({ align: "center", gap: 6 }, [
              stamp(result.kind === "duvida" ? "duvida" : "pedido"),
              pill(result.issue.label),
              ui.spacer(),
            ]),
            ui.text(result.issue.title, { size: TYPE.meta, weight: "semibold", wrap: true }),
            ui.text(result.issue.body, { size: TYPE.label, color: "text-weak", wrap: true }),
            ui.row({ gap: 6, justify: "end", wrap: true }, [
              ui.button({
                text: "copiar",
                icon: "copy",
                size: "small",
                variant: "ghost",
                onPress: view.Handler(() => copy(ctx, st, `issue:${result.issue?.title ?? ""}`, `${result.issue?.title}\n\n${result.issue?.body}`)),
              }),
              ui.button({
                text: "abrir issue no GitHub",
                icon: "square-arrow-top-right",
                size: "small",
                onPress: view.Handler(() => ctx.GetService("System").OpenExternal(issueUrl(result.issue!))),
              }),
            ]),
          ])
        : null,
    ]),

    ui.col({ gap: 8, px: 10, py: 10, border: "border-weak", borderWidth: 1 }, [
      ui.row(
        { gap: 6, wrap: true },
        SUGGESTIONS.map((suggestion) =>
          ui.button({
            key: suggestion,
            text: suggestion,
            size: "small",
            variant: "outline",
            disabled: st.triage.sending,
            onPress: view.Handler(() => {
              st.editor?.SetText(suggestion)
              sendChat(ctx, st)
            }),
          }),
        ),
      ),
      ui.row({ gap: 6, align: "end" }, [
        ui.field({
          editor: st.editor!,
          placeholder: "pergunte sobre esta execução",
          multiline: true,
          grow: 1,
          onSubmit: view.Handler(() => sendChat(ctx, st)),
        }),
        ui.button({
          text: st.triage.sending ? "enviando" : "enviar",
          icon: "arrow-up-right",
          size: "small",
          variant: "primary",
          loading: st.triage.sending,
          onPress: view.Handler(() => sendChat(ctx, st)),
        }),
      ]),
    ]),
  ])
}
