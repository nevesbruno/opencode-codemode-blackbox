import { PHASE_LABEL } from "../theme"
import { average, movingAverageSeries } from "./metrics-model"
import { formatBytes, formatMs } from "./format"
import { runPhase, type RunPhase } from "./phase"
import type { Run } from "./model"

export type AnalysisMetric = "calls" | "ms" | "bytesOut"
export type AnalysisFilterKind = "calls" | "output" | "phase" | "status"
export type AnalysisScope = "all" | "filter"

export interface AnalysisFilter {
  kind: AnalysisFilterKind
  id: string
}

export type StatusId = "error" | "loop" | "trunc" | "parallel" | "gate" | "completed"

export const CALL_BUCKET_LABELS: Record<string, string> = {
  one: "1 chamada",
  twoThree: "2 a 3 chamadas",
  fourTen: "4 a 10 chamadas",
  elevenPlus: "11 ou mais chamadas",
}

export const OUTPUT_BUCKET_LABELS: Record<string, string> = {
  underOne: "saída até 1 KB",
  oneToFour: "saída de 1 a 4 KB",
  fourToEight: "saída de 4 a 8 KB",
  eightPlus: "saída de 8 KB ou mais",
}

export const STATUS_LABELS: Record<StatusId, string> = {
  error: "erro",
  loop: "loop",
  trunc: "truncada",
  parallel: "paralela",
  gate: "gate ok",
  completed: "concluída",
}

export const STATUS_PLURAL: Record<string, string> = {
  error: "erros",
  loop: "loops",
  trunc: "truncadas",
  parallel: "paralelas",
  gate: "gates ok",
  completed: "concluídas",
}

export function inCallBucket(calls: number, id: string): boolean {
  if (id === "one") return calls === 1
  if (id === "twoThree") return calls >= 2 && calls <= 3
  if (id === "fourTen") return calls >= 4 && calls <= 10
  if (id === "elevenPlus") return calls >= 11
  return true
}

export function inOutputBucket(bytes: number, id: string): boolean {
  if (id === "underOne") return bytes < 1024
  if (id === "oneToFour") return bytes >= 1024 && bytes < 4096
  if (id === "fourToEight") return bytes >= 4096 && bytes < 8192
  if (id === "eightPlus") return bytes >= 8192
  return true
}

export function statusId(run: Pick<Run, "status" | "loops" | "trunc" | "parallel" | "gate">): StatusId {
  if (run.status === "error") return "error"
  if (run.loops > 0) return "loop"
  if (run.trunc) return "trunc"
  if (run.parallel) return "parallel"
  if (run.gate) return "gate"
  return "completed"
}

export function statusLabel(run: Pick<Run, "status" | "loops" | "trunc" | "parallel" | "gate">): string {
  return STATUS_LABELS[statusId(run)]
}

export function statusTone(run: Pick<Run, "status" | "loops" | "trunc" | "parallel" | "gate">): "danger" | "warning" | "success" | "neutral" {
  const id = statusId(run)
  if (id === "error") return "danger"
  if (id === "loop" || id === "trunc" || id === "parallel") return "warning"
  if (id === "gate") return "success"
  return "neutral"
}

export function matchesFilter(run: Run, filter: AnalysisFilter): boolean {
  if (filter.kind === "calls") return inCallBucket(run.calls, filter.id)
  if (filter.kind === "output") return inOutputBucket(run.bytesOut, filter.id)
  if (filter.kind === "phase") return runPhase(run) === filter.id
  if (filter.kind === "status") return statusId(run) === filter.id
  return true
}

export function filterRuns(runs: readonly Run[], filter: AnalysisFilter | null, scope: AnalysisScope): Run[] {
  if (!filter || scope !== "filter") return [...runs]
  return runs.filter((run) => matchesFilter(run, filter))
}

export function filterLabel(filter: AnalysisFilter): string {
  if (filter.kind === "calls") return CALL_BUCKET_LABELS[filter.id] ?? "recorte de chamadas"
  if (filter.kind === "output") return OUTPUT_BUCKET_LABELS[filter.id] ?? "recorte de saída"
  if (filter.kind === "phase") return `fase ${PHASE_LABEL[filter.id as RunPhase] ?? filter.id}`
  if (filter.kind === "status") return STATUS_PLURAL[filter.id] ?? filter.id
  return "recorte"
}

