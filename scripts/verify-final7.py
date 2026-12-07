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
PORT = 9561
LINES = []
FAIL = []


def check(name, ok, detail):
    if not ok:
        FAIL.append(name)
    return f"{name}: {'ok' if ok else 'FAIL'} {detail}"


def start(width, theme, port):
    url = f"{BASE}?theme={theme}&width={width}&wide=1"
    p = subprocess.Popen(
        [
            "google-chrome",
            "--headless=new",
            "--no-sandbox",
            "--disable-gpu",
            f"--remote-debugging-port={port}",
            f"--user-data-dir=/tmp/opencode/codemode-panel/chrome-final7-{port}",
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
    p, wsurl = start(width, theme, PORT)
    try:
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
    const line = cell.querySelector('.bb-metric-line').getBoundingClientRect();
    const parts = [cell.querySelector('.bb-metric-label'), ...cell.querySelectorAll('.bb-metric-line > *')].filter(Boolean);
    const textRight = Math.max(...parts.map((el) => el.getBoundingClientRect().right));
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
      boxGap: Number((divider - line.right).toFixed(1)),
      textGap: Number((divider - textRight).toFixed(1)),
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
    hint: hint ? { text: hint.textContent, font: hs.fontSize } : null,
    metrics,
  };
})()"""

ROWS_EXPR = """(() => {
  const labels = [...document.querySelectorAll('.bb-label')];
  const bad = labels.filter((el) => /chamadas/.test(el.textContent) || /chamadas/.test(el.closest('.bb-row')?.title || ''));
  const runs = [...document.querySelectorAll('.bb-run')];
  const pick = (text) => runs.find((run) => run.querySelector('.bb-label')?.textContent === text);
  const two = pick('write · plano-fase4.md');
  const one = pick('shell · powerprofilesctl');
  const line2 = two?.querySelector('.bb-line2');
  const raw = line2 ? line2.textContent : '';
  const meta = raw
    .replace(/·/g, ' · ')
    .replace(/(\d)(B|KB|MB|GB)(?![A-Za-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  const sep = two?.querySelector('.bb-badge--calls')?.parentElement?.nextElementSibling;
  return {
    rows: labels.length,
    inAction: bad.length,
    twoLines: labels.filter((el) => el.getClientRects().length > 1).length,
    twoBadge: two?.querySelector('.bb-badge--calls')?.textContent ?? null,
    oneBadge: one?.querySelector('.bb-badge--calls')?.textContent ?? null,
    meta,
    sep: sep?.textContent ?? null,
    sepClass: sep?.className ?? null,
    sepPrev: sep?.previousElementSibling?.className ?? null,
    sepNext: sep?.nextElementSibling?.className ?? null,
  };
})()"""

DENSITY_EXPR = """(() => {
  const list = document.querySelector('.bb-list');
  const lr = list.getBoundingClientRect();
  const rows = [...document.querySelectorAll('.bb-run .bb-row')].map((el) => el.getBoundingClientRect());
  const complete = rows.filter((r) => r.top >= lr.top - 0.5 && r.bottom <= lr.bottom + 0.5).length;
  return { complete, list: Number(lr.height.toFixed(1)), rowHeight: Number(rows[0].height.toFixed(1)) };
})()"""


def metrics(width, theme):
    data = visit(width, theme, METRICS_EXPR)
    items = data["metrics"]
    widths = [item["width"] for item in items]
    gaps = [item["boxGap"] for item in items]
    text_min = min(item["textGap"] for item in items)
    sizes = {item["id"]: item["valueFont"] for item in items}
    units = sorted({item["unitFont"] for item in items if item["unitFont"]})
    subs = sorted({item["subFont"] for item in items if item["subFont"]})
    values = {item["id"]: item["valueText"] for item in items}
    equal = max(widths) - min(widths) <= 1
    ok = (
        equal
        and data["justify"] != "space-between"
        and data["columns"].count("px") == 5
        and all(23.5 <= gap <= 48 for gap in gaps)
        and text_min >= 24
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
    LINES.append(
        check(
            f"metrics {width} {theme}",
            ok,
            f"grid={data['gridWidth']} columns={data['columns']} justify={data['justify']} widths={widths} equal={equal} gaps={gaps} text_min={text_min} values={values} sizes={sizes} units={units} subs={subs} plus=0 haspopup=dialog hint={data['hint']}",
        )
    )


def rows(width, theme):
    data = visit(width, theme, ROWS_EXPR)
    ok = (
        data["inAction"] == 0
        and data["twoLines"] == 0
        and data["twoBadge"] == "2 chamadas"
        and data["oneBadge"] is None
        and data["meta"] == "2 chamadas · 40 B · 2,3 s"
        and data["sep"] == "·"
        and "bb-meta-sep" in (data["sepClass"] or "")
        and "bb-badges" in (data["sepPrev"] or "")
        and "bb-bytes" in (data["sepNext"] or "")
    )
    LINES.append(
        check(
            f"rows {width} {theme}",
            ok,
            f"rows={data['rows']} chamadas_in_action={data['inAction']} two_lines={data['twoLines']} two_badge={data['twoBadge']} one_badge={data['oneBadge']} meta={data['meta']!r} sep={data['sep']!r} prev={data['sepPrev']} next={data['sepNext']}",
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


for width in (785, 737):
    for theme in ("dark", "light"):
        metrics(width, theme)
    density(width)

for theme in ("dark", "light"):
    rows(785, theme)
rows(737, "dark")

LINES.append("ALL_OK" if not FAIL else "FAILURES=" + ",".join(FAIL))
(OUT / "final7-check.txt").write_text("\n".join(LINES) + "\n")
print("\n".join(LINES))
raise SystemExit(0 if not FAIL else 1)
