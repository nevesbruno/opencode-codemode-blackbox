import { formatMs } from "./format"
import { actionLabel, type Run } from "./model"
import { runPhase, type RunPhase } from "./phase"

export interface HomeTotals {
  execs: number
  single: number
  errors: number
  loops: number
  truncs: number
  bytesOut: number
  ms: number
}

export interface HomeStats {
  execs: number
  single: number
  singleShare: number
  errors: number
  loops: number
  truncs: number
  totalMs: number
  averageMs: number
  maxMs: number
  totalBytes: number
  maxBytes: number
}

export type RunForStats = Pick<Run, "ms" | "bytesOut">

export function homeStats(totals: HomeTotals, runs: readonly RunForStats[]): HomeStats {
  const execs = Math.max(0, totals.execs)
  const single = Math.max(0, totals.single)
  let maxMs = 0
  let maxBytes = 0
  for (const run of runs) {
    if (run.ms !== null && Number.isFinite(run.ms) && run.ms > maxMs) maxMs = run.ms
    if (Number.isFinite(run.bytesOut) && run.bytesOut > maxBytes) maxBytes = run.bytesOut
  }
  const totalMs = Math.max(0, totals.ms)
  const totalBytes = Math.max(0, totals.bytesOut)
  return {
    execs,
    single,
    singleShare: execs > 0 ? (single / execs) * 100 : 0,
    errors: Math.max(0, totals.errors),
    loops: Math.max(0, totals.loops),
    truncs: Math.max(0, totals.truncs),
    totalMs,
    averageMs: execs > 0 ? totalMs / execs : 0,
    maxMs,
    totalBytes,
    maxBytes,
  }
}

export interface LoopAlert {
  count: number
  runId: string
  label: string
}

export type RunForLoop = Pick<Run, "id" | "label" | "loops">

export function loopAlert(totalLoops: number, runs: readonly RunForLoop[]): LoopAlert | null {
  const first = runs.find((run) => run.loops > 0)
  if (!first) return null
  const count = totalLoops > 0 ? totalLoops : runs.reduce((sum, run) => sum + Math.max(0, run.loops), 0)
  if (count <= 0) return null
  return { count, runId: first.id, label: actionLabel(first.label) || "execução" }
}

export interface DurationBar {
  id: string
  height: number
  phase: RunPhase
  label: string
  ms: number | null
  help: string
}

export function durationScale(ms: number | null, max: number): number {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return 8
  if (!Number.isFinite(max) || max <= 0) return 8
  const ratio = Math.sqrt(Math.min(1, ms / max))
  return Math.max(8, Math.round(ratio * 100))
}

export function durationBars(runs: readonly Run[], limit = 120): DurationBar[] {
  const slice = runs.slice(0, Math.max(0, limit)).reverse()
  let max = 0
  for (const run of slice) {
    if (run.ms !== null && Number.isFinite(run.ms) && run.ms > max) max = run.ms
  }
  return slice.map((run) => {
    const label = actionLabel(run.label) || "execução"
    return {
      id: run.id,
      height: durationScale(run.ms, max),
      phase: runPhase(run),
      label,
      ms: run.ms,
      help: `${label} · ${formatMs(run.ms)}`,
    }
  })
}
