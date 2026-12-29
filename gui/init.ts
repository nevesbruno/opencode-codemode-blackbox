import plugin from "@opencode/plugin"
import { renderPanel } from "./panel"
import { renderMetrics } from "./metrics"
import { renderTriage } from "./triage"
import { renderDetailDialog } from "./detail"
import { releaseIdleStates, setTriageEditor, startPolling, stateFor, stopPolling } from "./state"

export default plugin.defineWindow((ctx) => {
  const Layout = ctx.GetService("Layout")
  const Sessions = ctx.GetService("Sessions")
  setTriageEditor(ctx.CreateEditor())

  ctx.AddPanel({
    id: "monitor",
    title: "Blackbox",
    description: "Execuções do Code Mode",
    icon: "monitor",
    width: 380,
    pane: "side",
    render: (view, props) => renderPanel(view, props, ctx),
    onFocus: (props) => {
      const st = stateFor(ctx, props.sessionId)
      st.panelOpen = true
      startPolling(ctx, st)
    },
    onClose: (props) => {
      const st = stateFor(ctx, props.sessionId)
      st.panelOpen = false
      stopPolling(st)
      releaseIdleStates(ctx)
    },
  })

  ctx.AddCommand({
    id: "open",
    title: "Blackbox: Code Mode",
    description: "Abre o painel de execuções do Code Mode",
    keywords: "blackbox code mode painel execuções rpc",
    group: "Sessão",
    section: "session",
    run: () => {
      if (Sessions.Routed()) Layout.OpenPanel("monitor")
    },
  })

  ctx.AddDialog({
    id: "detail",
    title: "Detalhe da execução",
    size: "large",
    render: (view, props) => renderDetailDialog(view, ctx, props.data?.sessionId, props.data?.runId),
    onDismiss: () => task.delay(1, () => releaseIdleStates(ctx)),
  })

  ctx.AddDialog({
    id: "metrics",
    title: "Métricas",
    size: "large",
    render: (view, props) => renderMetrics(view, ctx, props.data?.sessionId),
    onDismiss: () => task.delay(1, () => releaseIdleStates(ctx)),
  })

  ctx.AddDialog({
    id: "triage",
    title: "Triagem",
    size: "tall",
    render: (view, props) => renderTriage(view, ctx, props.data?.sessionId),
    onDismiss: () => task.delay(1, () => releaseIdleStates(ctx)),
  })

})
