// Escala tipográfica e paleta por fase do Blackbox.
export const TYPE = {
  body: 15,
  meta: 13,
  label: 12,
  hero: 32,
  secondary: 21,
  code: 14,
  title: 18,
} as const

export type RunPhase = "discover" | "edit" | "verify" | "error" | "neutral"

export const PHASE_LABEL: Record<RunPhase, string> = {
  discover: "descoberta",
  edit: "edição",
  verify: "verificação",
  error: "erro",
  neutral: "neutro",
}

const DARK: Record<RunPhase, string> = {
  discover: "#8fa3b8",
  edit: "#a48ad6",
  verify: "#e8b45a",
  error: "#e0708a",
  neutral: "#8b8a83",
}

const LIGHT: Record<RunPhase, string> = {
  discover: "#5f7d99",
  edit: "#7a5fa8",
  verify: "#8a6320",
  error: "#b23a55",
  neutral: "#6a6a63",
}

export function phaseHex(phase: RunPhase, dark = true): string {
  return (dark ? DARK : LIGHT)[phase]
}
