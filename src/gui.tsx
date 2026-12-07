import {
  Command,
  MenuItem,
  Panel,
  Plugin,
  Style,
  type Command as CommandItem,
  type PanelTab,
  type SessionPanelMenuItem,
} from "@opencode/plugin/gui"
import { CodemodePanel } from "./rpc"
import { Blackbox } from "./gui/panel"
import { styles } from "./gui/styles"

const tab: PanelTab = {
  id: "monitor",
  title: "Blackbox",
  closable: "hover",
}

export default Plugin.define({
  setup(ctx) {
    ctx.add(Style, styles)

    ctx.add(Panel, {
      id: "monitor",
      region: "side",
      width: 380,
      list(input) {
        return input.open.includes("monitor") ? [tab] : []
      },
      render(props) {
        const sessionID = () => props.session.id
        return (
          <Blackbox
            sessionID={sessionID}
            load={(input) => ctx.client.rpc(CodemodePanel).inspect(input)}
            chat={(input) => ctx.client.rpc(CodemodePanel).chat(input)}
            openExternal={(url) => ctx.system.openExternal(url)}
          />
        )
      },
    })

    ctx.add(MenuItem, (): SessionPanelMenuItem => {
      const session = ctx.sessions.current()
      return {
        menu: "session.panel",
        id: "open",
        title: "Blackbox",
        icon: "monitor",
        description: "Code Mode",
        order: 20,
        opened: session ? ctx.layout.state(`${ctx.id}:monitor`, session) !== "closed" : false,
        run: () => {
          const current = ctx.sessions.current()
          if (current) ctx.layout.open(`${ctx.id}:monitor`, current, { tab: "select" })
        },
      }
    })

    ctx.add(Command, (): CommandItem => ({
      id: "open",
      title: "Blackbox: Code Mode",
      description: "Abre o painel de execuções do Code Mode",
      keywords: "blackbox code mode painel execuções rpc",
      group: "Sessão",
      section: "session",
      run: () => {
        const session = ctx.sessions.current()
        if (session) ctx.layout.open(`${ctx.id}:monitor`, session, { tab: "select" })
      },
    }))
  },
})
