import plugin from "@opencode/plugin"
import { renderPanel } from "./panel"
import { renderMetrics } from "./metrics"
import { renderTriage } from "./triage"
import { renderDetailDialog } from "./detail"
import { releaseIdleStates, resumeAfterDialog, setTriageEditor, startPolling, stateFor, stopPolling } from "./state"

export default plugin.defineWindow((ctx) => {
  const Layout = ctx.GetService("Layout")
  const Sessions = ctx.GetService("Sessions")
  setTriageEditor(ctx.CreateEditor())

  ctx.AddPanel({
    id: "monitor",
    title: "Blackbox",
    description: "Code Mode runs",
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
    description: "Opens the Code Mode runs panel",
    keywords: "blackbox code mode panel runs rpc",
    group: "Session",
    section: "session",
    run: () => {
      if (Sessions.Routed()) Layout.OpenPanel("monitor")
    },
  })

  ctx.AddDialog({
    id: "detail",
    title: "Run detail",
    size: "large",
    render: (view, props) => renderDetailDialog(view, ctx, props.data?.sessionId, props.data?.runId),
    onDismiss: () => resumeAfterDialog(ctx),
  })

  ctx.AddDialog({
    id: "metrics",
    title: "Metrics",
    size: "large",
    render: (view, props) => renderMetrics(view, ctx, props.data?.sessionId),
    onDismiss: () => resumeAfterDialog(ctx),
  })

  ctx.AddDialog({
    id: "triage",
    title: "Triage",
    size: "tall",
    render: (view, props) => renderTriage(view, ctx, props.data?.sessionId),
    onDismiss: () => resumeAfterDialog(ctx),
  })

})
