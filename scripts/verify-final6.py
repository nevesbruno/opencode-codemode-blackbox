#!/usr/bin/env python3
import asyncio
import json
import subprocess
import time
import urllib.request
from pathlib import Path

import websockets

OUT = Path("/tmp/opencode/codemode-panel")
BASE = "file:///tmp/opencode/codemode-panel/preview/dist/index.html"
PORT = 9481
LINES = []
FAIL = []


def check(name, ok, detail):
    if not ok:
        FAIL.append(name)
    return f"{name}: {'ok' if ok else 'FAIL'} {detail}"


def start(width, theme, extra, port):
    url = f"{BASE}?theme={theme}&width={width}&wide=1{extra}"
    p = subprocess.Popen(
        [
            "google-chrome",
            "--headless=new",
            "--no-sandbox",
            "--disable-gpu",
            f"--remote-debugging-port={port}",
            f"--user-data-dir=/tmp/opencode/codemode-panel/chrome-final6-{port}",
            f"--window-size={width},900",
            url,
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    for _ in range(100):
        try:
            data = json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json"))
            page = next(item for item in data if item.get("type") == "page")
            return p, page["webSocketDebuggerUrl"]
        except Exception:
            time.sleep(0.15)
    p.terminate()
    raise RuntimeError(f"chrome {port} did not start")


async def set_viewport(wsurl, width, height=900):
    async with websockets.connect(wsurl) as ws:
        await ws.send(
            json.dumps(
                {
                    "id": 1,
                    "method": "Emulation.setDeviceMetricsOverride",
                    "params": {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": False},
                }
            )
        )
        while True:
            msg = json.loads(await ws.recv())
            if msg.get("id") == 1:
                return


async def evaluate(wsurl, expr):
    async with websockets.connect(wsurl) as ws:
        await ws.send(
            json.dumps(
                {
                    "id": 1,
                    "method": "Runtime.evaluate",
                    "params": {"expression": expr, "returnByValue": True},
                }
            )
        )
        while True:
            msg = json.loads(await ws.recv())
            if msg.get("id") == 1:
                return msg["result"]["result"].get("value")


def visit(width, theme, expr):
    global PORT
    p, wsurl = start(width, theme, "", PORT)
    try:
        asyncio.run(set_viewport(wsurl, width))
        time.sleep(2.1)
        return asyncio.run(evaluate(wsurl, expr))
    finally:
        p.terminate()
        try:
            p.wait(timeout=3)
        except Exception:
            p.kill()
        PORT += 1


METRICS_EXPR = """(() => {
  const grid = document.querySelector('.bb-metrics');
  const cells = [...grid.querySelectorAll('.bb-metric')];
  const gr = grid.getBoundingClientRect();
  const metrics = cells.map((cell, index) => {
    const r = cell.getBoundingClientRect();
    const parts = [cell.querySelector('.bb-metric-label'), ...cell.querySelectorAll('.bb-metric-line > *')].filter(Boolean);
    const contentRight = Math.max(...parts.map((el) => el.getBoundingClientRect().right));
    const next = cells[index + 1];
    const divider = next ? next.getBoundingClientRect().left : gr.right;
    const value = cell.querySelector('.bb-metric-value');
    const unit = cell.querySelector('.bb-metric-unit');
    const sub = cell.querySelector('.bb-metric-sub');
    const valueText = [...cell.querySelectorAll('.bb-metric-line > *')].map((el) => el.textContent.trim()).join(' ');
    return {
      id: cell.dataset.metric,
      valueText,
      width: Number(r.width.toFixed(1)),
      height: Number(r.height.toFixed(1)),
      gap: Number((divider - contentRight).toFixed(1)),
      haspopup: cell.getAttribute('aria-haspopup'),
      aria: cell.getAttribute('aria-label')?.slice(0, 22) ?? null,
      valueFont: value ? getComputedStyle(value).fontSize : null,
      unitFont: unit ? getComputedStyle(unit).fontSize : null,
      subFont: sub ? getComputedStyle(sub).fontSize : null,
      plus: cell.querySelector('.bb-metric-open') ? 1 : 0,
    };
  });
  const hint = document.querySelector('.bb-metrics-hint');
  const hs = hint ? getComputedStyle(hint) : null;
  return {
    gridWidth: Number(gr.width.toFixed(1)),
    columns: getComputedStyle(grid).gridTemplateColumns,
    justify: getComputedStyle(grid).justifyContent,
    hint: hint ? { text: hint.textContent, font: hs.fontSize, display: hs.display } : null,
    metrics,
  };
})()"""

ROWS_EXPR = """(() => {
  const labels = [...document.querySelectorAll('.bb-label')];
  const bad = labels.filter((el) => /chamadas/.test(el.textContent) || /chamadas/.test(el.closest('.bb-row')?.title || ''));
  const badge = [...document.querySelectorAll('.bb-badge--calls')].map((el) => el.textContent);
  const runs = [...document.querySelectorAll('.bb-run')];
  const pick = (text) => runs.find((run) => run.querySelector('.bb-label')?.textContent === text);
  const two = pick('write · plano-fase4.md');
  const one = pick('shell · powerprofilesctl');
  return {
    rows: labels.length,
    inAction: bad.length,
    twoLines: labels.filter((el) => el.getClientRects().length > 1).length,
    badges: badge.slice(0, 3),
    twoBadge: two?.querySelector('.bb-badge--calls')?.textContent ?? null,
    oneBadge: one?.querySelector('.bb-badge--calls')?.textContent ?? null,
  };
})()"""

DENSITY_EXPR = """(() => {
  const list = document.querySelector('.bb-list');
  const lr = list.getBoundingClientRect();
  const rows = [...document.querySelectorAll('.bb-run .bb-row')].map((el) => el.getBoundingClientRect());
  const complete = rows.filter((r) => r.top >= lr.top - 0.5 && r.bottom <= lr.bottom + 0.5).length;
  return { complete, list: Number(lr.height.toFixed(1)), rowHeight: Number(rows[0].height.toFixed(1)) };
})()"""

TAPE_EXPR = """(() => {
  const tape = document.querySelector('.bb-tape');
  const legend = document.querySelector('.bb-tape-legend');
  const track = document.querySelector('.bb-tape-track');
  const items = [...legend.querySelectorAll('.bb-legend-item')];
  const first = items[0];
  const last = items[items.length - 1];
  const tr = tape.getBoundingClientRect();
  const fr = first.getBoundingClientRect();
  const lr = last.getBoundingClientRect();
  const gr = legend.getBoundingClientRect();
  const kr = track.getBoundingClientRect();
  const ts = getComputedStyle(tape);
  const ls = getComputedStyle(legend);
  return {
    left: Number((fr.left - tr.left).toFixed(1)),
    right: Number((tr.right - lr.right).toFixed(1)),
    paddingLeft: ts.paddingLeft,
    paddingRight: ts.paddingRight,
    legendGap: ls.columnGap,
    verticalGap: Number((kr.top - gr.bottom).toFixed(1)),
  };
})()"""


def metrics(width, theme):
    data = visit(width, theme, METRICS_EXPR)
    items = data["metrics"]
    min_gap = min(item["gap"] for item in items)
    sizes = {item["id"]: item["valueFont"] for item in items}
    units = sorted({item["unitFont"] for item in items if item["unitFont"]})
    subs = sorted({item["subFont"] for item in items if item["subFont"]})
    ok = (
        min_gap >= 16
        and data["justify"] == "space-between"
        and data["columns"].count("px") == 5
        and all(item["plus"] == 0 for item in items)
        and all(item["height"] >= 44 for item in items)
        and all(item["haspopup"] == "dialog" for item in items)
        and all((item["aria"] or "").startswith("Abrir métricas de") for item in items)
        and sizes.get("exec") == "38.4px"
        and all(sizes.get(key) == "28px" for key in ("one", "average", "output", "errors"))
        and units == ["14px"]
        and subs == ["14px"]
        and data["hint"] is not None
        and data["hint"]["text"] == "clique para detalhar"
        and data["hint"]["font"] == "14px"
    )
    widths = [item["width"] for item in items]
    gaps = [item["gap"] for item in items]
    values = {item["id"]: item["valueText"] for item in items}
    LINES.append(
        check(
            f"metrics {width} {theme}",
            ok,
            f"grid={data['gridWidth']} columns={data['columns']} widths={widths} heights={[item['height'] for item in items]} gaps={gaps} min_gap={min_gap} values={values} sizes={sizes} units={units} subs={subs} plus=0 haspopup=dialog hint={data['hint']}",
        )
    )


def rows(width, theme):
    data = visit(width, theme, ROWS_EXPR)
    ok = (
        data["inAction"] == 0
        and data["twoLines"] == 0
        and data["twoBadge"] == "2 chamadas"
        and data["oneBadge"] is None
    )
    LINES.append(
        check(
            f"rows {width} {theme}",
            ok,
            f"rows={data['rows']} chamadas_in_action={data['inAction']} two_lines={data['twoLines']} badges={data['badges']} two_badge={data['twoBadge']} one_badge={data['oneBadge']}",
        )
    )


def density(width):
    data = visit(width, "dark", DENSITY_EXPR)
    LINES.append(
        check(
            f"density {width}",
            data["complete"] >= 7,
            f"complete={data['complete']} list={data['list']} row_height={data['rowHeight']}",
        )
    )


def tape(width, theme):
    data = visit(width, theme, TAPE_EXPR)
    ok = data["paddingLeft"] == "12px" and data["legendGap"] == "16px" and data["left"] >= 12 and data["verticalGap"] >= 6
    LINES.append(
        check(
            f"tape {width} {theme}",
            ok,
            f"padding={data['paddingLeft']}/{data['paddingRight']} legend_left={data['left']} legend_right={data['right']} item_gap={data['legendGap']} legend_track_gap={data['verticalGap']}",
        )
    )


for width in (785, 737):
    for theme in ("dark", "light"):
        metrics(width, theme)
    density(width)

metrics(840, "dark")
metrics(840, "light")

for theme in ("dark", "light"):
    rows(380, theme)
    rows(785, theme)
    rows(737, theme)
    tape(785, theme)

LINES.append("ALL_OK" if not FAIL else "FAILURES=" + ",".join(FAIL))
(OUT / "final6-check.txt").write_text("\n".join(LINES) + "\n")
print("\n".join(LINES))
raise SystemExit(0 if not FAIL else 1)
