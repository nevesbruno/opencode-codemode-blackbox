# opencode-codemode-blackbox

OpenCode Desktop side panel to observe Code Mode usage per session.

- Reads SQLite in read-only mode, with no collector and no writes.
- Refreshes on session events and by 2 s polling while the tab is focused and not paused.
- RPC `codemode-panel.inspect`, with full script and output for the detail view.
- RPC `codemode-panel.chat`, per-run specialist with a read-only dossier and issues.
- `Blackbox` tab in `side`, 380 px, with a command and launcher of its own.

## Structure

- `src/inspect.ts`: read-only SQLite queries and whole-session aggregation.
- `src/rpc.ts` and `src/index.ts`: RPC contract and registration.
- `src/chat.ts`, `src/triage.ts`, `src/insights.ts`: specialist, dossier and insight capture.
- `plugin.toml` (root) and `gui/init.ts`: GUI plugin on contract 1.22, loaded directly by the desktop.
- `gui/panel.ts`, `gui/metrics.ts`, `gui/detail.ts`, `gui/triage.ts`, `gui/tape.ts`: screens.
- `gui/lib/`: markdown, formatters, metrics model, dashboard (`home.ts`) and phases (pure logic, tested).
- `tests/`: server and GUI pure logic tests.

## Validation

```bash
bun test
bun run typecheck
bun run validate:gui
```

`typecheck` runs the server tsconfig and the GUI tsconfig against the contract
1.22 types in `node_modules/@opencode/plugin/gui-experimental`. `validate:gui` checks
`plugin.toml` against `plugin.schema.json`.

## Reload

After installing or changing the `gui/` folder, open
**Settings > Extensions > Plugins**, find `Blackbox` and use **Reload** (or
keep the desktop running with `--plugin-hot` to reload when a file is saved).
There is no need to restart the desktop or the server.

## Package self-reference

The SDK local plugin resolver uses `name/subpath`. The link
`node_modules/codemode-panel -> ..` is required for the host to see
`features.rpc` and `features.gui`. The `scripts/link-self.mjs` script recreates the link
and runs on `postinstall`.

## Home

The tab opens in dashboard style:

- 2x2 KPIs: Runs (total, unique and single-call share), Errors (errors, loops and truncated), Median commands per run of the whole session (`medianCalls` in SQL) and Max calls of the run with the most calls in the session (`maxCalls` in SQL).
- Clickable loop alert: shows the run with the most loops and opens/focuses its row, scrolling the tape to it.
- Chronological chart of duration by phase with clickable bars and a legend.
- Recent tape as a virtual list (`ui.virtualList` + `scrollToIndex`), with filters all / 1 call / errors, pause, refresh and metrics.
- Inline detail on narrow widths (card below the selected row) and master-detail from 840 px, with script/output tabs, error banner, close, expand, metrics and triage.
- Collapsible direct subagents and loading, paused, read error and empty session states.

## Reading

`inspect` opens the database with `{ readonly: true }`, applies `PRAGMA query_only = ON`
and closes the connection at the end. There is no `INSERT`, `UPDATE`, `DELETE`, `CREATE` or
write transaction in the code.

## Triage

In the run detail, a 52 px bubble with a counter opens the `triage` sheet,
a host dialog with a `Close` button, the run context message, always
available suggestion chips, an issue card with open on GitHub and copy, and a
send field; the specialist reads the run dossier: session, agent, calls, loops,
parallelism, gate, bytes, duration, status, tools, script up to 4 KB and output up to 2 KB,
always with explicit truncation. The session context includes totals, single-call
rate, average and range of run.

The specialist answers questions based on the dossier and, when the subject is a request,
returns an issue with title, markdown body and label. The dossier opens with the
immutable facts of `calls` and `tools`; the prompt forbids contradicting those
numbers and requires correcting the question when it cites another value. The
`open issue` button uses `System.OpenExternal` to open
`nevesbruno/opencode-codemode-blackbox/issues/new` with the issue ready, truncated to
fit in 7 KB. No key is logged.

Responses go through a custom renderer: `parseMarkdown` splits blocks and
`parseInline` splits bold, italic, code and links, and the GUI builds
`ui.rich`/`ui.code` nodes without raw HTML. The facts strip right below the header
shows calls, tools, duration, output, gate and status read from the run, with
color by phase. The per-phase palette colors lines, ticks and seals: discover in steel,
modify in violet, validate in amber, error in red-pink and neutral in gray.

## Metrics

The `metrics` button opens a host modal dialog with four tabs:
Summary (runs, calls, errors, duration, output, parallel/gate),
Chart (selectable metric among calls, duration and output, with clickable
bars), Distribution (buckets 1, 2 to 3, 4 to 10, 11 or more) and Runs.
Clicking a bar or row opens the drilldown with `back to metrics`, facts,
script/output tabs and `expand`.

The run detail (`expand` button) is a host modal dialog with a
header, facts, script/output tabs, metrics/triage actions and a
`Close` button tied to `Dialog.Close`.

## Seminar

Each successful specialist response adds a line to
`~/.local/share/opencode/codemode-insights.jsonl`, with session, run, question,
answer and summarized issue. The file rotates to `.1` when it exceeds 2 MB and
a write failure does not affect the response.

`bun scripts/seminar.ts` reads the last two weeks from the JSONL and the database in
read-only mode, compares the last 7 days with the previous 7 by agent and writes
`docs/seminar/YYYY-MM-DD.md`. With no insights, the analysis falls back to database scripts.
The report is a suggestion and does not change contract, guard or config.

The conversation stays tied to the run: reopening keeps the history and switching runs
clears the conversation. The client keeps the summary and the 8 most recent messages, and the
server summarizes the overflow when the history exceeds 12 messages.


## Code documentation

- `README.md` (Structure section): map of server, GUI and test modules.
- [`docs/gui-migration.md`](docs/gui-migration.md): GUI migration and plugin contract.
- [`docs/harness-log.md`](docs/harness-log.md): record of harness decisions and runs.

The collaboration process requires documentation: every behavior or API
change updates `README.md`, `docs/` and `CHANGELOG.md` in the same PR.

## Contributing

Contributions follow [CONTRIBUTING.md](CONTRIBUTING.md) and the
[code of conduct](https://www.contributor-covenant.org/version/2/1/code_of_conduct/).

## License

Project under the [MIT license](LICENSE). Copyright (c) 2026 Bruno Neves.
