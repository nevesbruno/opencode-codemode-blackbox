import { For, Show, createEffect, createSignal, on, onCleanup, onMount } from "solid-js"
import type { InspectRun } from "../rpc"
import { formatBytes, formatClock, formatMs } from "./format"
import { runPhase } from "./phase"

interface TapeProps {
  runs: readonly InspectRun[]
  selected: string | null
  onSelect: (id: string) => void
}

interface HoverState {
  run: InspectRun
  left: number
}

const HEIGHT_MIN = 6
const HEIGHT_MAX = 20
const MAX_TICKS = 80

const LEGEND = [
  {
    id: "parallel",
    label: "paralelo",
    className: "bb-legend--par",
    description: "Paralelo: várias ações independentes no mesmo script.",
  },
  {
    id: "edit",
    label: "edita",
    className: "bb-legend--edit",
    description: "Edita: alterou arquivo.",
  },
  {
    id: "verify",
    label: "verifica",
    className: "bb-legend--verify",
    description: "Verifica: rodou teste ou checagem e leu o código de saída.",
  },
  {
    id: "error",
    label: "erro",
    className: "bb-legend--error",
    description: "Erro: falhou.",
  },
  {
    id: "run",
    label: "executa",
    className: "bb-legend--run",
    description: "Executa: comando ou leitura sem edição, verificação ou paralelo.",
  },
] as const

