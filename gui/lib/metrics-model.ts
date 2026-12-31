export interface MetricsBuckets {
  one: number
  twoThree: number
  fourTen: number
  elevenPlus: number
}

export interface MetricsTotals {
  execs: number
  calls: number
  single: number
  buckets: MetricsBuckets
  parallel: number
  warns: number
  truncs: number
  errors: number
  bytesOut: number
}

export interface MetricsRun {
  calls: number
  loops: number
  parallel: boolean
  status: string
  bytesOut: number
  created: number
}

export interface CallBucket {
  id: keyof MetricsBuckets
  label: string
  count: number
  share: number
}

export interface OutputBucket {
  id: "underOne" | "oneToFour" | "fourToEight" | "eightPlus"
  label: string
  count: number
  share: number
}

export type RhythmKind = "error" | "parallel" | "single" | "multi"

export interface RhythmBlock {
  index: number
  from: number
  to: number
  total: number
  counts: Record<RhythmKind, number>
  start: number
  end: number
}

export function average(values: readonly number[]): number {
  if (values.length === 0) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

/**
 * Average of the newest `window` values. The caller passes runs newest first.
 */
export function latestAverage(values: readonly number[], window: number): number {
  if (window <= 0) return 0
  return average(values.slice(0, window))
}

/**
 * Moving average for a chronological series. Each point uses the values up to
 * that point, expanding until the window is full.
 */
export function movingAverageSeries(values: readonly number[], window: number): number[] {
  if (window <= 0) return []
  return values.map((_, index) => average(values.slice(Math.max(0, index - window + 1), index + 1)))
}

export function bucketSum(buckets: MetricsBuckets): number {
  return buckets.one + buckets.twoThree + buckets.fourTen + buckets.elevenPlus
}

export function callBuckets(totals: Pick<MetricsTotals, "execs" | "buckets">): CallBucket[] {
  const execs = Math.max(0, totals.execs)
  const share = (count: number) => (execs > 0 ? (count / execs) * 100 : 0)
  return [
    { id: "one", label: "1", count: totals.buckets.one, share: share(totals.buckets.one) },
    { id: "twoThree", label: "2 to 3", count: totals.buckets.twoThree, share: share(totals.buckets.twoThree) },
    { id: "fourTen", label: "4 to 10", count: totals.buckets.fourTen, share: share(totals.buckets.fourTen) },
    { id: "elevenPlus", label: "11+", count: totals.buckets.elevenPlus, share: share(totals.buckets.elevenPlus) },
  ]
}

export function outputBuckets(runs: readonly Pick<MetricsRun, "bytesOut">[]): OutputBucket[] {
  const total = runs.length
  const counts = { underOne: 0, oneToFour: 0, fourToEight: 0, eightPlus: 0 }
  for (const run of runs) {
    if (run.bytesOut < 1024) counts.underOne += 1
    else if (run.bytesOut < 4096) counts.oneToFour += 1
    else if (run.bytesOut < 8192) counts.fourToEight += 1
    else counts.eightPlus += 1
  }
  const share = (count: number) => (total > 0 ? (count / total) * 100 : 0)
  return [
    { id: "underOne", label: "<1 KB", count: counts.underOne, share: share(counts.underOne) },
    { id: "oneToFour", label: "1 to 4 KB", count: counts.oneToFour, share: share(counts.oneToFour) },
    { id: "fourToEight", label: "4 to 8 KB", count: counts.fourToEight, share: share(counts.fourToEight) },
    { id: "eightPlus", label: "8 KB+", count: counts.eightPlus, share: share(counts.eightPlus) },
  ]
}

export function rhythmKind(run: Pick<MetricsRun, "calls" | "loops" | "parallel" | "status">): RhythmKind {
  if (run.status === "error") return "error"
  if (run.parallel) return "parallel"
  if (run.calls <= 1 && run.loops === 0) return "single"
  return "multi"
}

/**
 * Blocks of chronological runs, oldest first. The last block may be partial.
 */
export function rhythmBlocks(runs: readonly Pick<MetricsRun, "calls" | "loops" | "parallel" | "status" | "created">[], size = 10): RhythmBlock[] {
  const step = Math.max(1, Math.trunc(size))
  const blocks: RhythmBlock[] = []
  for (let index = 0; index < runs.length; index += step) {
    const chunk = runs.slice(index, index + step)
    const counts: Record<RhythmKind, number> = { error: 0, parallel: 0, single: 0, multi: 0 }
    for (const run of chunk) counts[rhythmKind(run)] += 1
    blocks.push({
      index: blocks.length,
      from: index + 1,
      to: index + chunk.length,
      total: chunk.length,
      counts,
      start: chunk[0]?.created ?? 0,
      end: chunk[chunk.length - 1]?.created ?? 0,
    })
  }
  return blocks
}

/**
 * Newest-first runs become chronological, capped at `limit`.
 */
export function chronological<T>(runs: readonly T[], limit: number): T[] {
  return runs.slice(0, Math.max(0, limit)).reverse()
}
