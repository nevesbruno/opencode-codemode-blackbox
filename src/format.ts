const number = new Intl.NumberFormat("pt-BR")
const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 })
const decimals = new Map<number, Intl.NumberFormat>()

function decimal(value: number, digits: number): string {
  let formatter = decimals.get(digits)
  if (!formatter) {
    formatter = new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
    decimals.set(digits, formatter)
  }
  return formatter.format(value)
}

export function formatBytes(value: number): string {
  const bytes = Number.isFinite(value) ? Math.max(0, value) : 0
  if (bytes < 1024) return `${number.format(Math.round(bytes))} B`
  if (bytes < 1024 * 1024) {
    const kb = bytes / 1024
    return `${decimal(kb, kb < 100 ? 1 : 0)} KB`
  }
  if (bytes < 1024 * 1024 * 1024) {
    const mb = bytes / (1024 * 1024)
    return `${decimal(mb, mb < 100 ? 1 : 0)} MB`
  }
  return `${decimal(bytes / (1024 * 1024 * 1024), 1)} GB`
}

export function formatMs(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "em curso"
  if (value < 1000) return `${number.format(Math.round(value))} ms`
  if (value < 60_000) return `${decimal(value / 1000, value < 10_000 ? 1 : 0)} s`
  const minutes = Math.floor(value / 60_000)
  const seconds = Math.round((value % 60_000) / 1000)
  return `${number.format(minutes)}m ${number.format(seconds)}s`
}

export function formatTokens(value: number): string {
  const tokens = Number.isFinite(value) ? Math.max(0, value) : 0
  return compact.format(tokens)
}

export function formatCost(value: number): string {
  const cost = Number.isFinite(value) ? Math.max(0, value) : 0
  if (cost === 0) return "US$ 0"
  return `US$ ${decimal(cost, 4)}`
}

export function formatClock(value: number): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "--:--:--"
  return date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
}

export function formatAge(value: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - value) / 1000))
  if (seconds < 60) return `${number.format(seconds)}s`
  if (seconds < 3600) return `${number.format(Math.floor(seconds / 60))}m`
  if (seconds < 86_400) return `${number.format(Math.floor(seconds / 3600))}h`
  return `${number.format(Math.floor(seconds / 86_400))}d`
}

export function compactCount(value: number): string {
  return number.format(Math.max(0, Math.round(value)))
}

export function formatAverage(value: number): string {
  return decimal(Number.isFinite(value) ? Math.max(0, value) : 0, 1)
}

export function formatPercent(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0
  return `${number.format(Math.round(safe))}%`
}

export function formatHourMinute(value: number): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "--:--"
  return date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
}

export function formatBytesParts(value: number): { number: string; unit: string } {
  const text = formatBytes(value)
  const index = text.lastIndexOf(" ")
  if (index < 0) return { number: text, unit: "" }
  return { number: text.slice(0, index), unit: text.slice(index + 1) }
}

export function formatTokensParts(value: number): { number: string; unit: string } {
  const text = formatTokens(value)
  const index = text.lastIndexOf(" ")
  if (index < 0) return { number: text, unit: "" }
  return { number: text.slice(0, index), unit: text.slice(index + 1) }
}
