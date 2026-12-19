import ui from "@opencode/ui"
import { TYPE } from "./theme"
import { actionLabel, type ChatIssue } from "./lib/model"
import { md, pill } from "./kit"
import { factsStrip } from "./detail"
import { sendChat, stateFor, stateVersion } from "./state"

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
  return ui.col({ w: "full", h: "full", fill: "bg-base" }, [
    ui.col({ gap: 4, px: 12, pt: 6, pb: 8, border: "border-weak", borderWidth: 1 }, [
      ui.box({ w: 36, h: 4, radius: 2, fill: "border-strong", center: true, cursor: "grab", label: "folha de triagem" }),
      ui.row({ align: "center", gap: 6, wrap: true }, [
        ui.text("TRIAGEM", { size: TYPE.meta, weight: "semibold", mono: true, tracking: 2 }),
        run ? pill(actionLabel(run.label), { mono: true }) : null,
        ui.spacer(),
        result?.kind ? stamp(result.kind) : null,
        result?.usage ? pill(`${result.usage.input + result.usage.output} tokens`, { mono: true }) : null,
      ]),
      run ? factsStrip(view, run) : ui.text("nenhuma execução selecionada", { size: TYPE.label, color: "text-weak" }),
    ]),
    ui.col(
      { grow: 1, minH: 0, scrollY: true, pad: 10, gap: 8 },
      st.triage.history.length === 0
        ? [
            ui.col({ gap: 6, pad: 8 }, [
              ui.text("especialista por execução", { size: TYPE.meta, weight: "medium" }),
              ui.text("pergunta sobre o script, a saída ou o custo desta execução.", {
                size: TYPE.label,
                color: "text-weak",
              }),
              ui.row(
                { gap: 6, wrap: true },
                SUGGESTIONS.map((suggestion) =>
                  ui.button({
                    text: suggestion,
                    size: "small",
                    variant: "outline",
                    onPress: view.Handler(() => {
                      st.editor?.SetText(suggestion)
                      st.editor?.Focus()
                    }),
                  }),
                ),
              ),
            ]),
          ]
        : st.triage.history.map((message, index) =>
            message.role === "user"
              ? ui.row({ key: String(index), justify: "end" }, [
                  ui.box({ maxW: 320, px: 8, py: 6, radius: 6, fill: "surface-2" }, [
                    ui.text(message.content, { size: TYPE.meta, wrap: true }),
                  ]),
                ])
              : ui.col({ key: String(index), gap: 2, w: "full" }, [
                  ui.text("especialista", { size: 10, color: "text-faint", mono: true }),
                  md(view, message.content, { size: TYPE.meta }),
                ]),
          ),
    ),
    st.triage.error
      ? ui.frame({ fill: "status-danger-bg", px: 8, py: 5, border: "status-danger", borderWidth: 1 }, [
          ui.text(st.triage.error, { size: TYPE.label, color: "status-danger", wrap: true }),
        ])
      : null,
    result?.issue
      ? ui.col({ gap: 4, m: 10, mt: 0, pad: 8, fill: "surface-1", border: "border-weak", borderWidth: 1, radius: 4 }, [
          ui.row({ align: "center", gap: 6 }, [
            ui.icon("circle-exclamation", { size: 12, color: "status-warning" }),
            ui.text(result.issue.title, { size: TYPE.meta, weight: "semibold", grow: 1, truncate: true }),
            pill(result.issue.label),
          ]),
          ui.text(result.issue.body, { size: TYPE.label, color: "text-weak", maxLines: 4, wrap: true }),
          ui.row({ justify: "end" }, [
            ui.button({
              text: "abrir issue",
              icon: "square-arrow-top-right",
              size: "small",
              onPress: view.Handler(() => ctx.GetService("System").OpenExternal(issueUrl(result.issue!))),
            }),
          ]),
        ])
      : null,
    ui.row({ gap: 6, pad: 10, align: "end", border: "border-weak", borderWidth: 1 }, [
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
  ])
}
