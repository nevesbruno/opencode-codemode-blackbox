# Changelog

## [0.8.19] - 2026-12-30

### Fixed
- Focused point on the chart stays selected when the pointer leaves, keeping the inspector and the open-run button clickable.

## [0.8.18] - 2026-12-30

### Fixed
- Interaction with the Analysis chart now reads the point index in the current event format, making the inspector show the run and the open-run button.
- Chart X axis uses at most 6 short times (HH:MM), with no overlap or clipping.

## [0.8.17] - 2026-12-29

### Fixed
- Triage text gained more breathing room: line height 1.55 in the body, extra space between paragraphs and list items, titles with their own line height and margin, and more padding in the body and responses.

## [0.8.16] - 2026-12-29

### Fixed
- DeepSeek call retries once on empty response, 429/5xx error or network failure, reports the error returned in the body and uses reasoning_content when content comes back empty.
- Resending the same question after an error reuses the user message instead of duplicating it; suggestion buttons are disabled while the response arrives.

## [0.8.15] - 2026-12-29

### Fixed
- Inline code in compact markdown no longer receives the mono property, ensuring identifiers such as functions and file names use the same font as the Triage body.

## [0.8.14] - 2026-12-29

### Changed
- Removed periodic polling from the panel: updates now come from filtered session events, load on focus, the refresh button, resume after pause and a single refresh when a dialog closes (events are suspended while the modal is open).

## [0.8.13] - 2026-12-29

### Added
- Triage history is stored per run in the app Store, survives closing and reopening the modal, with a cap of 30 runs and 60 messages.
### Changed
- Panel updates now listen to session events (session.updated, message.updated, session.idle and session.status) filtered by the open session, with short debounce; 2s polling becomes 15s reconciliation and immediate load on focus.

## [0.8.12] - 2026-12-29

### Fixed
- Backtick spans in Triage text no longer use a monospaced font and follow the same font as the body, with medium weight and stronger color.

## [0.8.11] - 2026-12-29

### Fixed
- Session event subscriptions are now created on panel focus and disconnected on close; session state and history are released when the panel or dialog closes, without accumulating connections or data between sessions.
- Loads without real change no longer increment state or force panel re-render on every cycle.
- Triage body gained horizontal and vertical breathing room, with inner margin also in specialist responses.

## [0.8.10] - 2026-12-29

### Fixed
- Polling and session events pause while a dialog is open, eliminating re-render every 2s and delay in buttons and typing.
- Triage text wraps correctly within the modal width and markdown titles use the same size and font as the rest of the interface.

## [0.8.9] - 2026-12-29

### Fixed
- Triage suggestion buttons now fill in and send the question automatically.

## [0.8.8] - 2026-12-29

### Fixed
- Triage, Metrics and Detail now have a minimum height in the scrollable body, avoiding a squashed window and clipped facts on short screens.
- Triage facts stay compact to fit on one line at the modal width.

## [0.8.7] - 2026-12-29

### Changed
- Metrics now has tabs Summary, Analysis and Runs; Analysis combines a line chart with moving average, clickable distributions, composition by phase and list, with connected selection and whole-session or selection-only scope.
- Cards, signals, strips, phases and run facts are clickable and open analysis, selection or dossier with the run highlighted.
- Detail, dossier and Triage follow the new layout: phase strip, status, clickable facts, script and output panels with copy, and direct actions.

## [0.8.6] - 2026-12-28

### Added
- Clickable Max calls card: tapping it opens and scrolls the tape to the run with the most calls in the session.

## [0.8.5] - 2026-12-28

### Fixed
- Home shows a red error strip with the affected run and a view run button when totals indicate an error.
- Tape loads up to 200 runs (RPC limit), making the loop alert appear when the looping run is in the session.
- When the loop is not in the loaded tape, home shows a summarized strip for the session total.

## [0.8.4] - 2026-12-28

### Fixed
- Loop detector ignores strings, templates and comments: code edit/write with for inside text no longer counts as a loop.
- Loop alert uses the run with the most loops and the count of the run it opens, matching the row.

## [0.8.3] - 2026-12-28

### Fixed
- Inline detail became its own row in the virtual list: when clicking view run, the run row is fully visible instead of clipped at the top.

## [0.8.2] - 2026-12-28

### Changed
- Time KPI replaced by Median commands per run of the session.
- Output KPI replaced by the number of calls of the run with the most calls in the session.
- Totals compute medianCalls and maxCalls in the SQL for the whole session.

## [0.8.1] - 2026-12-28

### Fixed
- Clicking view run in the loop alert (and in chart bars) automatically scrolls the tape to the corresponding run, with virtual list and scrollToIndex.

## [0.8.0] - 2026-12-28

