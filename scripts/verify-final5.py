#!/usr/bin/env python3
import asyncio
import base64
import json
import subprocess
import time
import urllib.request
from pathlib import Path

import websockets

OUT = Path("/tmp/opencode/codemode-panel")
BASE = "file:///tmp/opencode/codemode-panel/preview/dist/index.html"
PORT = 9441
LINES = []
FAIL = []


def check(name, ok, detail):
    state = "ok" if ok else "FAIL"
    if not ok:
        FAIL.append(name)
    return f"{name}: {state} {detail}"


def start(width, theme, extra, port):
    url = f"{BASE}?theme={theme}&width={width}{extra}"
    p = subprocess.Popen(
        [
            "google-chrome",
            "--headless=new",
            "--no-sandbox",
            "--disable-gpu",
            f"--remote-debugging-port={port}",
            f"--user-data-dir=/tmp/opencode/codemode-panel/chrome-final5-{port}",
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


async def cdp(wsurl, method, params):
    async with websockets.connect(wsurl) as ws:
        await ws.send(json.dumps({"id": 1, "method": method, "params": params}))
        while True:
            msg = json.loads(await ws.recv())
            if msg.get("id") == 1:
                return msg.get("result")


async def evaluate(wsurl, expr):
    result = await cdp(wsurl, "Runtime.evaluate", {"expression": expr, "returnByValue": True})
    return result["result"].get("value")


def visit(width, theme, extra, expr):
    global PORT
    p, wsurl = start(width, theme, extra, PORT)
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


GAP_EXPR = """(() => {
  const rect = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
  };
  const output = document.querySelector('[data-metric="output"]');
  const number = output ? output.querySelector('.bb-metric-value') : null;
  const unit = output ? output.querySelector('.bb-metric-unit') : null;
  const errors = document.querySelector('[data-metric="errors"]');
  const nr = number ? number.getBoundingClientRect() : null;
  const ur = unit ? unit.getBoundingClientRect() : null;
  const er = errors ? errors.getBoundingClientRect() : null;
  return {
    unitFont: unit ? getComputedStyle(unit).fontSize : null,
    numberUnitGap: nr && ur ? ur.left - nr.right : null,
    dividerGap: ur && er ? er.left - ur.right : null,
    paddingRight: output ? getComputedStyle(output).paddingRight : null,
  };
})()"""

ROW380_EXPR = """(() => {
  const rows = [...document.querySelectorAll('.bb-run')];
  let twoLines = 0;
  let timeAbove = true;
  let metaBelow = true;
  let chevronCentered = true;
  let ellipsis = true;
  const details = [];
  for (const run of rows) {
    const row = run.querySelector('.bb-row');
    const label = run.querySelector('.bb-label');
    const time = run.querySelector('.bb-time');
    const line2 = run.querySelector('.bb-line2');
    const chevron = run.querySelector('.bb-chevron');
    if (!row || !label || !time || !line2 || !chevron) continue;
    const r = row.getBoundingClientRect();
    const l = label.getBoundingClientRect();
    const t = time.getBoundingClientRect();
    const m = line2.getBoundingClientRect();
    const c = chevron.getBoundingClientRect();
    const cs = getComputedStyle(label);
    if (label.getClientRects().length > 1) twoLines += 1;
    if (t.bottom > l.top + 0.5) timeAbove = false;
    if (m.top < l.bottom - 0.5) metaBelow = false;
    if (Math.abs((c.top + c.height / 2) - (r.top + r.height / 2)) > 1.5) chevronCentered = false;
    if (cs.whiteSpace !== 'nowrap' || cs.textOverflow !== 'ellipsis') ellipsis = false;
    details.push({ label: label.textContent, title: row.title, lines: label.getClientRects().length });
  }
  return { rows: rows.length, twoLines, timeAbove, metaBelow, chevronCentered, ellipsis, details };
})()"""

DENSITY_EXPR = """(() => {
  const list = document.querySelector('.bb-list');
  const lr = list.getBoundingClientRect();
  const rows = [...document.querySelectorAll('.bb-run .bb-row')].map((el) => el.getBoundingClientRect());
  const complete = rows.filter((r) => r.top >= lr.top - 0.5 && r.bottom <= lr.bottom + 0.5).length;
  return { complete, list: lr.height, rowHeight: rows[0] ? rows[0].height : null };
})()"""

HOVER_EXPR = """(() => {
  const tile = document.querySelector('.bb-metric');
  const box = tile ? tile.querySelector('.bb-metric-open') : null;
  const plus = box ? box.querySelector('svg') : null;
  const ts = getComputedStyle(tile);
  const bs = box ? getComputedStyle(box) : null;
  const tr = tile.getBoundingClientRect();
  const pr = plus ? plus.getBoundingClientRect() : null;
  return {
    tile: { x: tr.left, y: tr.top, w: tr.width, h: tr.height },
    plus: pr ? { w: pr.width, h: pr.height } : null,
    opacity: bs ? parseFloat(bs.opacity) : null,
    background: ts.backgroundColor,
    boxShadow: ts.boxShadow,
    haspopup: tile.getAttribute('aria-haspopup'),
    ariaLabel: tile.getAttribute('aria-label'),
  };
})()"""


def gaps():
    for width in (737, 840):
        for theme in ("dark", "light"):
            data = visit(width, theme, "", GAP_EXPR)
            ok = (
                data["unitFont"] == "16px"
                and (data["numberUnitGap"] or 0) >= 8
                and (data["dividerGap"] or 0) >= 12
                and data["paddingRight"] == "12px"
            )
            LINES.append(
                check(
                    f"gap {width} {theme}",
                    ok,
                    f"unit={data['unitFont']} number_unit={data['numberUnitGap']:.1f} divider={data['dividerGap']:.1f} padding_right={data['paddingRight']}",
                )
            )


def rows_380():
    for theme in ("dark", "light"):
        data = visit(380, theme, "", ROW380_EXPR)
        ok = data["twoLines"] == 0 and data["timeAbove"] and data["metaBelow"] and data["chevronCentered"] and data["ellipsis"]
        LINES.append(
            check(
                f"rows 380 {theme}",
                ok,
                f"rows={data['rows']} two_lines={data['twoLines']} time_above={data['timeAbove']} meta_below={data['metaBelow']} chevron_center={data['chevronCentered']} ellipsis={data['ellipsis']} detail={data['details'][:2]}",
            )
        )


def density_737():
    data = visit(737, "dark", "", DENSITY_EXPR)
    LINES.append(
        check(
            "density 737",
            data["complete"] >= 7,
            f"complete={data['complete']} list={data['list']:.1f} row_height={data['rowHeight']:.1f}",
        )
    )


def hover_capture():
    global PORT
    p, wsurl = start(737, "dark", "", PORT)
    try:
        asyncio.run(set_viewport(wsurl, 737))
        time.sleep(2.1)
        rest = asyncio.run(evaluate(wsurl, HOVER_EXPR))
        tile = rest["tile"]
        x = tile["x"] + tile["w"] / 2
        y = tile["y"] + tile["h"] / 2
        asyncio.run(cdp(wsurl, "Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y, "button": "none", "buttons": 0}))
        time.sleep(0.4)
        hover = asyncio.run(evaluate(wsurl, HOVER_EXPR))
        shot = asyncio.run(cdp(wsurl, "Page.captureScreenshot", {"format": "png", "captureBeyondViewport": False}))
        (OUT / "final5-hover-737.png").write_bytes(base64.b64decode(shot["data"]))
        ok = (
            rest["plus"]["w"] == 16
            and rest["plus"]["h"] == 16
            and abs(rest["opacity"] - 0.55) < 0.01
            and rest["haspopup"] == "dialog"
            and (rest["ariaLabel"] or "").startswith("Abrir métricas de")
            and hover["background"] != rest["background"]
            and "232, 180, 90" in hover["boxShadow"]
            and abs(hover["opacity"] - 1) < 0.01
        )
        LINES.append(
            check(
                "hover 737 dark",
                ok,
                f"plus={rest['plus']['w']:.0f}x{rest['plus']['h']:.0f} rest_opacity={rest['opacity']:.2f} hover_bg={hover['background']} hover_shadow={hover['boxShadow']} hover_opacity={hover['opacity']:.2f}",
            )
        )
    finally:
        p.terminate()
        try:
            p.wait(timeout=3)
        except Exception:
            p.kill()
        PORT += 1


gaps()
rows_380()
density_737()
hover_capture()
LINES.append("ALL_OK" if not FAIL else "FAILURES=" + ",".join(FAIL))
(OUT / "final5-check.txt").write_text("\n".join(LINES) + "\n")
print("\n".join(LINES))
raise SystemExit(0 if not FAIL else 1)
