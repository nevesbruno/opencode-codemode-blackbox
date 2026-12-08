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

const DISCOVER_TOOLS = /^(read|grep|glob|fetch|search|memory|list|webfetch|websearch)$/i
const EDIT_TOOLS = /^(write|edit|patch|apply|multiedit)$/i
const VERIFY_TOOLS = /^(shell|bash|bun|npm|test|tsc|pytest|cargo)$/i

export function toolPhase(tool: string): RunPhase {
  if (DISCOVER_TOOLS.test(tool)) return "discover"
  if (EDIT_TOOLS.test(tool)) return "edit"
  if (VERIFY_TOOLS.test(tool)) return "verify"
  return "neutral"
}
