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
  medianCalls?: number
  maxCalls?: number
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
  medianCalls: number
  maxCalls: number
}

export type RunForStats = Pick<Run, "ms" | "bytesOut" | "calls">

export function homeStats(totals: HomeTotals, runs: readonly RunForStats[]): HomeStats {
  const execs = Math.max(0, totals.execs)
  const single = Math.max(0, totals.single)
  let maxMs = 0
  let maxBytes = 0
  let maxCalls = 0
  const calls: number[] = []
  for (const run of runs) {
    if (run.ms !== null && Number.isFinite(run.ms) && run.ms > maxMs) maxMs = run.ms
    if (Number.isFinite(run.bytesOut) && run.bytesOut > maxBytes) maxBytes = run.bytesOut
    const n = Number.isFinite(run.calls) && run.calls > 0 ? run.calls : 0
    calls.push(n)
    if (n > maxCalls) maxCalls = n
  }
  calls.sort((a, b) => a - b)
  const mid = Math.floor(calls.length / 2)
  const medianFallback = calls.length === 0 ? 0 : calls.length % 2 === 1 ? calls[mid] : (calls[mid - 1] + calls[mid]) / 2
  const medianCalls = typeof totals.medianCalls === "number" && Number.isFinite(totals.medianCalls) ? totals.medianCalls : medianFallback
  const maxCallsResolved = typeof totals.maxCalls === "number" && Number.isFinite(totals.maxCalls) ? totals.maxCalls : maxCalls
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
    medianCalls,
    maxCalls: maxCallsResolved,
  }
}

export interface LoopAlert {
  count: number
  runId: string
  label: string
}

export type RunForLoop = Pick<Run, "id" | "label" | "loops">

export function loopAlert(runs: readonly RunForLoop[]): LoopAlert | null {
  let target: RunForLoop | null = null
  for (const run of runs) {
    if (run.loops <= 0) continue
    if (!target || run.loops > target.loops) target = run
  }
  if (!target) return null
  return { count: target.loops, runId: target.id, label: actionLabel(target.label) || "execução" }
}

export function maxCallsRun(runs: readonly Pick<Run, "id" | "calls">[], maxCalls: number): string | null {
  if (runs.length === 0) return null
  const exact = runs.find((run) => run.calls === maxCalls)
  if (exact) return exact.id
  let best = runs[0]
  for (const run of runs) if (run.calls > best.calls) best = run
  return best.id
}

export interface ErrorAlert {
  runId: string
  label: string
  message: string
}

export type RunForError = Pick<Run, "id" | "label" | "status" | "error">

export function errorAlert(runs: readonly RunForError[]): ErrorAlert | null {
  const run = runs.find((item) => item.status === "error" || Boolean(item.error))
  if (!run) return null
  return {
    runId: run.id,
    label: actionLabel(run.label) || "execução",
    message: run.error?.trim() || "erro na execução",
  }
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
