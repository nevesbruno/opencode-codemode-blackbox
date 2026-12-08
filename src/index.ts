import { Plugin } from "@opencode/plugin"
import { inspectSession } from "./inspect"
import { chatWithSpecialist } from "./chat"
import { captureInsight } from "./insights"
import { CodemodePanel } from "./rpc"

export default Plugin.define({
  id: "codemode-panel",
  async setup(ctx) {
    await ctx.rpc.register(CodemodePanel, {
      inspect: async (input, context) => {
        const result = inspectSession(input)
        if (result.ok) return result.value

        if (result.error.type === "db_missing") {
          return context.error("db_missing", result.error.message, { path: result.error.path })
        }
        return context.error("session_not_found", result.error.message, {
          sessionID: result.error.sessionID,
        })
      },
      chat: async (input) => {
        const result = await chatWithSpecialist(input)
        if (!result.error) captureInsight(input, result)
        return result
      },
    })
  },
})
