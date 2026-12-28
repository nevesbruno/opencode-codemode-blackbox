const COMPACT_UNITS = ["mil", "mi", "bi", "tri"]

function group(digits: string): string {
  let out = ""
  for (let index = 0; index < digits.length; index += 1) {
    if (index > 0 && (digits.length - index) % 3 === 0) out += "."
    out += digits[index]
  }
  return out
}

function plain(value: number): string {
  if (Number.isNaN(value)) return "NaN"
  if (value === Infinity) return "∞"
  if (value === -Infinity) return "-∞"
  const sign = value < 0 ? "-" : ""
  return sign + group(String(Math.round(Math.abs(value))))
}

function decimal(value: number, digits: number): string {
  if (!Number.isFinite(value)) return plain(value)
  const sign = value < 0 ? "-" : ""
  const fixed = Math.abs(value).toFixed(digits)
  if (fixed.includes("e")) return plain(value)
  const dot = fixed.indexOf(".")
  const whole = dot < 0 ? fixed : fixed.slice(0, dot)
  const fraction = dot < 0 ? "" : fixed.slice(dot + 1)
  return `${sign}${group(whole)}${digits > 0 ? `,${fraction}` : ""}`
}

function compact(value: number): string {
  if (!Number.isFinite(value)) return plain(value)
  if (Math.abs(value) < 1000) return plain(value)
  let scaled = value / 1000
  let unit = 0
  while (Math.abs(Math.round(scaled * 10) / 10) >= 1000 && unit < COMPACT_UNITS.length - 1) {
    scaled /= 1000
    unit += 1
  }
  return `${decimal(scaled, 1)} ${COMPACT_UNITS[unit]}`
}

function pad(value: number): string {
  return String(value).padStart(2, "0")
}

export function formatBytes(value: number): string {
  const bytes = Number.isFinite(value) ? Math.max(0, value) : 0
  if (bytes < 1024) return `${plain(Math.round(bytes))} B`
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
  if (value < 1000) return `${plain(Math.round(value))} ms`
  if (value < 60_000) return `${decimal(value / 1000, value < 10_000 ? 1 : 0)} s`
  const minutes = Math.floor(value / 60_000)
  const seconds = Math.round((value % 60_000) / 1000)
  return `${plain(minutes)}m ${plain(seconds)}s`
}

export function formatMsParts(value: number | null): { number: string; unit: string } {
  if (value === null || !Number.isFinite(value)) return { number: "em curso", unit: "" }
  const text = formatMs(value)
  const index = text.lastIndexOf(" ")
  if (index < 0) return { number: text, unit: "" }
  return { number: text.slice(0, index), unit: text.slice(index + 1) }
}

export function formatTokens(value: number): string {
  const tokens = Number.isFinite(value) ? Math.max(0, value) : 0
  return compact(tokens)
}

export function formatCost(value: number): string {
  const cost = Number.isFinite(value) ? Math.max(0, value) : 0
  if (cost === 0) return "US$ 0"
  return `US$ ${decimal(cost, 4)}`
}

export function formatClock(value: number): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "--:--:--"
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export function formatAge(value: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - value) / 1000))
  if (seconds < 60) return `${plain(seconds)}s`
  if (seconds < 3600) return `${plain(Math.floor(seconds / 60))}m`
  if (seconds < 86_400) return `${plain(Math.floor(seconds / 3600))}h`
  return `${plain(Math.floor(seconds / 86_400))}d`
}

export function compactCount(value: number): string {
  return plain(Math.max(0, Math.round(value)))
}

export function formatAverage(value: number): string {
  return decimal(Number.isFinite(value) ? Math.max(0, value) : 0, 1)
}

export function formatPercent(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0
  return `${plain(Math.round(safe))}%`
}

export function formatHourMinute(value: number): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "--:--"
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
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