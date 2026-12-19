import ui from "@opencode/ui"
import { actionLabel, type Run } from "./lib/model"
import { runPhase } from "./lib/phase"
import { phaseColor } from "./kit"
import { PHASE_LABEL, type RunPhase } from "./theme"

const MAX_TICKS = 80
const PHASES: RunPhase[] = ["discover", "edit", "verify", "error", "neutral"]

export function renderTape(view: View, runs: readonly Run[]): UiNode | null {
  if (runs.length === 0) return null
  const ticks = runs.slice(0, MAX_TICKS).reverse()
  const max = Math.max(1, ...ticks.map((run) => run.calls))
  return ui.col({ px: 12, pb: 6, gap: 4 }, [
    ui.row(
      { gap: 1, h: 20, align: "end", w: "full" },
      ticks.map((run) =>
        ui.box({
          w: 2,
          h: 6 + Math.round(14 * Math.min(1, run.calls / max)),
          radius: 1,
          fill: phaseColor(runPhase(run), view.dark),
          help: `${actionLabel(run.label)} · ${run.calls} chamadas`,
        }),
      ),
    ),
    ui.row(
      { gap: 10, align: "center", wrap: true },
      PHASES.map((phase) =>
        ui.row({ gap: 3, align: "center" }, [
          ui.box({ w: 6, h: 6, radius: 3, fill: phaseColor(phase, view.dark) }),
          ui.text(PHASE_LABEL[phase], { size: 10, color: "text-faint" }),
        ]),
      ),
    ),
  ])
}
