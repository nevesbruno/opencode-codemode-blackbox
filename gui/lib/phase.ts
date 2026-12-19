import type { RunPhase } from "../theme"

export type { RunPhase }

type RunShape = { status: string; gate: boolean; kind: string }

export function runPhase(run: RunShape): RunPhase {
  if (run.status === "error") return "error"
  if (run.gate) return "verify"
  if (run.kind === "discover") return "discover"
  if (run.kind === "edit") return "edit"
  if (run.kind === "verify") return "verify"
  return "neutral"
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
