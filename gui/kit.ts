import ui from "@opencode/ui"
import { parseInline, parseMarkdown, type InlineToken } from "./lib/markdown"
import type { RunPhase } from "./theme"
import { TYPE, phaseHex } from "./theme"
import { statusLabel, statusTone } from "./lib/analysis"
import type { Run } from "./lib/model"

export function phaseColor(phase: RunPhase, dark: boolean): Color {
  return ui.hex(phaseHex(phase, dark))
}

export function pill(
  text: string,
  opts: { color?: Color; fill?: Color; mono?: boolean; size?: number } = {},
): UiNode {
  return ui.row(
    { px: 6, h: 18, radius: 9, align: "center", shrink: true, fill: opts.fill ?? "surface-2" },
    [ui.text(text, { size: opts.size ?? TYPE.label, mono: opts.mono, color: opts.color ?? "text-weak", noWrap: true })],
  )
}

export function statusPill(run: Pick<Run, "status" | "loops" | "trunc" | "parallel" | "gate">): UiNode {
  const tone = statusTone(run)
  const color = tone === "danger" ? "status-danger" : tone === "warning" ? "status-warning" : tone === "success" ? "status-success" : "text-weak"
  return pill(statusLabel(run), { color })
}

export function label(text: string, opts: { color?: Color; grow?: number } = {}): UiNode {
  return ui.text(text, { size: TYPE.label, color: opts.color ?? "text-weaker", weight: "medium", grow: opts.grow })
}

export function stat(title: string, value: string, sub?: string, color?: Color): UiNode {
  return ui.col({ gap: 1, grow: 1, minW: 90 }, [
    ui.text(title, { size: TYPE.label, color: "text-faint" }),
    ui.text(value, { size: TYPE.secondary, weight: "semibold", color, tabular: true }),
    sub ? ui.text(sub, { size: TYPE.label, color: "text-weak", truncate: true }) : null,
  ])
}

export function bar(share: number, color: Color, height = 6): UiNode {
  const pct = Math.max(0, Math.min(100, share))
  return ui.row({ w: "full", h: height, radius: height / 2, fill: "surface-3" }, [
    ui.box({ w: `${pct}%`, h: height, radius: height / 2, fill: color }),
  ])
}

export function button(
  view: View,
  text: string,
  onPress: () => void,
  opts: { icon?: IconName; variant?: ButtonVariant; size?: ControlSize; disabled?: boolean } = {},
): UiNode {
  return ui.button({
    text,
    icon: opts.icon,
    variant: opts.variant ?? "neutral",
    size: opts.size ?? "small",
    disabled: opts.disabled,
    onPress: view.Handler(() => onPress()),
  })
}

function richItems(tokens: InlineToken[], compact = false): UiRichItem[] {
  return tokens.map((token) => ({
    text: token.text,
    bold: token.bold,
    italic: token.italic,
    ...(compact ? {} : { mono: token.code }),
    weight: compact && token.code ? ("medium" as const) : undefined,
    color: compact && token.code ? ("text-strong" as const) : undefined,
    underline: token.href ? true : undefined,
    href: token.href,
  }))
}

export function md(
  view: View,
  source: string,
  opts: { size?: number; compact?: boolean; onLink?: (href: string) => void } = {},
): UiNode {
  const size = opts.size ?? TYPE.body
  const inline = (tokens: InlineToken[]) => richItems(tokens, opts.compact)
  const onLink = opts.onLink
    ? view.Handler((event: UiEvent) => {
        const href = event.path ?? event.text ?? ""
        if (href) opts.onLink?.(href)
      })
    : undefined
  return ui.col(
    { gap: opts.compact ? 8 : 6, w: "full" },
    parseMarkdown(source).map((block) => {
      switch (block.type) {
        case "heading":
          return ui.text(block.text, {
            size: opts.compact ? size + 1 : block.level <= 2 ? TYPE.title : size + 1,
            weight: "semibold",
            lineHeight: 1.3,
            wrap: true,
            w: "full",
            minW: 0,
            pt: opts.compact ? 2 : 0,
          })
        case "paragraph":
          return ui.rich(inline(parseInline(block.text)), { size, lineHeight: opts.compact ? 1.55 : 1.45, wrap: true, grow: 1, minW: 0, w: "full", onLink })
        case "quote":
          return ui.row({ gap: 6, align: "stretch", w: "full" }, [
            ui.box({ w: 2, fill: "border-weak" }),
            ui.rich(inline(parseInline(block.text)), { size, lineHeight: 1.5, color: "text-weak", wrap: true, grow: 1, minW: 0 }),
          ]) 
        case "rule":
          return ui.divider()
        case "code":
          return ui.code({ content: block.code, language: block.language || "texto", wrap: true })
        case "list":
          return ui.col(
            { gap: opts.compact ? 6 : 3, w: "full" },
            block.items.map((item, index) =>
              ui.row({ gap: 6, align: "start", w: "full" }, [
                ui.text(block.ordered ? `${index + 1}.` : "\u2022", {
                  size,
                  color: "text-faint",
                  mono: block.ordered,
                  shrink: true,
                }),
                ui.rich(inline(parseInline(item)), { size, lineHeight: opts.compact ? 1.55 : 1.45, wrap: true, grow: 1, minW: 0, onLink }),
              ]),
            ),
          )
      }
    }),
  )
}