### Added
- Home and Blackbox flows aligned with the approved prototype: inline detail in a card with script/output tabs, close and error banner.
- Metrics in 4 tabs (Summary, Chart, Distribution, Runs) with metric selection, clickable bars, buckets and drilldown with back.
- Triage with initial run context, suggestion chips, issue card with open on GitHub and copy, and Close button.
- Detail dialog with tabs, actions and explicit Close; collapsible subagents and loading, paused, error and empty session states.

## [0.7.0] - 2026-12-27

### Added
- Blackbox Home in dashboard style: KPIs for runs, errors, time and output, loop alert, chronological chart of duration by phase and recent tape with filters.
- Run detail in a host modal dialog with explicit title, border and Close button.

### Fixed
- Plugin manifest moved to plugin.toml at the root, where the desktop looks for the GUI.
- Auxiliary run-detail window removed; windows capability removed.

## [0.6.4] - 2026-12-27

### Fixed
- Removed duplicate Blackbox entry from the panel menu: the panel already enters through the default launcher, so the extra item in `session.panel` is gone.



## 0.6.3

- GUI unwraps the `output` envelope from `inspect` and `chat` RPC responses, so `runs`, `selected`, `expanded`, `metricRun` and `reply` are no longer undefined.
- `visibleRuns` accepts a missing list and returns an empty list; tests cover the normalizer and this case.

## 0.6.2

- Desktop sandbox compatible GUI: `format.ts` without `Intl` and without `toLocale`, with pt-BR grouping, compact notation and clock implemented locally.
- Static test blocks missing globals in psychoscript under `gui/**/*.ts`; formatting covered with exact values.

## 0.6.1

- Seminar counts only runs with `state.status = completed`; aborts stay out of metrics and appear on their own line when present.

## 0.6.0

- GUI migrated from the Electron `.cjs` bundle to GUI plugin contract 1.22: `gui/plugin.toml` + `gui/init.ts`, loaded directly by the desktop.
- `@opencode/plugin` updated to 2.6.5; Vite, Solid and the `dist/gui-experimental.cjs` bundle removed.
- Screens ported: panel with phase tape, metrics with drill-down, detail in a window, triage with seals and issue card.
- Stacked list below 840 and master-detail from 840; type scale and per-phase palette preserved.
- Server RPC unchanged, called by the GUI via `Server.RpcAsync`.
- Vite preview removed; validation by `plugin.toml` schema and typecheck against contract types.
- New tests for the markdown parser and the GUI model; 43 tests green.

## 0.5.0

- "edit without gate" counts every script with edit, write or apply_patch without a test with `exitCode`, from 1 to N calls, including the `tools["edit"]` notation.
- Removed "two sequential calls": it measures intra-script latency, not model round-trip, and infers neither dependency nor state.
- Dominant pattern requires at least 3 occurrences.

## 0.4.2

- Insight capture in `codemode-insights.jsonl`, with rotation at 2 MB and isolated write failure.
- Periodic seminar in `scripts/seminar.ts`, with metrics by family, fixed buckets and fallback to scripts.
- `docs/harness-log.md` and real report in `docs/seminar`.

## 0.4.1

- 32px facts strip on the sheet, read from the run: calls, tools, duration and gate.
- Prompt enforces a list in all sections, tool names in inline code and at most 3 sentences.
- Response typography at 16/14.5, 16px fade in the footer and 348x480 sheet in 380 with a single-line header.

## 0.4.0

- Custom markdown renderer, no raw HTML: headings, bold, italic, code, lists, quote and links.
- 440x560 sheet in 785 and 300x480 in 380, expand to 92% and back, 20% veil behind.
- Per-phase palette across the entire panel: chips, badges, seals, ticks and metric traces.
- Specialist prompt in short sections, with final captures of real responses.
- Markdown tests and `final14` visual verification.

## 0.3.2

- Fixes the triage RPC that returned 500 when there was no conversation summary.

## 0.3.1

- Dossier with immutable facts block for calls and tools.
- Prompt corrects numbers diverging from the question and does not contradict the dossier.
- Real capture path in the preview, keeping the mock only in tests.

## 0.3.0

- Triage in a floating bubble in the detail, with a draggable 380x520 sheet.
- Detail takes the full width; conversation in memory per run.
- Three-level Escape, round-trip focus, Enter and Shift+Enter.
- Sheet position limited to the panel and the overlay header.

## 0.2.0

- Per-run triage in the detail, with a DeepSeek specialist and read-only dossier.
- `chat` RPC with summarized history, 30 s timeout and structured return.
- Issues ready for GitHub with labels `feature`, `correcao`, `bug` and `triagem`.
- Internal overlay in the panel, without depending on the host dialog.
- Scale adjustment to the host, tape, footer and row.

## 0.1.0

- Initial version of the Blackbox panel.
- `inspect` RPC, read-only reading and side panel.
