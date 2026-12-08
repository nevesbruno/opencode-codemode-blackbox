export const styles = `
.bb-root,
.bb-adv-modal {
  --bb-amber-fill: #e8b45a;
  --bb-amber-ink: var(--v2-state-fg-warning, light-dark(#7a5320, #e8b45a));
  --bb-error: var(--v2-state-fg-danger, #e06c75);
  --bb-text: var(--v2-text-text-base, #e8e8e8);
  --bb-muted: var(--v2-text-text-muted, #9b9b9b);
  --bb-faint: var(--v2-text-text-faint, #6f6f6f);
  --bb-border: var(--v2-border-border-muted, rgba(128, 128, 128, 0.24));
  --bb-border-strong: var(--v2-border-border-strong, rgba(128, 128, 128, 0.42));
  --bb-layer: var(--v2-background-bg-layer-01, transparent);
  --bb-layer-2: var(--v2-background-bg-layer-02, #202020);
  --bb-single: #8a8a8a;
  --bb-rail: #6a6a6a;
  --bb-verify: light-dark(#3f6e6e, #5f9191);
  --bb-ph-discover: light-dark(#5f7d99, #8fa3b8);
  --bb-ph-edit: light-dark(#7a5fa8, #a48ad6);
  --bb-ph-verify: light-dark(#8a6320, #e8b45a);
  --bb-ph-error: light-dark(#b23a55, #e0708a);
  --bb-ph-neutral: light-dark(#6a6a63, #8b8a83);
  --bb-link: light-dark(#2f6f6a, #6fc2b8);
  --bb-mono: var(--font-family-mono, ui-monospace, "SFMono-Regular", "Cascadia Mono", "Menlo", monospace);
}

.bb-root {
  position: relative;
  box-sizing: border-box;
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding-bottom: 6px;
  overflow: hidden;
  background: transparent;
  color: var(--bb-text);
  font-family: inherit;
  font-size: 14px;
  line-height: 20px;
  -webkit-font-smoothing: antialiased;
}

.bb-adv-modal {
  color: var(--bb-text);
  font-family: var(--bb-mono);
  font-size: 14px;
  line-height: 20px;
  -webkit-font-smoothing: antialiased;
}

.bb-root *,
.bb-root *::before,
.bb-root *::after {
  box-sizing: border-box;
}

.bb-root button {
  font-family: inherit;
}

.bb-root:focus-visible {
  outline: 1px solid var(--bb-amber-ink);
  outline-offset: 1px;
}

.bb-root button:focus-visible,
.bb-root [tabindex]:focus-visible {
  outline: 1px solid var(--bb-amber-ink);
  outline-offset: 1px;
}

.bb-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  clip-path: inset(50%);
  overflow-wrap: anywhere;
  white-space: normal;
  word-break: break-word;
  border: 0;
}

/* header */

.bb-head {
  flex: 0 0 auto;
  height: auto;
  padding: 8px 12px 8px;
  border-bottom: 1px solid var(--bb-border);
}

.bb-head-top {
  display: flex;
  min-height: 18px;
  align-items: center;
  justify-content: space-between;
  height: auto;
}

.bb-wordmark {
  color: var(--bb-text);
  font-family: var(--bb-mono);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.2em;
  line-height: 1;
}

.bb-state {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.1em;
  line-height: 1;
  white-space: nowrap;
}

.bb-state[data-tone="live"] {
  color: var(--bb-amber-ink);
}

.bb-state[data-tone="live"] .bb-live {
  background: var(--bb-amber-ink);
}

.bb-state[data-tone="error"] {
  color: var(--bb-error);
}

.bb-state--button {
  position: relative;
  cursor: pointer;
}

.bb-state--button::after {
  content: "";
  position: absolute;
  inset: -8px -8px;
}

.bb-retry {
  margin-left: 2px;
  border-bottom: 1px solid currentColor;
  font-size: 12px;
  letter-spacing: 0.06em;
  text-transform: lowercase;
}

.bb-live {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  flex: 0 0 auto;
}

.bb-state[data-tone="muted"] .bb-live {
  background: var(--bb-faint);
}

.bb-live--breath {
  animation: bb-breathe 1.8s ease-in-out infinite;
}

.bb-title-row {
  display: flex;
  min-width: 0;
  min-height: 19px;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 7px;
  height: auto;
  margin-top: 3px;
}

.bb-title {
  min-width: 0;
  color: var(--bb-text);
  font-size: 16px;
  font-weight: 500;
  letter-spacing: -0.005em;
  line-height: 22px;
  overflow-wrap: anywhere;
  white-space: normal;
}

.bb-agent {
  flex: 0 0 auto;
  padding: 1px 4px;
  border: 1px solid var(--bb-border);
  border-radius: 2px;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12px;
  letter-spacing: 0.02em;
  line-height: 16px;
  text-transform: none;
  white-space: normal;
}

.bb-metrics {
  display: grid;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0;
  margin-top: 5px;
  overflow: hidden;
  border: 1px solid var(--bb-border);
  border-radius: 2px;
  background: color-mix(in srgb, var(--bb-text) 3%, transparent);
}

.bb-metric {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 44px;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  gap: 2px;
  padding: 8px;
  border: 0;
  border-left: 1px solid var(--bb-border);
  border-top: 1px solid var(--bb-border);
  border-radius: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  text-align: left;
  transition: background-color 90ms linear, box-shadow 90ms linear;
}

.bb-metric:nth-child(2n) {
  border-left: 1px solid var(--bb-border);
}

.bb-metric:nth-child(n+3) {
  border-top: 1px solid var(--bb-border);
}

.bb-metric:first-child {
  border-left: 0;
  border-top: 0;
}

.bb-metric:nth-child(2) {
  border-top: 0;
}

.bb-metric:nth-child(3) {
  border-left: 0;
}

.bb-metric:nth-child(5) {
  grid-column: span 2;
  border-left: 0;
}

.bb-metric:hover,
.bb-metric:focus-visible {
  background: color-mix(in srgb, var(--bb-text) 8%, transparent);
  box-shadow: inset 0 -1px 0 var(--bb-amber-ink);
}

.bb-metric:focus-visible {
  outline: 1px solid var(--bb-amber-ink);
  outline-offset: -1px;
}

.bb-metric:disabled {
  opacity: 0.5;
  cursor: default;
}

.bb-metric[data-metric="exec"] { --bb-tone: var(--bb-ph-discover); }
.bb-metric[data-metric="one"] { --bb-tone: var(--bb-ph-neutral); }
.bb-metric[data-metric="average"] { --bb-tone: var(--bb-ph-edit); }
.bb-metric[data-metric="output"] { --bb-tone: var(--bb-ph-verify); }
.bb-metric[data-metric="errors"] { --bb-tone: var(--bb-ph-error); }

.bb-metric-label {
  padding-right: 0;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.06em;
  line-height: 16px;
  white-space: nowrap;
}

.bb-metric-label::before {
  content: "";
  display: inline-block;
  width: 10px;
  height: 2px;
  margin-right: 6px;
  background: var(--bb-tone, var(--bb-ph-neutral));
  vertical-align: middle;
}

.bb-metric-line {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 0;
  row-gap: 0;
}

.bb-metric-value {
  color: var(--bb-text);
  font-family: var(--bb-mono);
  font-size: 21px;
  font-variant-numeric: tabular-nums;
  font-weight: 500;
  letter-spacing: -0.03em;
  line-height: 26px;
  white-space: nowrap;
}

.bb-metric[data-metric="exec"] .bb-metric-value {
  font-size: 32px;
  line-height: 36px;
}

.bb-metric-sub {
  margin-left: 5px;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
}

.bb-metric-unit {
  margin-left: 8px;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  line-height: 16px;
  white-space: nowrap;
}

.bb-unit {
  margin-left: 8px;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 16px;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  white-space: nowrap;
}

.bb-unit--foot {
  margin-left: 5px;
}

.bb-metric-value--text {
  letter-spacing: -0.02em;
  line-height: 26px;
}

.bb-metrics-hint {
  display: none;
}

.bb-metric-value--error {
  color: var(--bb-error);
}

.bb-head-detail {
  display: none;
}

/* tape */

.bb-tape {
  position: relative;
  display: flex;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  flex: 0 0 auto;
  height: auto;
  flex-direction: column;
  gap: 6px;
  padding: 5px 12px 4px;
  overflow-x: clip;
  border-bottom: 1px solid var(--bb-border);
  cursor: pointer;
}

.bb-tape-legend {
  display: flex;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  min-height: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 16px;
  overflow-x: clip;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12.8px;
  letter-spacing: 0.04em;
  line-height: 1.3;
}

.bb-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.bb-legend-swatch {
  width: 14px;
  height: 8px;
  flex: 0 0 auto;
  border-radius: 1px;
  background: var(--bb-faint);
}

.bb-legend--par .bb-legend-swatch {
  background: var(--bb-amber-ink);
}

.bb-legend--edit .bb-legend-swatch {
  background: var(--bb-text);
}

.bb-legend--verify .bb-legend-swatch {
  background: var(--bb-verify);
}

.bb-legend--error .bb-legend-swatch {
  background: var(--bb-error);
}

.bb-legend--run .bb-legend-swatch {
  background: var(--bb-faint);
}

.bb-tape-track {
  position: relative;
  display: flex;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  flex: 0 0 30px;
  height: 30px;
  min-height: 0;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0;
  padding: 0 8px;
  overflow: hidden;
}

.bb-tape-track::after {
  content: "";
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 1px;
  background: var(--bb-border);
}

.bb-tick {
  position: relative;
  z-index: 1;
  flex: 0 0 2px;
  width: 2px;
  min-width: 2px;
  max-width: 2px;
  min-height: 3px;
  background: var(--bb-tick, var(--bb-faint));
  transform-origin: bottom;
}

.bb-tick--dense {
  flex: 0 0 1px;
  width: 1px;
}

.bb-tick--in {
  animation: bb-tick-in 180ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
}

.bb-tick[data-phase="discover"] { background: var(--bb-ph-discover); }
.bb-tick[data-phase="edit"] { background: var(--bb-ph-edit); }
.bb-tick[data-phase="verify"] { background: var(--bb-ph-verify); }
.bb-tick[data-phase="error"] { background: var(--bb-ph-error); }
.bb-tick[data-phase="neutral"] { background: var(--bb-ph-neutral); }

.bb-tick[data-parallel="true"] {
  background: var(--bb-amber-ink);
}

.bb-tick[data-error="true"] {
  background: var(--bb-ph-error);
}

.bb-tick--selected {
  flex: 0 0 2px;
  width: 2px;
  min-width: 2px;
  background: var(--bb-tick, var(--bb-text));
}

.bb-tick--selected::after {
  content: "";
  position: absolute;
  top: 0;
  left: 50%;
  width: 6px;
  height: 2px;
  background: var(--bb-text);
  transform: translateX(-50%);
}

.bb-tick-marker {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 4;
  width: 2px;
  background: var(--bb-text);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.65);
  pointer-events: none;
  transform: translateX(-1px);
}

.bb-tick-marker::before {
  content: "";
  position: absolute;
  top: 0;
  left: 50%;
  width: 0;
  height: 0;
  border-right: 3px solid transparent;
  border-left: 3px solid transparent;
  border-top: 6px solid var(--bb-text);
  filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.85));
  transform: translateX(-50%);
}

.bb-playhead {
  position: absolute;
  z-index: 2;
  right: 3px;
  bottom: 0;
  width: 1px;
  height: 100%;
  background: var(--bb-muted);
  transition: opacity 220ms linear;
}

.bb-playhead--moved {
  opacity: 0.35;
}

.bb-tape-axis {
  display: flex;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  min-height: 18px;
  align-items: center;
  justify-content: center;
  overflow-x: clip;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 13.6px;
  letter-spacing: 0.02em;
  line-height: 1.2;
  text-transform: none;
}

.bb-tape-axis-empty {
  color: var(--bb-muted);
}

.bb-tick-tip {
  position: absolute;
  bottom: calc(100% + 5px);
  z-index: 8;
  display: flex;
  width: max-content;
  max-width: 360px;
  flex-direction: column;
  gap: 1px;
  padding: 5px 7px;
  border: 1px solid var(--bb-border-strong);
  border-radius: 2px;
  background: var(--bb-layer-2);
  pointer-events: none;
  transform: translateX(-50%);
}

.bb-tick-tip-time {
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12.8px;
  letter-spacing: 0.06em;
}

.bb-tick-tip-label {
  max-width: 300px;
  color: var(--bb-text);
  font-family: var(--bb-mono);
  font-size: 14.4px;
  overflow-wrap: anywhere;
  white-space: normal;
}

.bb-tick-tip-meta {
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12.8px;
  white-space: nowrap;
}

/* toolbar */

.bb-toolbar {
  display: flex;
  flex: 0 0 auto;
  min-height: 44px;
  height: auto;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 8px;
  padding: 4px 8px 4px 12px;
  border-bottom: 1px solid var(--bb-border);
}

.bb-filters {
  position: relative;
  display: grid;
  width: 100%;
  max-width: 300px;
  min-width: 0;
  min-height: 38px;
  height: auto;
  flex: 1 1 240px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.bb-filter-indicator {
  position: absolute;
  top: 1px;
  bottom: 1px;
  left: 1px;
  width: calc((100% - 2px) / 3);
  border: 1px solid var(--bb-border-strong);
  border-radius: 2px;
  background: color-mix(in srgb, var(--bb-text) 7%, transparent);
  transform: translateX(calc(var(--bb-filter-index, 0) * 100%));
  transition: transform 160ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.bb-filter {
  position: relative;
  z-index: 1;
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: center;
  padding: 0 6px;
  border: 0;
  background: transparent;
  color: var(--bb-muted);
  cursor: pointer;
  font-family: var(--bb-mono);
  font-size: 13.6px;
  font-weight: 500;
  letter-spacing: 0.06em;
  line-height: 1;
  white-space: nowrap;
}

.bb-filter:hover {
  color: var(--bb-text);
}

.bb-filter[aria-pressed="true"] {
  color: var(--bb-text);
}

.bb-toolbar-right {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 2px;
}

.bb-count {
  margin-right: 4px;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 14.4px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}

.bb-icon-button {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: var(--bb-muted);
  cursor: pointer;
  transition: background-color 90ms linear, color 90ms linear, opacity 90ms linear;
}

.bb-icon-button:hover {
  background: color-mix(in srgb, var(--bb-text) 4%, transparent);
  color: var(--bb-text);
}

.bb-icon-button[aria-pressed="true"] {
  color: var(--bb-amber-ink);
}

.bb-icon-button--fetching {
  color: var(--bb-amber-ink);
}

.bb-icon-button--fetching svg {
  animation: bb-spin 800ms linear infinite;
}

/* body and list */

.bb-body {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}

.bb-list {
  height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-color: var(--bb-border-strong) transparent;
  scrollbar-width: thin;
}

.bb-list::-webkit-scrollbar {
  width: 4px;
}

.bb-list::-webkit-scrollbar-thumb {
  background: var(--bb-border-strong);
}

.bb-run {
  position: relative;
  border-bottom: 1px solid var(--bb-border);
}

.bb-run::before {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 2px;
  background: var(--bb-rail);
  pointer-events: none;
  z-index: 2;
}

.bb-run--error::before {
  opacity: 1;
}

.bb-run--selected {
  background: color-mix(in srgb, var(--bb-phase) 7%, transparent);
}

.bb-run--selected::before {
  background: var(--bb-phase);
  opacity: 1;
}

.bb-row {
  display: grid;
  width: 100%;
  min-height: 72px;
  height: auto;
  grid-template-columns: max-content minmax(0, 1fr) 16px;
  grid-template-rows: auto auto;
  align-content: center;
  align-items: center;
  gap: 3px 8px;
  padding: 6px 12px 8px 14px;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  text-align: left;
  transition: background-color 90ms linear;
}

.bb-row:hover {
  background: color-mix(in srgb, var(--bb-phase) 4%, transparent);
}

.bb-time {
  grid-column: 1;
  grid-row: 1;
  align-self: start;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  line-height: 16px;
  white-space: nowrap;
  transition: color 90ms linear;
}

.bb-row:hover .bb-time,
.bb-run--selected .bb-time {
  color: var(--bb-text);
}

.bb-line1 {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  grid-column: 2;
  grid-row: 1;
  align-items: center;
  gap: 2px 8px;
}

.bb-line2 {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  grid-column: 2;
  grid-row: 2;
  align-items: center;
  gap: 3px 8px;
  font-size: 12px;
  line-height: 16px;
}

.bb-label {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--bb-text);
  font-family: var(--bb-mono);
  font-size: 15px;
  font-weight: 450;
  letter-spacing: 0;
  line-height: 20px;
  overflow-wrap: anywhere;
  white-space: normal;
}

.bb-run--error .bb-label {
  color: var(--bb-error);
}

.bb-tool-chip {
  display: inline-block;
  margin-right: 2px;
  padding: 0 4px;
  border: 1px solid color-mix(in srgb, var(--bb-phase) 42%, transparent);
  border-radius: 4px;
  background: color-mix(in srgb, var(--bb-phase) 9%, transparent);
  color: var(--bb-phase);
  font-family: var(--bb-mono);
  font-size: 11px;
  letter-spacing: 0.05em;
  line-height: 15px;
  vertical-align: 1px;
}

.bb-badges {
  display: flex;
  flex: 0 1 auto;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 6px;
}

.bb-badge {
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12px;
  letter-spacing: 0.04em;
  line-height: 16px;
  text-transform: none;
  white-space: nowrap;
}

.bb-badge--amber {
  color: var(--bb-amber-ink);
}

.bb-badge--calls {
  padding: 0 5px;
  border: 1px solid color-mix(in srgb, var(--bb-phase) 32%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--bb-phase) 7%, transparent);
  color: var(--bb-phase);
}

.bb-bytes {
  flex: 0 0 auto;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.01em;
  line-height: 16px;
  white-space: nowrap;
}

.bb-bytes--wide {
  display: inline;
  font-size: 12px;
  line-height: 16px;
}

.bb-bytes--narrow {
  display: none;
}

.bb-duration {
  flex: 0 0 auto;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0;
  line-height: 16px;
  white-space: nowrap;
}

.bb-meta-sep {
  flex: 0 0 auto;
  color: var(--bb-faint);
  font-family: var(--bb-mono);
  font-size: 12px;
  line-height: 16px;
}

.bb-chevron {
  display: grid;
  grid-column: 3;
  grid-row: 1 / span 2;
  place-items: center;
  align-self: center;
  color: var(--bb-faint);
  transition: transform 120ms cubic-bezier(0.2, 0.8, 0.2, 1), color 90ms linear;
}

.bb-chevron--open {
  transform: rotate(90deg);
  color: var(--bb-muted);
}

.bb-run--fresh .bb-row {
  animation: bb-fresh 900ms ease-out both;
}

/* workspace and detail */

.bb-workspace {
  height: 100%;
  min-height: 0;
}

.bb-detail-pane {
  display: none;
}

.bb-filter-empty {
  display: flex;
  height: 100%;
  min-height: 160px;
  align-items: center;
  justify-content: center;
  padding: 24px;
  color: var(--bb-muted);
  font-size: 16px;
  text-align: center;
}

/* expansion */

.bb-expand {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 180ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 120ms linear;
}

.bb-expand[data-open="true"] {
  grid-template-rows: 1fr;
  opacity: 1;
}

.bb-expand-inner {
  min-height: 0;
  overflow: hidden;
}

.bb-detail {
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) 1px minmax(0, 0.92fr);
  margin: 0 12px 10px 14px;
  padding-top: 4px;
  border-top: 1px solid var(--bb-border);
}

.bb-pane {
  min-width: 0;
  padding: 0 7px 0 0;
}

.bb-pane:last-child {
  padding: 0 0 0 7px;
}

.bb-divider {
  display: block;
  width: 1px;
  background: var(--bb-border);
}

.bb-pane-head {
  display: flex;
  min-height: 36px;
  align-items: center;
  justify-content: space-between;
}

.bb-pane-title {
  display: flex;
  min-width: 0;
  align-items: baseline;
  gap: 4px;
}

.bb-pane-label {
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12.8px;
  letter-spacing: 0.04em;
  line-height: 1;
  text-transform: none;
  white-space: nowrap;
}

.bb-pane-hint {
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12px;
  letter-spacing: 0.02em;
  line-height: 1;
  text-transform: lowercase;
  white-space: nowrap;
}

.bb-copy {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: var(--bb-faint);
  cursor: pointer;
  transition: transform 120ms cubic-bezier(0.2, 0.8, 0.2, 1), color 90ms linear, background-color 90ms linear;
}

.bb-copy:hover {
  background: color-mix(in srgb, var(--bb-text) 4%, transparent);
  color: var(--bb-text);
}

.bb-copy--done {
  color: var(--bb-amber-ink);
  transform: scale(1.15);
}

.bb-pre {
  width: 100%;
  max-height: 176px;
  margin: 0;
  padding: 0;
  overflow: auto;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  line-height: 19px;
  overflow-wrap: break-word;
  scrollbar-color: var(--bb-border-strong) transparent;
  scrollbar-width: thin;
  tab-size: 2;
  white-space: pre-wrap;
  word-break: normal;
}

.bb-pre::-webkit-scrollbar {
  width: 3px;
}

.bb-pre::-webkit-scrollbar-thumb {
  background: var(--bb-border-strong);
}

.bb-error-line {
  margin: 6px 0 0;
  padding-left: 6px;
  border-left: 1px solid var(--bb-error);
  color: var(--bb-error);
  font-family: var(--bb-mono);
  font-size: 14.4px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

/* states */

.bb-loading {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 14px;
}

.bb-skeleton {
  display: block;
  width: 100%;
  height: 1px;
  background: linear-gradient(90deg, var(--bb-border) 0%, var(--bb-text) 50%, var(--bb-border) 100%);
  background-size: 220% 100%;
  opacity: 0.35;
  animation: bb-shimmer 1.2s linear infinite;
}

.bb-skeleton:nth-child(2) {
  width: 78%;
}

.bb-skeleton:nth-child(3) {
  width: 62%;
}

.bb-center {
  display: flex;
  height: 100%;
  min-height: 250px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 26px;
  text-align: center;
}

.bb-center--compact {
  min-height: 160px;
}

.bb-cross {
  position: relative;
  width: 24px;
  height: 24px;
  margin-bottom: 3px;
  opacity: 0.55;
}

.bb-cross::before,
.bb-cross::after {
  content: "";
  position: absolute;
  background: var(--bb-border-strong);
}

.bb-cross::before {
  top: 11px;
  left: 0;
  width: 24px;
  height: 1px;
}

.bb-cross::after {
  top: 0;
  left: 11px;
  width: 1px;
  height: 24px;
}

.bb-empty-title {
  margin: 0;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 15.2px;
  letter-spacing: 0.1em;
  line-height: 1.4;
  text-transform: uppercase;
}

.bb-empty-sub {
  margin: 0;
  color: var(--bb-muted);
  font-size: 16px;
  line-height: 1.45;
}

.bb-link-button {
  display: inline-flex;
  min-height: 24px;
  align-items: center;
  margin-top: 3px;
  padding: 5px 0;
  border: 0;
  border-bottom: 1px solid var(--bb-border-strong);
  background: transparent;
  color: var(--bb-muted);
  cursor: pointer;
  font-family: var(--bb-mono);
  font-size: 13.6px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.bb-link-button:hover {
  color: var(--bb-text);
  border-bottom-color: var(--bb-text);
}

/* footer */

.bb-foot {
  display: grid;
  flex: 0 0 auto;
  height: 32px;
  min-height: 32px;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0 8px;
  padding: 0 10px;
  border-top: 0;
  box-shadow: inset 0 1px 0 var(--bb-border);
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  line-height: 16px;
  white-space: normal;
}

.bb-foot-main {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
}

.bb-foot-item {
  display: inline-flex;
  min-width: 0;
  align-items: baseline;
  gap: 3px;
  white-space: nowrap;
}

.bb-foot-key {
  color: var(--bb-muted);
  font-size: 12px;
  letter-spacing: 0.06em;
  line-height: 16px;
  text-transform: uppercase;
}

.bb-foot-sep {
  color: var(--bb-faint);
  font-size: 12px;
  line-height: 16px;
}

.bb-foot-item--age {
  color: var(--bb-muted);
  white-space: nowrap;
}

.bb-sub-chip {
  position: relative;
  flex: 0 0 auto;
  height: auto;
  min-height: 28px;
  justify-self: end;
  padding: 2px 6px;
  border: 1px solid var(--bb-border);
  border-radius: 2px;
  background: transparent;
  color: var(--bb-muted);
  cursor: pointer;
  font-family: var(--bb-mono);
  font-size: 12px;
  letter-spacing: 0.06em;
  line-height: 16px;
  text-transform: uppercase;
  white-space: nowrap;
}

.bb-sub-chip:hover,
.bb-sub-chip[aria-expanded="true"] {
  border-color: var(--bb-border-strong);
  color: var(--bb-text);
}

.bb-children {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 6;
  max-height: min(352px, 60vh);
  overflow: auto;
  border-top: 1px solid var(--bb-border-strong);
  border-bottom: 1px solid var(--bb-border);
  background: var(--bb-layer-2);
  scrollbar-color: var(--bb-border-strong) transparent;
  scrollbar-width: thin;
}

.bb-children-head {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  min-height: 40px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--bb-border);
  background: var(--bb-layer-2);
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12.8px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.bb-children-close {
  display: inline-flex;
  min-height: 32px;
  align-items: center;
  margin-right: -4px;
  padding: 0 4px;
  border: 0;
  border-bottom: 1px solid var(--bb-border);
  background: transparent;
  color: var(--bb-muted);
  cursor: pointer;
  font-family: var(--bb-mono);
  font-size: 12px;
  letter-spacing: 0.06em;
  text-transform: lowercase;
}

.bb-child {
  display: flex;
  min-height: 44px;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--bb-border);
}

.bb-child:last-child {
  border-bottom: 0;
}

.bb-child-title {
  color: var(--bb-text);
  font-size: 16px;
  line-height: 1.3;
  overflow-wrap: anywhere;
  white-space: normal;
}

.bb-child-meta {
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12.8px;
  text-align: left;
  white-space: normal;
}

.bb-children-empty {
  margin: 0;
  padding: 12px;
  color: var(--bb-muted);
  font-size: 16px;
}

/* responsive layout */

@container (max-width: 699px) {
  .bb-row {
    min-height: 72px;
    grid-template-columns: minmax(0, 1fr) 16px;
    grid-template-rows: auto auto auto;
    gap: 3px 8px;
    padding: 6px 12px 7px 14px;
  }

  .bb-time {
    grid-column: 1;
    grid-row: 1;
    align-self: start;
    font-size: 12px;
    line-height: 16px;
  }

  .bb-tape {
    gap: 3px;
    padding: 1px 12px 0;
  }

  .bb-tape-track {
    flex: 0 0 20px;
    height: 20px;
  }

  .bb-line1 {
    display: flex;
    min-width: 0;
    grid-column: 1;
    grid-row: 2;
    flex-wrap: nowrap;
  }

  .bb-label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    overflow-wrap: normal;
  }

  .bb-line2 {
    grid-column: 1;
    grid-row: 3;
    flex-wrap: wrap;
  }

  .bb-chevron {
    grid-column: 2;
    grid-row: 1 / span 3;
    align-self: center;
  }

  .bb-tape-legend {
    gap: 2px 8px;
    font-size: 13.6px;
    letter-spacing: 0;
    line-height: 18px;
  }

  .bb-legend-item {
    gap: 2px;
  }

  .bb-legend-swatch {
    width: 10px;
  }

  .bb-tape-axis {
    font-size: 13.6px;
    line-height: 18px;
  }

  .bb-state,
  .bb-retry,
  .bb-agent,
  .bb-filter,
  .bb-pane-label,
  .bb-pane-hint,
  .bb-link-button,
  .bb-foot,
  .bb-foot-key,
  .bb-foot-sep,
  .bb-sub-chip,
  .bb-children-head,
  .bb-children-close,
  .bb-child-meta,
  .bb-tick-tip-time,
  .bb-tick-tip-meta {
    font-size: 12px;
    line-height: 16px;
  }

  .bb-detail {
    display: flex;
    flex-direction: column;
  }

  .bb-divider {
    display: none;
  }

  .bb-pane,
  .bb-pane:last-child {
    padding: 0;
  }

  .bb-pane + .bb-pane {
    margin-top: 8px;
    padding-top: 6px;
    border-top: 1px solid var(--bb-border);
  }

  .bb-pre {
    font-size: 18.4px;
    max-height: 224px;
  }

  .bb-foot {
    gap: 4px 6px;
    padding: 5px 6px 5px 8px;
  }

  .bb-sub-chip {
    padding: 2px 4px;
  }
}

@container (max-width: 1099px) {
  .bb-detail {
    display: flex;
    flex-direction: column;
  }

  .bb-divider {
    display: none;
  }

  .bb-pane,
  .bb-pane:last-child {
    padding: 0;
  }

  .bb-pane + .bb-pane {
    margin-top: 8px;
    padding-top: 6px;
    border-top: 1px solid var(--bb-border);
  }

  .bb-pre {
    font-size: 14px;
    line-height: 21px;
    max-height: 224px;
  }

  .bb-pane-label,
  .bb-pane-hint {
    font-size: 14.4px;
  }
}

@container (min-width: 700px) {
  .bb-head {
    flex: 0 0 auto;
    height: auto;
    padding: 2px 12px 1px;
  }

  .bb-head-top {
    min-height: 14px;
  }

  .bb-wordmark {
    font-size: 13px;
  }

  .bb-title-row {
    min-height: 24px;
    height: auto;
    margin-top: 2px;
  }

  .bb-title {
    font-size: 18px;
    line-height: 24px;
  }

  .bb-agent {
    font-size: 12px;
  }

  .bb-state,
  .bb-retry {
    font-size: 12px;
  }

  .bb-metric-label {
    font-size: 12px;
    line-height: 16px;
  }

  .bb-metric-value {
    font-size: 21px;
    line-height: 26px;
  }

  .bb-metric-value--text {
    font-size: 21px;
    line-height: 26px;
  }

  .bb-metrics-hint {
    display: inline-block;
    margin-left: auto;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--bb-muted);
    cursor: pointer;
    font-family: var(--bb-mono);
    font-size: 12px;
    letter-spacing: 0.02em;
    line-height: 16px;
    white-space: nowrap;
  }

  .bb-metrics-hint:hover {
    color: var(--bb-text);
  }

  .bb-tape {
    gap: 3px;
    padding: 2px 12px 0;
  }

  .bb-tape-track {
    flex: 0 0 20px;
    height: 20px;
  }

  .bb-tape-legend {
    gap: 2px 16px;
    font-size: 13px;
    line-height: 17px;
  }

  .bb-legend-swatch {
    width: 14px;
  }

  .bb-tape-axis {
    font-size: 13px;
    line-height: 17px;
  }

  .bb-filter {
    font-size: 13px;
    line-height: 18px;
  }

  .bb-count {
    font-size: 13px;
    line-height: 18px;
  }

  .bb-foot {
    height: 32px;
    min-height: 32px;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: auto;
    gap: 2px 6px;
    padding: 0 10px;
    font-size: 13px;
    line-height: 17px;
  }

  .bb-foot-main {
    display: flex;
    gap: 2px 6px;
  }

  .bb-sub-chip {
    grid-column: auto;
    grid-row: auto;
    height: 20px;
    min-height: 20px;
    padding: 0 5px;
    font-size: 13px;
    line-height: 17px;
  }

  .bb-foot-key,
  .bb-foot-sep,
  .bb-sub-chip,
  .bb-children-head,
  .bb-children-close,
  .bb-child-meta,
  .bb-tick-tip-time,
  .bb-tick-tip-meta {
    font-size: 13px;
    line-height: 17px;
  }

  .bb-child-title {
    font-size: 17.6px;
  }

  .bb-empty-title,
  .bb-link-button {
    font-size: 16px;
  }

  .bb-empty-sub,
  .bb-filter-empty {
    font-size: 17.6px;
  }

  .bb-tick-tip-label {
    font-size: 16px;
  }

  .bb-tick-tip-time,
  .bb-tick-tip-meta {
    font-size: 17.6px;
  }

  .bb-child-meta {
    font-size: 17.6px;
  }
}

@container (min-width: 1100px) {
  .bb-head {
    flex: 0 0 auto;
    height: auto;
    padding: 8px 0 6px;
  }

  .bb-head-top,
  .bb-title-row {
    padding: 0 12px;
  }

  .bb-head-split {
    display: grid;
    grid-template-columns: clamp(360px, 50%, 380px) minmax(0, 1fr);
    margin-top: 4px;
  }

  .bb-head-master {
    min-width: 0;
    padding: 0 12px;
  }

  .bb-head-detail {
    display: block;
    min-width: 0;
    padding: 0 14px;
    border-left: 1px solid var(--bb-border);
  }

  .bb-head-summary {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 4px;
  }

  .bb-head-summary-label {
    color: var(--bb-text);
    font-family: var(--bb-mono);
    font-size: 20px;
    font-weight: 450;
    line-height: 1.3;
    overflow-wrap: anywhere;
    white-space: normal;
  }

  .bb-head-summary-label--error {
    color: var(--bb-error);
  }

  .bb-head-summary-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    color: var(--bb-muted);
    font-family: var(--bb-mono);
    font-size: 17.6px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .bb-metrics {
    width: 100%;
    max-width: none;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0;
    margin-top: 0;
  }

  .bb-workspace {
    display: grid;
    grid-template-columns: clamp(360px, 50%, 380px) minmax(0, 1fr);
  }

  .bb-detail-pane {
    display: block;
    min-height: 0;
    overflow: auto;
    border-left: 1px solid var(--bb-border);
    scrollbar-color: var(--bb-border-strong) transparent;
    scrollbar-width: thin;
  }

  .bb-detail-wide {
    min-height: 100%;
    padding: 10px 14px 16px;
  }

  .bb-detail-empty {
    display: flex;
    height: 100%;
    align-items: center;
    justify-content: center;
    color: var(--bb-muted);
    font-family: var(--bb-mono);
    font-size: 17.6px;
  }

  .bb-detail-head {
    display: none;
  }

  .bb-detail-pane .bb-detail {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 8px 0 0;
    border-top: 0;
  }

  .bb-detail-pane .bb-pane,
  .bb-detail-pane .bb-pane:last-child {
    padding: 0;
  }

  .bb-detail-pane .bb-pane + .bb-pane {
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px solid var(--bb-border);
  }

  .bb-detail-pane .bb-divider {
    display: none;
  }

  .bb-detail-pane .bb-pane-label,
  .bb-detail-pane .bb-pane-hint {
    font-size: 16px;
  }

  .bb-detail-pane .bb-pre {
    max-height: 352px;
    font-size: 18.4px;
  }

  .bb-detail-pane .bb-copy {
    width: 44px;
    height: 44px;
  }

  .bb-row {
    min-height: 56px;
    height: auto;
    grid-template-columns: max-content minmax(0, 1fr) 16px;
    grid-template-rows: auto auto;
    align-content: center;
    gap: 3px 10px;
    padding: 6px 12px 9px 14px;
  }

  .bb-time {
    grid-column: 1;
    grid-row: 1;
    align-self: start;
    font-size: 13px;
    line-height: 18px;
  }

  .bb-line1 {
    display: contents;
  }

  .bb-line2 {
    display: flex;
    min-width: 0;
    flex-wrap: wrap;
    grid-column: 2;
    grid-row: 2;
    align-items: center;
    gap: 3px 8px;
    font-size: 13px;
    line-height: 18px;
  }

  .bb-label {
    grid-column: 2;
    grid-row: 1;
    align-self: start;
    line-height: 20px;
    overflow-wrap: anywhere;
    white-space: normal;
  }

  .bb-bytes--narrow {
    display: none;
  }

  .bb-bytes--wide {
    display: inline;
    font-size: 13px;
    line-height: 18px;
  }

  .bb-badges {
    flex: 0 1 auto;
    flex-wrap: wrap;
    gap: 2px 8px;
  }

  .bb-badge {
    font-size: 13px;
    line-height: 18px;
  }

  .bb-duration {
    flex: 0 0 auto;
    font-size: 13px;
    line-height: 18px;
  }

  .bb-expand {
    display: none;
  }
}

@container (min-width: 700px) and (max-width: 1099px) {
  .bb-metrics {
    grid-template-columns: 1fr 1.15fr 1.45fr 1.05fr 0.65fr;
    gap: 0;
    margin-top: 4px;
  }

  .bb-row {
    min-height: 56px;
    gap: 3px 10px;
    padding: 6px 12px 9px 14px;
  }

  .bb-time {
    font-size: 13px;
    line-height: 18px;
  }

  .bb-label {
    line-height: 20px;
  }

  .bb-line2 {
    font-size: 13px;
    line-height: 18px;
  }

  .bb-bytes--wide {
    font-size: 13px;
    line-height: 18px;
  }

  .bb-badge,
  .bb-duration {
    font-size: 13px;
    line-height: 18px;
  }

  .bb-metric {
    grid-column: auto;
    border-top: 0;
    border-left: 1px solid var(--bb-border);
  }

  .bb-metric:first-child {
    border-left: 0;
  }

  .bb-metric:nth-child(3) {
    border-left: 1px solid var(--bb-border);
  }

  .bb-metric:nth-child(5) {
    grid-column: auto;
    border-left: 1px solid var(--bb-border);
    border-top: 0;
  }

  .bb-metric:nth-child(n+3) {
    border-top: 0;
  }
}

/* advanced metrics */

.bb-adv-overlay {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--v2-background-bg-layer-01, #171717);
}

.bb-adv-modal {
  position: relative;
  display: flex;
  width: 100%;
  height: 100%;
  max-height: none;
  flex-direction: column;
  overflow: hidden;
  border: 0;
  background: transparent;
  box-shadow: none;
  container-type: inline-size;
}

.bb-adv-modal *,
.bb-adv-modal *::before,
.bb-adv-modal *::after {
  box-sizing: border-box;
}

.bb-adv-modal button {
  font: inherit;
}

.bb-adv-modal button:focus-visible,
.bb-adv-modal a:focus-visible {
  outline: 1px solid var(--bb-amber-ink);
  outline-offset: 2px;
}

.bb-adv-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px 12px;
  border-bottom: 1px solid var(--bb-border);
}

.bb-adv-heading {
  min-width: 0;
}

.bb-adv-kicker {
  margin: 0;
  color: var(--bb-muted);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.12em;
  line-height: 16px;
}

.bb-adv-session {
  margin: 4px 0 0;
  color: var(--bb-text);
  font-size: 20px;
  font-weight: 500;
  line-height: 26px;
  overflow-wrap: anywhere;
}

.bb-adv-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 6px;
}

.bb-adv-button,
.bb-adv-close {
  display: inline-flex;
  min-height: 28px;
  align-items: center;
  gap: 5px;
  padding: 0 8px;
  border: 1px solid var(--bb-border);
  border-radius: 2px;
  background: transparent;
  color: var(--bb-muted);
  cursor: pointer;
  font-size: 12px;
  letter-spacing: 0.04em;
  line-height: 16px;
}

.bb-adv-button:hover,
.bb-adv-close:hover {
  border-color: var(--bb-border-strong);
  background: color-mix(in srgb, var(--bb-text) 5%, transparent);
  color: var(--bb-text);
}

.bb-adv-button:disabled {
  opacity: 0.5;
  cursor: default;
}

.bb-adv-close {
  color: var(--bb-text);
}

.bb-adv-body {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding: 0 20px 24px;
  scrollbar-color: var(--bb-border-strong) transparent;
  scrollbar-width: thin;
}

.bb-adv-nav {
  position: sticky;
  top: 0;
  z-index: 3;
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 8px 0;
  border-bottom: 1px solid var(--bb-border);
  background: var(--v2-background-bg-layer-01, #171717);
}

.bb-adv-navlink {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 5px;
  padding: 5px 7px;
  border-bottom: 1px solid transparent;
  color: var(--bb-muted);
  font-size: 12px;
  letter-spacing: 0.04em;
  line-height: 16px;
  text-decoration: none;
  white-space: nowrap;
}

.bb-adv-navlink:hover {
  color: var(--bb-text);
}

.bb-adv-navlink[aria-current="location"] {
  border-bottom-color: var(--bb-amber-ink);
  color: var(--bb-text);
}

.bb-adv-navindex {
  color: var(--bb-faint);
  font-size: 12px;
  line-height: 16px;
}

.bb-adv-sec {
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--bb-border);
  scroll-margin-top: 42px;
}

.bb-adv-sec--focus {
  margin-left: -14px;
  padding-left: 12px;
  border-left: 2px solid var(--bb-amber-ink);
}

.bb-adv-sec-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 12px;
  margin-bottom: 10px;
}

.bb-adv-sec-title {
  display: flex;
  align-items: baseline;
  gap: 7px;
  margin: 0;
  color: var(--bb-text);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.08em;
  line-height: 16px;
  text-transform: uppercase;
}

.bb-adv-sec-title span {
  color: var(--bb-faint);
  font-size: 12px;
  letter-spacing: 0.04em;
  line-height: 16px;
}

.bb-adv-sec-note {
  color: var(--bb-muted);
  font-size: 12px;
  line-height: 16px;
  text-align: right;
}

.bb-adv-summary {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1px;
  border: 1px solid var(--bb-border);
  background: var(--bb-border);
}

.bb-adv-stat {
  min-width: 0;
  padding: 10px 12px;
  background: var(--v2-background-bg-layer-01, #171717);
}

.bb-adv-stat-label {
  display: block;
  color: var(--bb-muted);
  font-size: 12px;
  letter-spacing: 0.06em;
  line-height: 16px;
  text-transform: uppercase;
}

.bb-adv-stat-line {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 5px;
  margin-top: 3px;
}

.bb-adv-stat-value {
  color: var(--bb-text);
  font-size: 32px;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.03em;
  line-height: 36px;
}

.bb-adv-stat-sub {
  color: var(--bb-muted);
  font-size: 13px;
  line-height: 18px;
}

.bb-adv-scope {
  margin: 8px 0 0;
  color: var(--bb-muted);
  font-size: 13px;
  line-height: 18px;
}

.bb-adv-bars {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.bb-adv-bar-row {
  display: grid;
  min-height: 32px;
  grid-template-columns: 90px minmax(0, 1fr) 48px 52px;
  align-items: center;
  gap: 10px;
}

.bb-adv-bar-label {
  color: var(--bb-muted);
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
}

.bb-adv-bar-track {
  display: block;
  height: 7px;
  overflow: hidden;
  background: var(--bb-border);
}

.bb-adv-bar-fill {
  display: block;
  height: 100%;
  background: var(--bb-text);
  opacity: 0.78;
}

.bb-adv-bar-fill--output {
  background: var(--bb-muted);
}

.bb-adv-bar-count {
  color: var(--bb-text);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  line-height: 18px;
  text-align: right;
}

.bb-adv-bar-pct {
  color: var(--bb-muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  line-height: 18px;
  text-align: right;
}

.bb-adv-note {
  margin: 8px 0 0;
  color: var(--bb-muted);
  font-size: 13px;
  line-height: 18px;
}

.bb-adv-warn {
  color: var(--bb-amber-ink);
}

.bb-adv-error-ink {
  color: var(--bb-error);
}

.bb-adv-sep {
  color: var(--bb-faint);
}

.bb-adv-empty {
  display: flex;
  min-height: 80px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--bb-border);
  color: var(--bb-muted);
  font-size: 13px;
  line-height: 18px;
  text-align: center;
}

.bb-adv-chart {
  position: relative;
  margin-top: 2px;
}

.bb-adv-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  margin: 0 0 8px;
  color: var(--bb-muted);
  font-size: 12px;
  line-height: 16px;
}

.bb-adv-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

.bb-adv-swatch {
  width: 8px;
  height: 2px;
  background: var(--bb-faint);
}

.bb-adv-swatch--calls {
  background: var(--bb-text);
}

.bb-adv-swatch--ma {
  background: var(--bb-amber-ink);
}

.bb-adv-swatch--avg {
  background: var(--bb-muted);
}

.bb-adv-swatch--parallel {
  background: var(--bb-amber-ink);
}

.bb-adv-swatch--single {
  background: var(--bb-single);
}

.bb-adv-swatch--multi {
  background: var(--bb-rail);
}

.bb-adv-swatch--error {
  background: var(--bb-error);
}

.bb-adv-svg {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
}

.bb-adv-grid {
  stroke: var(--bb-border);
  stroke-width: 1;
}

.bb-adv-axis {
  fill: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12px;
}

.bb-adv-line {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.bb-adv-line--calls {
  stroke: var(--bb-text);
  stroke-width: 1.4;
}

.bb-adv-line--ma {
  stroke: var(--bb-amber-ink);
  stroke-width: 1.3;
}

.bb-adv-line--avg {
  stroke: var(--bb-muted);
  stroke-width: 1;
  stroke-dasharray: 4 3;
}

.bb-adv-hover {
  stroke: var(--bb-border-strong);
  stroke-width: 1;
  stroke-dasharray: 2 2;
}

.bb-adv-dot {
  fill: var(--bb-text);
  stroke: var(--v2-background-bg-layer-01, #171717);
  stroke-width: 1;
}

.bb-adv-tooltip {
  position: absolute;
  top: 6px;
  z-index: 2;
  display: flex;
  min-width: 150px;
  flex-direction: column;
  gap: 2px;
  padding: 6px 8px;
  border: 1px solid var(--bb-border-strong);
  background: var(--v2-background-bg-layer-02, #222222);
  color: var(--bb-muted);
  font-size: 12px;
  line-height: 16px;
  pointer-events: none;
  transform: translateX(-50%);
}

.bb-adv-tooltip strong {
  color: var(--bb-text);
  font-size: 13px;
  font-weight: 500;
  line-height: 18px;
}

.bb-adv-tooltip-time {
  color: var(--bb-text);
  font-size: 13px;
  line-height: 18px;
}

.bb-adv-rhythm {
  display: flex;
  height: 120px;
  align-items: flex-end;
  gap: 6px;
  padding-bottom: 2px;
  border-bottom: 1px solid var(--bb-border);
}

.bb-adv-block {
  display: flex;
  min-width: 0;
  height: 100%;
  flex: 1 1 0;
  flex-direction: column;
  gap: 4px;
}

.bb-adv-block-plot {
  display: flex;
  min-height: 0;
  flex: 1 1 auto;
  align-items: flex-end;
}

.bb-adv-block-bar {
  display: flex;
  width: 100%;
  flex-direction: column-reverse;
  overflow: hidden;
  background: var(--bb-border);
}

.bb-adv-seg {
  display: block;
  width: 100%;
}

.bb-adv-seg--error {
  background: var(--bb-error);
}

.bb-adv-seg--parallel {
  background: var(--bb-amber-ink);
}

.bb-adv-seg--single {
  background: var(--bb-single);
}

.bb-adv-seg--multi {
  background: var(--bb-rail);
}

.bb-adv-block-label {
  color: var(--bb-muted);
  font-size: 12px;
  line-height: 16px;
  text-align: center;
}

.bb-adv-table-wrap {
  overflow-x: auto;
}

.bb-adv-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  line-height: 18px;
}

.bb-adv-table th {
  padding: 0 8px 6px;
  border-bottom: 1px solid var(--bb-border-strong);
  color: var(--bb-muted);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.06em;
  line-height: 16px;
  text-align: left;
  text-transform: uppercase;
  white-space: nowrap;
}

.bb-adv-table td {
  padding: 7px 8px;
  border-bottom: 1px solid var(--bb-border);
  color: var(--bb-muted);
  text-align: left;
  vertical-align: top;
}

.bb-adv-table td:not(:first-child),
.bb-adv-table th:not(:first-child) {
  text-align: right;
}

.bb-adv-table tr:last-child td {
  border-bottom: 0;
}

.bb-adv-agent {
  color: var(--bb-text);
  overflow-wrap: anywhere;
}

.bb-adv-bar-row {
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 90ms linear;
}

.bb-adv-bar-row:hover {
  background: color-mix(in srgb, var(--bb-text) 5%, transparent);
}

.bb-adv-bar-row:focus-visible {
  outline: 1px solid var(--bb-amber-ink);
  outline-offset: -1px;
}

.bb-adv-block {
  padding: 0 2px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  transition: background-color 90ms linear;
}

.bb-adv-block:hover {
  background: color-mix(in srgb, var(--bb-text) 5%, transparent);
}

.bb-adv-block:focus-visible {
  outline: 1px solid var(--bb-amber-ink);
  outline-offset: -1px;
}

.bb-adv-plot-hit {
  cursor: pointer;
}

.bb-adv-grid,
.bb-adv-axis,
.bb-adv-line,
.bb-adv-hover,
.bb-adv-point,
.bb-adv-point-hit,
.bb-adv-point-surface {
  pointer-events: none;
}

.bb-adv-point {
  outline: none;
  stroke: transparent;
  stroke-width: 1;
}

.bb-adv-point--active,
.bb-adv-point:focus-visible {
  stroke: var(--bb-amber-ink);
}

.bb-adv-point-surface {
  fill: var(--bb-text);
  opacity: 0.06;
}

.bb-adv-view {
  padding-top: 8px;
}

.bb-adv-view-head {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  padding: 8px 0;
  border-bottom: 1px solid var(--bb-border);
  background: var(--v2-background-bg-layer-01, #171717);
}

.bb-adv-back,
.bb-adv-copy {
  display: inline-flex;
  min-height: 28px;
  align-items: center;
  justify-content: center;
  padding: 0 8px;
  border: 1px solid var(--bb-border);
  border-radius: 2px;
  background: transparent;
  color: var(--bb-muted);
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  letter-spacing: 0.04em;
  line-height: 16px;
  white-space: nowrap;
}

.bb-adv-back:hover,
.bb-adv-copy:hover {
  border-color: var(--bb-border-strong);
  background: color-mix(in srgb, var(--bb-text) 5%, transparent);
  color: var(--bb-text);
}

.bb-adv-back:disabled {
  opacity: 0.45;
  cursor: default;
}

.bb-adv-view-title {
  flex: 1 1 220px;
  min-width: 0;
  color: var(--bb-text);
  font-size: 14px;
  line-height: 20px;
  overflow-wrap: anywhere;
}

.bb-adv-view-count {
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 13px;
  line-height: 18px;
  white-space: nowrap;
}

.bb-adv-run-list {
  display: flex;
  flex-direction: column;
}

.bb-adv-run {
  display: grid;
  width: 100%;
  min-height: 44px;
  grid-template-columns: max-content minmax(0, 1fr) max-content max-content max-content 16px;
  align-items: center;
  gap: 4px 12px;
  padding: 8px 6px;
  border: 0;
  border-bottom: 1px solid var(--bb-border);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 90ms linear;
}

.bb-adv-run:hover {
  background: color-mix(in srgb, var(--bb-text) 5%, transparent);
}

.bb-adv-run:focus-visible {
  outline: 1px solid var(--bb-amber-ink);
  outline-offset: -1px;
}

.bb-adv-run-time,
.bb-adv-run-bytes,
.bb-adv-run-ms,
.bb-adv-run-calls {
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  line-height: 16px;
  white-space: nowrap;
}

.bb-adv-run-label {
  min-width: 0;
  color: var(--bb-text);
  font-family: var(--bb-mono);
  font-size: 14px;
  line-height: 20px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bb-adv-chevron {
  display: grid;
  width: 16px;
  height: 16px;
  place-items: center;
  color: var(--bb-muted);
}

.bb-adv-chevron svg {
  width: 16px;
  height: 16px;
}

.bb-adv-pager {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
}

.bb-adv-pager-count {
  min-width: 52px;
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 12px;
  line-height: 16px;
  text-align: center;
  white-space: nowrap;
}

.bb-adv-detail-title {
  margin: 12px 0 0;
  color: var(--bb-text);
  font-family: var(--bb-mono);
  font-size: 17px;
  font-weight: 500;
  line-height: 22px;
  overflow-wrap: anywhere;
}

.bb-adv-detail-facts {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1px;
  margin-top: 12px;
  border: 1px solid var(--bb-border);
  background: var(--bb-border);
}

.bb-adv-fact {
  min-width: 0;
  padding: 8px 10px;
  background: var(--v2-background-bg-layer-01, #171717);
}

.bb-adv-fact-label {
  display: block;
  color: var(--bb-muted);
  font-size: 12px;
  letter-spacing: 0.06em;
  line-height: 16px;
  text-transform: uppercase;
}

.bb-adv-fact-value {
  display: block;
  margin-top: 2px;
  color: var(--bb-text);
  font-family: var(--bb-mono);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  line-height: 20px;
  overflow-wrap: anywhere;
}

.bb-adv-detail-error {
  margin: 10px 0 0;
  color: var(--bb-error);
  font-family: var(--bb-mono);
  font-size: 13px;
  line-height: 18px;
  overflow-wrap: anywhere;
}

.bb-adv-detail-pane {
  margin-top: 14px;
  padding-top: 10px;
  border-top: 1px solid var(--bb-border);
}

.bb-adv-detail-pane-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.bb-adv-detail-pane-title {
  color: var(--bb-text);
  font-size: 12px;
  letter-spacing: 0.08em;
  line-height: 16px;
  text-transform: uppercase;
}

.bb-adv-detail-pre {
  margin: 6px 0 0;
  padding: 8px;
  border: 1px solid var(--bb-border);
  background: color-mix(in srgb, var(--bb-text) 3%, transparent);
  color: var(--bb-text);
  font-family: var(--bb-mono);
  font-size: 14px;
  line-height: 21px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
  max-height: 280px;
  overflow: auto;
  scrollbar-color: var(--bb-border-strong) transparent;
  scrollbar-width: thin;
}

.bb-adv-dock {
  position: absolute;
  inset: 0;
  z-index: 6;
  pointer-events: none;
}

.bb-adv-bubble {
  position: absolute;
  right: 16px;
  bottom: 16px;
  display: grid;
  width: 52px;
  height: 52px;
  place-items: center;
  border: 1px solid var(--bb-border-strong);
  border-radius: 50%;
  background: var(--v2-background-bg-layer-02, #222222);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
  color: var(--bb-text);
  cursor: pointer;
  pointer-events: auto;
  transition: transform 90ms linear, border-color 90ms linear, box-shadow 90ms linear;
}

.bb-adv-bubble:hover {
  transform: translateY(-1px);
  border-color: var(--bb-amber-ink);
  box-shadow: 0 5px 16px rgba(0, 0, 0, 0.3);
}

.bb-adv-bubble:focus-visible {
  outline: 1px solid var(--bb-amber-ink);
  outline-offset: 2px;
}

.bb-adv-bubble-badge {
  position: absolute;
  top: -3px;
  right: -3px;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 9px;
  background: var(--bb-amber-ink);
  color: #111;
  font-family: var(--bb-mono);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  line-height: 18px;
  text-align: center;
}

.bb-adv-veil {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: rgba(0, 0, 0, 0.2);
  pointer-events: none;
}

.bb-adv-sheet {
  position: absolute;
  display: flex;
  min-width: 0;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--bb-border-strong);
  border-radius: 16px;
  background: var(--v2-background-bg-layer-01, #171717);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.38);
  pointer-events: auto;
  transition: width 140ms ease, height 140ms ease, left 140ms ease, top 140ms ease;
}

.bb-adv-sheet--expanded {
  border-color: color-mix(in srgb, var(--bb-ph-edit) 35%, var(--bb-border-strong));
}

.bb-adv-sheet-head {
  display: flex;
  min-width: 0;
  height: 44px;
  flex: 0 0 auto;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  overflow: hidden;
  border-bottom: 1px solid var(--bb-border);
  background: color-mix(in srgb, var(--bb-ph-edit) 6%, var(--v2-background-bg-layer-01, #171717));
  cursor: default;
  touch-action: none;
}

.bb-adv-brand {
  width: 8px;
  height: 8px;
  flex: 0 0 8px;
  border-radius: 2px;
  background: var(--bb-ph-edit);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--bb-ph-edit) 18%, transparent);
  transform: rotate(45deg);
}

.bb-adv-sheet-head:active {
  cursor: default;
}

.bb-adv-sheet-grip {
  width: 10px;
  flex: 0 0 10px;
  overflow: hidden;
  color: var(--bb-faint);
  font-size: 14px;
  letter-spacing: -0.18em;
  line-height: 16px;
  cursor: grab;
  user-select: none;
}

.bb-adv-sheet-head .bb-adv-copy {
  margin-left: 0;
}

.bb-adv-sheet-restart,
.bb-adv-sheet-expand,
.bb-adv-sheet-collapse {
  display: inline-flex;
  width: 28px;
  height: 28px;
  min-height: 28px;
  flex: 0 0 28px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-radius: 7px;
  font-size: 15px;
  line-height: 1;
  place-content: center;
}

.bb-fact-chip {
  max-width: 92px;
  overflow: hidden;
  padding: 1px 6px;
  border: 1px solid color-mix(in srgb, var(--bb-phase, var(--bb-ph-neutral)) 35%, var(--bb-border));
  border-radius: 5px;
  background: color-mix(in srgb, var(--bb-phase, var(--bb-ph-neutral)) 8%, transparent);
  color: var(--bb-phase, var(--bb-ph-neutral));
  font-family: var(--bb-mono);
  font-size: 10.5px;
  letter-spacing: 0.03em;
  line-height: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bb-fact-chip[data-tone="calls"] {
  --bb-phase: var(--bb-ph-verify);
}

.bb-fact-chip[data-tone="duration"] {
  --bb-phase: var(--bb-ph-discover);
}

.bb-fact-chip[data-tone="gate"] {
  --bb-phase: var(--bb-verify);
}

.bb-fact-chip[data-phase="discover"] { --bb-phase: var(--bb-ph-discover); }
.bb-fact-chip[data-phase="edit"] { --bb-phase: var(--bb-ph-edit); }
.bb-fact-chip[data-phase="verify"] { --bb-phase: var(--bb-ph-verify); }
.bb-fact-chip[data-phase="error"] { --bb-phase: var(--bb-ph-error); }
.bb-fact-chip[data-phase="neutral"] { --bb-phase: var(--bb-ph-neutral); }

.bb-adv-facts-strip {
  display: flex;
  height: 32px;
  flex: 0 0 32px;
  align-items: center;
  gap: 5px;
  padding: 0 10px;
  overflow: hidden;
  border-bottom: 1px solid var(--bb-border);
  background: color-mix(in srgb, var(--bb-text) 2%, transparent);
}

.bb-adv-sheet-log {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding: 15px 14px 24px;
  scrollbar-color: var(--bb-border-strong) transparent;
  scrollbar-width: thin;
}

.bb-adv-sheet-compose {
  flex: 0 0 auto;
  padding: 8px 12px 12px;
}

.bb-adv-triage-chip {
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  padding: 2px 8px;
  border: 1px solid color-mix(in srgb, var(--bb-ph-discover) 35%, var(--bb-border));
  border-radius: 999px;
  background: color-mix(in srgb, var(--bb-ph-discover) 7%, transparent);
  color: var(--bb-ph-discover);
  font-family: var(--bb-mono);
  font-size: 11px;
  line-height: 16px;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bb-adv-triage-log {
  display: flex;
  min-height: 100px;
  flex-direction: column;
  gap: 16px;
  mask-image: linear-gradient(to bottom, transparent 0, #000 12px, #000 calc(100% - 16px), transparent 100%);
}

.bb-adv-triage-empty {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 6px 2px;
}

.bb-adv-triage-empty-title {
  margin: 0;
  color: var(--bb-text);
  font-size: 15px;
  font-weight: 600;
  line-height: 21px;
}

.bb-adv-triage-empty-copy {
  margin: 0;
  color: var(--bb-muted);
  font-size: 13px;
  line-height: 19px;
}

.bb-adv-triage-suggestions {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-top: 2px;
}

.bb-adv-suggestion {
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--bb-ph-neutral) 30%, var(--bb-border));
  border-left: 2px solid var(--bb-ph-neutral);
  border-radius: 8px;
  background: color-mix(in srgb, var(--bb-ph-neutral) 5%, transparent);
  color: var(--bb-text);
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  text-align: left;
  transition: background-color 90ms linear, border-color 90ms linear;
}

.bb-adv-suggestion[data-phase="discover"] {
  --bb-phase: var(--bb-ph-discover);
  border-color: color-mix(in srgb, var(--bb-ph-discover) 32%, var(--bb-border));
  border-left-color: var(--bb-ph-discover);
  background: color-mix(in srgb, var(--bb-ph-discover) 6%, transparent);
}

.bb-adv-suggestion[data-phase="edit"] {
  --bb-phase: var(--bb-ph-edit);
  border-color: color-mix(in srgb, var(--bb-ph-edit) 32%, var(--bb-border));
  border-left-color: var(--bb-ph-edit);
  background: color-mix(in srgb, var(--bb-ph-edit) 6%, transparent);
}

.bb-adv-suggestion[data-phase="verify"] {
  --bb-phase: var(--bb-ph-verify);
  border-color: color-mix(in srgb, var(--bb-ph-verify) 36%, var(--bb-border));
  border-left-color: var(--bb-ph-verify);
  background: color-mix(in srgb, var(--bb-ph-verify) 7%, transparent);
}

.bb-adv-suggestion:hover {
  border-color: var(--bb-border-strong);
  background: color-mix(in srgb, var(--bb-phase, var(--bb-ph-neutral)) 10%, transparent);
  color: var(--bb-text);
}

.bb-adv-msg {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 6px;
}

.bb-adv-msg--user {
  align-items: flex-end;
}

.bb-adv-msg-role {
  color: var(--bb-muted);
  font-size: 10.5px;
  letter-spacing: 0.12em;
  line-height: 14px;
  text-transform: uppercase;
}

.bb-adv-triage-kind {
  align-self: flex-start;
  padding: 0 7px;
  border: 1px solid color-mix(in srgb, var(--bb-ph-discover) 45%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--bb-ph-discover) 8%, transparent);
  color: var(--bb-ph-discover);
  font-family: var(--bb-mono);
  font-size: 10.5px;
  letter-spacing: 0.12em;
  line-height: 16px;
}

.bb-adv-triage-kind[data-kind="pedido"] {
  border-color: color-mix(in srgb, var(--bb-ph-verify) 50%, transparent);
  background: color-mix(in srgb, var(--bb-ph-verify) 10%, transparent);
  color: var(--bb-ph-verify);
}

.bb-adv-msg-body {
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid var(--bb-border);
  border-left: 2px solid var(--bb-seal, var(--bb-ph-discover));
  border-radius: 0 10px 10px 0;
  background: color-mix(in srgb, var(--bb-seal, var(--bb-ph-discover)) 4%, transparent);
  color: var(--bb-text);
  font-size: 14.5px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.bb-adv-msg-body--user {
  max-width: 88%;
  align-self: flex-end;
  padding: 8px 11px;
  border: 1px solid color-mix(in srgb, var(--bb-amber-fill) 34%, var(--bb-border));
  border-radius: 10px 10px 2px 10px;
  background: color-mix(in srgb, var(--bb-amber-fill) 8%, transparent);
  font-size: 14px;
  line-height: 1.55;
  white-space: pre-wrap;
}

.bb-adv-msg-body > * {
  margin: 0 0 12px;
}

.bb-adv-msg-body > *:last-child {
  margin-bottom: 0;
}

.bb-adv-msg-body h3 {
  margin: 18px 0 8px;
  color: var(--bb-ph-verify);
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.01em;
  line-height: 22px;
}

.bb-adv-msg-body h3:first-child {
  margin-top: 0;
}

.bb-adv-msg-body h4 {
  color: var(--bb-muted);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
  line-height: 19px;
  text-transform: uppercase;
}

.bb-adv-msg-body p {
  margin-bottom: 12px;
  line-height: 1.7;
}

.bb-adv-msg-body strong {
  color: var(--bb-text);
  font-weight: 600;
}

.bb-adv-msg-body em {
  color: color-mix(in srgb, var(--bb-text) 88%, var(--bb-muted));
}

.bb-adv-msg-body ul,
.bb-adv-msg-body ol {
  margin: 0 0 12px;
  padding-left: 16px;
}

.bb-adv-msg-body ul {
  list-style: none;
}

.bb-adv-msg-body ul > li {
  position: relative;
}

.bb-adv-msg-body ul > li::before {
  content: "";
  position: absolute;
  top: 0.72em;
  left: -13px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--bb-amber-fill);
}

.bb-adv-msg-body ol {
  padding-left: 1.35em;
}

.bb-adv-msg-body li + li {
  margin-top: 8px;
}

.bb-adv-msg-body li::marker {
  color: var(--bb-amber-fill);
  font-weight: 600;
}

.bb-adv-msg-body code {
  padding: 2px 4px;
  border: 1px solid color-mix(in srgb, var(--bb-text) 12%, transparent);
  border-radius: 4px;
  background: color-mix(in srgb, var(--bb-text) 8%, transparent);
  font-family: var(--bb-mono);
  font-size: 13px;
  line-height: 1.5;
}

.bb-adv-msg-body blockquote {
  margin: 0 0 12px;
  padding: 2px 0 2px 10px;
  border-left: 2px solid var(--bb-amber-fill);
  color: var(--bb-muted);
}

.bb-adv-msg-body a {
  color: var(--bb-link);
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, var(--bb-link) 45%, transparent);
  text-underline-offset: 2px;
}

.bb-adv-msg-body a:hover {
  text-decoration-color: var(--bb-link);
}

.bb-adv-msg-body hr {
  margin: 12px 0;
  border: 0;
  border-top: 1px solid var(--bb-border);
}

.bb-adv-md-code {
  margin-bottom: 12px;
  overflow: hidden;
  border: 1px solid var(--bb-border-strong);
  border-radius: 8px;
  background: light-dark(#f2efe7, #101010);
}

.bb-adv-md-code-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 9px;
  border-bottom: 1px solid var(--bb-border);
  background: color-mix(in srgb, var(--bb-text) 5%, transparent);
  color: var(--bb-muted);
  font-family: var(--bb-mono);
  font-size: 11px;
  letter-spacing: 0.06em;
  line-height: 15px;
  text-transform: uppercase;
}

.bb-adv-md-copy {
  padding: 0 6px;
  border: 1px solid var(--bb-border);
  border-radius: 999px;
  background: transparent;
  color: var(--bb-muted);
  cursor: pointer;
  font: inherit;
  font-size: 10.5px;
  letter-spacing: 0.08em;
  line-height: 16px;
  text-transform: uppercase;
}

.bb-adv-md-copy:hover {
  border-color: var(--bb-ph-verify);
  color: var(--bb-ph-verify);
}

.bb-adv-md-code pre {
  margin: 0;
  padding: 10px;
  overflow-x: auto;
  color: var(--bb-text);
  font-family: var(--bb-mono);
  font-size: 12.5px;
  line-height: 1.55;
  white-space: pre;
}

.bb-adv-md-code pre code {
  padding: 0;
  border: 0;
  background: transparent;
  font-size: inherit;
}

.bb-adv-issue {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 7px;
  padding: 9px 10px;
  border: 1px solid color-mix(in srgb, var(--bb-ph-edit) 35%, var(--bb-border-strong));
  border-left: 2px solid var(--bb-ph-edit);
  border-radius: 0 8px 8px 0;
  background: color-mix(in srgb, var(--bb-ph-edit) 6%, transparent);
}

.bb-adv-issue-head {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 8px;
}

.bb-adv-issue-title {
  min-width: 0;
  color: var(--bb-text);
  font-size: 12px;
  line-height: 16px;
  overflow-wrap: anywhere;
}

.bb-adv-issue-label {
  color: var(--bb-amber-ink);
  font-family: var(--bb-mono);
  font-size: 12px;
  line-height: 16px;
  text-transform: uppercase;
}

.bb-adv-triage-thinking,
.bb-adv-triage-error {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  color: var(--bb-muted);
  font-size: 12px;
  line-height: 16px;
}

.bb-adv-triage-error {
  color: var(--bb-error);
}

.bb-adv-triage-compose {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-top: 10px;
  border-top: 1px solid var(--bb-border);
  background: color-mix(in srgb, var(--bb-text) 2%, transparent);
}

.bb-adv-triage-input {
  width: 100%;
  min-height: 44px;
  resize: vertical;
  padding: 8px 10px;
  border: 1px solid var(--bb-border);
  border-radius: 8px;
  background: color-mix(in srgb, var(--bb-text) 3%, transparent);
  color: var(--bb-text);
  font: inherit;
  font-size: 13.5px;
  line-height: 1.5;
}

.bb-adv-triage-input:focus-visible {
  outline: 1px solid var(--bb-ph-verify);
  outline-offset: 0;
  border-color: var(--bb-ph-verify);
}

.bb-adv-triage-send {
  align-self: flex-end;
  border-color: color-mix(in srgb, var(--bb-ph-verify) 45%, var(--bb-border));
  border-radius: 999px;
  background: color-mix(in srgb, var(--bb-ph-verify) 10%, transparent);
  color: var(--bb-ph-verify);
}

.bb-adv-triage-send:hover:not(:disabled) {
  border-color: var(--bb-ph-verify);
  background: color-mix(in srgb, var(--bb-ph-verify) 16%, transparent);
  color: var(--bb-ph-verify);
}

.bb-adv-triage-send:disabled {
  opacity: 0.45;
  cursor: default;
}

@container (max-width: 620px) {
  .bb-adv-detail-facts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .bb-adv-pager {
    width: 100%;
    justify-content: space-between;
    margin-left: 0;
  }

  .bb-adv-run {
    grid-template-columns: max-content minmax(0, 1fr) max-content 16px;
    grid-template-rows: auto auto;
  }

  .bb-adv-run-time {
    grid-column: 1;
    grid-row: 1;
  }

  .bb-adv-run-label {
    grid-column: 2 / span 2;
    grid-row: 1;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .bb-adv-run-calls {
    grid-column: 1;
    grid-row: 2;
  }

  .bb-adv-run-bytes {
    grid-column: 2;
    grid-row: 2;
    justify-self: start;
  }

  .bb-adv-run-ms {
    grid-column: 3;
    grid-row: 2;
    justify-self: end;
  }

  .bb-adv-chevron {
    grid-column: 4;
    grid-row: 1 / span 2;
  }
}

@container (max-width: 620px) {
  .bb-adv-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .bb-adv-head {
    flex-direction: column;
  }

  .bb-adv-actions {
    align-self: flex-end;
  }

  .bb-adv-sec-note {
    text-align: left;
  }
}

@container (max-width: 420px) {
  .bb-adv-summary {
    grid-template-columns: minmax(0, 1fr);
  }

  .bb-adv-session {
    font-size: 20px;
    line-height: 26px;
  }

  .bb-adv-detail-title {
    font-size: 17px;
    line-height: 22px;
  }

  .bb-adv-detail-pre {
    font-size: 13px;
    line-height: 19px;
  }

  .bb-adv-run-label {
    font-size: 14px;
    line-height: 20px;
  }
}

@container (max-width: 699px) {
  .bb-foot {
    height: 32px;
    min-height: 32px;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-rows: 16px 16px;
    gap: 0 8px;
    padding: 0 10px;
    font-size: 12px;
    line-height: 16px;
    align-content: center;
  }

  .bb-foot-main {
    display: contents;
  }

  .bb-foot-sep {
    display: none;
  }

  .bb-foot-item--cost {
    grid-column: 1;
    grid-row: 1;
  }

  .bb-foot-item--tokens {
    grid-column: 2;
    grid-row: 1;
    justify-self: end;
  }

  .bb-foot-item--age {
    grid-column: 1;
    grid-row: 2;
  }

  .bb-sub-chip {
    grid-column: 2;
    grid-row: 2;
    height: 16px;
    min-height: 16px;
    justify-self: end;
    padding: 0 4px;
    font-size: 12px;
    line-height: 16px;
  }

  .bb-foot-key {
    font-size: 12px;
    line-height: 16px;
  }

  .bb-pre {
    font-size: 13px;
    line-height: 19px;
  }
}

/* motion */

@keyframes bb-breathe {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.35;
  }
}

@keyframes bb-tick-in {
  from {
    transform: scaleY(0);
  }
  to {
    transform: scaleY(1);
  }
}

@keyframes bb-shimmer {
  from {
    background-position: 120% 0;
  }
  to {
    background-position: -120% 0;
  }
}

@keyframes bb-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes bb-fresh {
  0% {
    background: color-mix(in srgb, var(--bb-amber-fill) 12%, transparent);
  }
  100% {
    background: transparent;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bb-root *,
  .bb-root *::before,
  .bb-root *::after {
    animation: none !important;
    transition: opacity 120ms linear !important;
  }

  .bb-live--breath,
  .bb-tick--in,
  .bb-run--fresh .bb-row,
  .bb-skeleton,
  .bb-icon-button--fetching svg {
    animation: none !important;
  }

  .bb-playhead,
  .bb-playhead--moved,
  .bb-chevron,
  .bb-chevron--open,
  .bb-filter-indicator,
  .bb-copy,
  .bb-copy--done,
  .bb-tick {
    transform: none !important;
  }

  .bb-expand {
    transition: opacity 120ms linear !important;
  }

}
`