export function metricValue(run: Pick<Run, "calls" | "ms" | "bytesOut">, metric: AnalysisMetric): number {
  if (metric === "ms") return run.ms ?? 0
  if (metric === "bytesOut") return run.bytesOut
  return run.calls
}

export function metricLabel(metric: AnalysisMetric): string {
  if (metric === "ms") return "Duração"
  if (metric === "bytesOut") return "Saída"
  return "Chamadas"
}

export function metricText(run: Pick<Run, "calls" | "ms" | "bytesOut">, metric: AnalysisMetric): string {
  if (metric === "ms") return formatMs(run.ms)
  if (metric === "bytesOut") return formatBytes(run.bytesOut)
  return `${run.calls} ${run.calls === 1 ? "chamada" : "chamadas"}`
}

export interface AnalysisStats {
  execs: number
  calls: number
  ms: number
  bytesOut: number
  errors: number
  loops: number
  truncs: number
  gates: number
  parallels: number
  single: number
  singleShare: number
  avgCalls: number
  peakCalls: Run | null
  slowest: Run | null
  biggest: Run | null
  phases: Record<RunPhase, number>
}

export function analyze(runs: readonly Run[]): AnalysisStats {
  const sum = (pick: (run: Run) => number) => runs.reduce((total, run) => total + pick(run), 0)
  const peakCalls = runs.reduce<Run | null>((best, run) => (!best || run.calls > best.calls ? run : best), null)
  const slowest = runs.reduce<Run | null>((best, run) => (!best || (run.ms ?? 0) > (best.ms ?? 0) ? run : best), null)
  const biggest = runs.reduce<Run | null>((best, run) => (!best || run.bytesOut > best.bytesOut ? run : best), null)
  const phases: Record<RunPhase, number> = { discover: 0, edit: 0, verify: 0, error: 0, neutral: 0 }
  for (const run of runs) phases[runPhase(run)] += 1
  const single = runs.filter((run) => run.calls === 1).length
  const calls = sum((run) => run.calls)
  return {
    execs: runs.length,
    calls,
    ms: sum((run) => run.ms ?? 0),
    bytesOut: sum((run) => run.bytesOut),
    errors: runs.filter((run) => run.status === "error").length,
    loops: runs.filter((run) => run.loops > 0).length,
    truncs: runs.filter((run) => run.trunc).length,
    gates: runs.filter((run) => run.gate).length,
    parallels: runs.filter((run) => run.parallel).length,
    single,
    singleShare: runs.length > 0 ? Math.round((single / runs.length) * 100) : 0,
    avgCalls: average(runs.map((run) => run.calls)),
    peakCalls,
    slowest,
    biggest,
    phases,
  }
}

export interface AnalysisChart {
  values: number[]
  ma: number[]
  max: number
  window: number
}

export function chartSeries(runs: readonly Run[], metric: AnalysisMetric): AnalysisChart {
  const values = runs.map((run) => metricValue(run, metric))
  const window = Math.min(4, Math.max(1, values.length))
  const ma = movingAverageSeries(values, window)
  const max = Math.max(1, ...values, ...ma)
  return { values, ma, max, window }
}

export interface StatusChip {
  id: "all" | Exclude<StatusId, "completed">
  label: string
  count: number
}

const CHIP_DEFS: { id: StatusChip["id"]; label: string }[] = [
  { id: "all", label: "todas" },
  { id: "error", label: "erros" },
  { id: "loop", label: "loops" },
  { id: "trunc", label: "truncadas" },
  { id: "gate", label: "gate ok" },
  { id: "parallel", label: "paralelas" },
]

export function matchesChip(run: Run, id: StatusChip["id"]): boolean {
  if (id === "all") return true
  return statusId(run) === id
}

export function statusChips(runs: readonly Run[]): StatusChip[] {
  return CHIP_DEFS.map((chip) => ({ ...chip, count: runs.filter((run) => matchesChip(run, chip.id)).length }))
}
