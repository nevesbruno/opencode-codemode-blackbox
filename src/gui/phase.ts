import type { InspectRun } from "../rpc"

export type RunPhase = "discover" | "edit" | "verify" | "error" | "neutral"

export function runPhase(run: Pick<InspectRun, "status" | "gate" | "kind">): RunPhase {
  if (run.status === "error") return "error"
  if (run.gate) return "verify"
  if (run.kind === "discover") return "discover"
  if (run.kind === "edit") return "edit"
  if (run.kind === "verify") return "verify"
  return "neutral"
}

export function phaseColor(phase: RunPhase): string {
  return `var(--bb-ph-${phase})`
}

export function runPhaseColor(run: Pick<InspectRun, "status" | "gate" | "kind">): string {
  return phaseColor(runPhase(run))
}