export function Tape(props: TapeProps) {
  const [hover, setHover] = createSignal<HoverState | null>(null)
  const [settled, setSettled] = createSignal(false)
  const [moved, setMoved] = createSignal(false)
  const [selectedX, setSelectedX] = createSignal<number | null>(null)

  let trackRef: HTMLDivElement | undefined
  let measureFrame = 0
  const tickRefs = new Map<string, HTMLSpanElement>()

  const displayRuns = () => {
    const latest = props.runs.slice(0, MAX_TICKS)
    const selectedID = props.selected
    if (!selectedID || latest.some((run) => run.id === selectedID)) return latest
    const selectedRun = props.runs.find((run) => run.id === selectedID)
    if (!selectedRun) return latest
    return [...latest.slice(0, MAX_TICKS - 1), selectedRun]
  }
  const ordered = () => [...displayRuns()].reverse()
  const maxBytes = () => Math.max(1, ...displayRuns().map((run) => run.bytesOut))

  const crossDay = () => {
    const first = props.runs[props.runs.length - 1]
    const last = props.runs[0]
    if (!first || !last) return false
    const a = new Date(first.created)
    const b = new Date(last.created)
    return (
      a.getFullYear() !== b.getFullYear() || a.getMonth() !== b.getMonth() || a.getDate() !== b.getDate()
    )
  }

  const axisLabel = (value: number) => {
    if (!crossDay()) return formatClock(value)
    const date = new Date(value)
    const day = date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
    const time = date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false })
    return `${day} ${time}`
  }

  const range = () => {
    const first = props.runs[props.runs.length - 1]
    const last = props.runs[0]
    if (!first || !last) return "sem execuções"
    return `${axisLabel(first.created)} → ${axisLabel(last.created)}`
  }

  const heightFor = (run: InspectRun) => {
    const ratio = Math.log10(1 + Math.max(0, run.bytesOut)) / Math.log10(1 + maxBytes())
    return Math.round(HEIGHT_MIN + (HEIGHT_MAX - HEIGHT_MIN) * Math.max(0, Math.min(1, ratio)))
  }

  const summary = () => {
    const list = displayRuns()
    const counts = { parallel: 0, edit: 0, verify: 0, error: 0, run: 0 }
    for (const run of list) {
      if (run.status === "error") counts.error += 1
      else if (run.parallel) counts.parallel += 1
      else if (run.kind === "edit") counts.edit += 1
      else if (run.kind === "verify") counts.verify += 1
      else counts.run += 1
    }
    return `Fita de ${list.length} execuções: ${counts.parallel} em paralelo, ${counts.edit} edita, ${counts.verify} verifica, ${counts.error} erro, ${counts.run} executa.`
  }

  onMount(() => {
    const frame = requestAnimationFrame(() => setSettled(true))
    onCleanup(() => cancelAnimationFrame(frame))
  })

  let pulseTimer: number | undefined
  createEffect(
    on(
      () => props.runs[0]?.id,
      (id, previous) => {
        if (previous === undefined || id === previous) return
        setMoved(true)
        if (pulseTimer !== undefined) window.clearTimeout(pulseTimer)
        pulseTimer = window.setTimeout(() => setMoved(false), 240)
      },
    ),
  )
  onCleanup(() => {
    if (pulseTimer !== undefined) window.clearTimeout(pulseTimer)
  })

  createEffect(() => {
    const id = props.selected
    const count = displayRuns().length
    if (measureFrame !== 0) cancelAnimationFrame(measureFrame)
    if (!id || count === 0) {
      setSelectedX(null)
      return
    }
    measureFrame = requestAnimationFrame(() => {
      const tick = tickRefs.get(id)
      if (!tick || !trackRef) {
        setSelectedX(null)
        return
      }
      const trackRect = trackRef.getBoundingClientRect()
      const tickRect = tick.getBoundingClientRect()
      setSelectedX(tickRect.left - trackRect.left + tickRect.width / 2)
    })
  })
  onCleanup(() => {
    if (measureFrame !== 0) cancelAnimationFrame(measureFrame)
  })

  const showHover = (run: InspectRun, event: MouseEvent & { currentTarget: HTMLSpanElement }) => {
    const trackWidth = trackRef?.clientWidth ?? 356
    const trackRect = trackRef?.getBoundingClientRect()
    const tickRect = event.currentTarget.getBoundingClientRect()
    const raw = trackRect ? tickRect.left - trackRect.left + tickRect.width / 2 : 0
    const left = Math.max(70, Math.min(trackWidth - 70, raw))
    setHover({ run, left })
  }

  const selectNearest = (event: MouseEvent & { currentTarget: HTMLDivElement }) => {
    const list = ordered()
    if (list.length === 0 || !trackRef) return
    const rect = trackRef.getBoundingClientRect()
    const x = event.clientX - rect.left
    let bestID = ""
    let bestDistance = Number.POSITIVE_INFINITY

    for (const run of list) {
      const tick = tickRefs.get(run.id)
      if (!tick) continue
      const tickRect = tick.getBoundingClientRect()
      const center = tickRect.left - rect.left + tickRect.width / 2
      const distance = Math.abs(center - x)
      if (distance < bestDistance) {
        bestDistance = distance
        bestID = run.id
      }
    }

    if (bestID) props.onSelect(bestID)
  }

  return (
    <>
      <p class="bb-sr">{summary()}</p>
      <div class="bb-tape" onClick={selectNearest}>
        <div class="bb-tape-legend">
          <For each={LEGEND}>
            {(item) => (
              <span class={`bb-legend-item ${item.className}`} title={item.description} aria-label={item.description}>
                <span class="bb-legend-swatch" />
                {item.label}
              </span>
            )}
          </For>
        </div>

        <div class="bb-tape-track" aria-hidden="true" ref={trackRef} onMouseLeave={() => setHover(null)}>
          <For each={ordered()}>
            {(run) => (
              <span
                class="bb-tick"
                classList={{
                  "bb-tick--in": settled(),
                  "bb-tick--selected": props.selected === run.id,
                }}
                data-kind={run.kind}
                data-phase={runPhase(run)}
                data-parallel={run.parallel ? "true" : undefined}
                data-error={run.status === "error" ? "true" : undefined}
                style={`height:${heightFor(run)}px;--bb-tick:var(--bb-ph-${runPhase(run)})`}
                ref={(element) => {
                  tickRefs.set(run.id, element)
                }}
                onMouseEnter={(event) => showHover(run, event)}
              />
            )}
          </For>

          <Show when={selectedX() !== null && props.selected}>
            <span class="bb-tick-marker" style={`left:${selectedX()}px`} />
          </Show>
          <span class="bb-playhead" classList={{ "bb-playhead--moved": moved() }} />
          <Show when={hover()}>
            {(state) => (
              <span class="bb-tick-tip" style={`left:${state().left}px`}>
                <span class="bb-tick-tip-time">{formatClock(state().run.created)}</span>
                <span class="bb-tick-tip-label">{state().run.label}</span>
                <span class="bb-tick-tip-meta">
                  {state().run.calls} cham{state().run.calls === 1 ? "ada" : "adas"} ·{" "}
                  {formatBytes(state().run.bytesOut)} · {formatMs(state().run.ms)}
                </span>
              </span>
            )}
          </Show>
        </div>

        <div class="bb-tape-axis" aria-hidden="true">
          <span class="bb-tape-range">{range()}</span>
        </div>
      </div>
    </>
  )
}
