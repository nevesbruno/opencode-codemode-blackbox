# Blackbox GUI migration

## Before and after

| Before | After |
| --- | --- |
| `@opencode/plugin/gui` (Electron) with `Plugin.define` | `@opencode/plugin` 2.6.5 with `plugin.defineWindow` |
| Solid GUI in `src/gui.tsx` + `src/gui/` compiled by Vite | `gui/` loaded directly by the desktop, no build |
| `dist/gui-experimental.cjs` exported at `./gui-experimental` | `plugin.toml` at the root exported at `./gui-experimental` |
| CSS injected by `Style` | `ui.*` nodes, semantic tokens and `ui.hex` for the per-phase palette |
| `ctx.client.rpc(CodemodePanel)` | `Server.RpcAsync("codemode-panel", method, input)` with `server-rpc` |
| `ctx.layout.open/state` | `Layout` service (`OpenPanel`, `PanelState`) |
| `ctx.system.openExternal` | `System.OpenExternal` |
| `ctx.sessions.current()` | `Sessions.Routed()` |
| `Panel`, `Command` | `ctx.AddPanel`, `ctx.AddCommand` (the panel already enters through the default launcher) |
| Metrics overlay internal to the panel | `ctx.AddDialog` + `Dialog.Open` |
| Draggable triage sheet inside the panel | host `ctx.AddDialog` |
| Detail taking over the panel | master-detail from 840, inline below the row on narrow widths and modal dialog on the expand button |

## Contract

- GUI: contract `1.22`, declared in `plugin.toml` at the root and validated against
  `node_modules/@opencode/plugin/gui-experimental/plugin.schema.json`.
- Server: RPC `codemode-panel` unchanged in `src/rpc.ts`.
- Capabilities: `server-rpc` (call inspect and chat). The detail uses a host modal dialog.
- Store: `panel-ui` stores filter and pause.

## What was not ported

- Triaging sheet drag: contract 1.22 leaves position, focus and disposal of the dialog to the host; there is no API to drag the sheet.
- Expand handle to 92%: replaced by the dialog `tall` size.
- Confining the sheet to the overlay header: the dialog belongs to the window, not the panel.
- Number tween animation: the declarative tree does not expose its own per-frame animation; values update directly.
- Standalone Vite preview: not portable to the declarative tree; removed with `vite.config.ts` and `preview/`.
- `.cjs` bundle: removed along with Vite and Solid; the desktop no longer loads the legacy format.
- Markdown to HTML: `renderMarkdown` is kept for tests and copy, but the GUI uses `parseMarkdown` + `ui.rich`/`ui.code` nodes.

## Reload

**Settings > Extensions > Plugins > Blackbox > Reload**, or save a file with the
desktop open in `--plugin-hot`. Restarting the desktop or the service is not required.

## Equivalences that were renamed

- Region: `PanelSpec.pane = "side"` and `width = 380`.
- List: stacked layout below 840 points and master-detail from 840.
- Type scale: body 15, meta 13, label 12, hero 32, secondary 21, code 14, title 18.
- Palette: steel on discovery, violet on edit, amber on verification, pink on error, neutral on the rest.
