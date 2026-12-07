import type { JSX } from "solid-js"

const base = {
  width: 13,
  height: 13,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  "stroke-width": 1.25,
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
  "aria-hidden": "true",
} as const

export function PauseIcon(): JSX.Element {
  return (
    <svg {...base}>
      <path d="M5.5 3.5v9M10.5 3.5v9" />
    </svg>
  )
}

export function PlayIcon(): JSX.Element {
  return (
    <svg {...base}>
      <path d="M5.5 3.5 12 8l-6.5 4.5Z" />
    </svg>
  )
}

export function RefreshIcon(): JSX.Element {
  return (
    <svg {...base}>
      <path d="M12.8 6.1A5 5 0 1 0 13 9.6" />
      <path d="M12.8 2.8v3.3H9.5" />
    </svg>
  )
}

export function CopyIcon(): JSX.Element {
  return (
    <svg {...base}>
      <rect x="5.5" y="5.5" width="7" height="7" rx="0.5" />
      <path d="M10.5 5.5V4a.5.5 0 0 0-.5-.5H4a.5.5 0 0 0-.5.5v6a.5.5 0 0 0 .5.5h1.5" />
    </svg>
  )
}

export function CheckIcon(): JSX.Element {
  return (
    <svg {...base}>
      <path d="m3.5 8.2 2.8 2.9 6.2-6.4" />
    </svg>
  )
}

export function ChevronIcon(): JSX.Element {
  return (
    <svg {...base} width="11" height="11">
      <path d="m5.5 3.5 4.5 4.5-4.5 4.5" />
    </svg>
  )
}

export function CloseIcon(): JSX.Element {
  return (
    <svg {...base}>
      <path d="m4 4 8 8M12 4l-8 8" />
    </svg>
  )
}

export function PlusIcon(): JSX.Element {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      stroke-width="1.25"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M7 2.5v9M2.5 7h9" />
    </svg>
  )
}
