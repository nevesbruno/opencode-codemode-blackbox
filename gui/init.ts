import plugin from "@opencode/plugin"
import { renderPanel } from "./panel"
import { renderMetrics } from "./metrics"
import { renderTriage } from "./triage"
import { renderDetailWindow } from "./detail"
import { setTriageEditor, startPolling, stateFor, stopPolling } from "./state"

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
    onFocus: (props) => startPolling(ctx, stateFor(ctx, props.sessionId)),
    onClose: (props) => stopPolling(stateFor(ctx, props.sessionId)),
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

  ctx.AddMenuItem({
    id: "open",
    menu: "session.panel",
    title: "Blackbox",
    icon: "monitor",
    description: "Code Mode",
    order: 20,
    run: () => Layout.OpenPanel("monitor"),
  })

  ctx.AddDialog({
    id: "metrics",
    title: "Métricas",
    size: "large",
    render: (view, props) => renderMetrics(view, ctx, props.data?.sessionId),
  })

  ctx.AddDialog({
    id: "triage",
    title: "Triagem",
    size: "tall",
    render: (view, props) => renderTriage(view, ctx, props.data?.sessionId),
  })

  ctx.AddWindow({
    id: "run-detail",
    title: "Blackbox · detalhe",
    width: 720,
    height: 560,
    minWidth: 420,
    minHeight: 320,
    render: (view) => renderDetailWindow(view, ctx),
  })
})
