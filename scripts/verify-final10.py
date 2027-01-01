#!/usr/bin/env python3
import asyncio
import base64
import json
import os
import subprocess
import time
import urllib.request
from pathlib import Path

import websockets

OUT = Path("/tmp/opencode/codemode-panel")
BASE = "file:///tmp/opencode/codemode-panel/preview/dist/index.html"
LINES = []
FAIL = []
PORT = 9801


def check(name, ok, detail):
    if not ok:
        FAIL.append(name)
    LINES.append(f"{name}: {'ok' if ok else 'FAIL'} {detail}")
    return ok


class CDP:
    def __init__(self, ws):
        self.ws = ws
        self.seq = 0

    async def call(self, method, params):
        self.seq += 1
        ident = self.seq
        await self.ws.send(json.dumps({"id": ident, "method": method, "params": params}))
        while True:
            msg = json.loads(await self.ws.recv())
            if msg.get("id") == ident:
                if "error" in msg:
                    raise RuntimeError(msg["error"])
                return msg.get("result")

    async def eval(self, expression):
        result = await self.call(
            "Runtime.evaluate",
            {"expression": expression, "returnByValue": True, "awaitPromise": True},
        )
        if "exceptionDetails" in result:
            raise RuntimeError(result["exceptionDetails"])
        return result["result"].get("value")

    async def click(self, x, y):
        await self.call(
            "Input.dispatchMouseEvent",
            {"type": "mousePressed", "x": x, "y": y, "button": "left", "buttons": 1, "clickCount": 1},
        )
        await self.call(
            "Input.dispatchMouseEvent",
            {"type": "mouseReleased", "x": x, "y": y, "button": "left", "buttons": 0, "clickCount": 1},
        )

    async def shot(self, path):
        result = await self.call("Page.captureScreenshot", {"format": "png"})
        Path(path).write_bytes(base64.b64decode(result["data"]))


async def open_page(width, theme="dark", extra=""):
    global PORT
    port = PORT
    PORT += 1
    url = f"{BASE}?theme={theme}&width={width}&live=1{extra}"
    proc = subprocess.Popen(
        [
            "google-chrome",
            "--headless=new",
            "--no-sandbox",
            "--disable-gpu",
            f"--remote-debugging-port={port}",
            f"--user-data-dir=/tmp/opencode/codemode-panel/chrome-final10-{port}",
            f"--window-size={width},900",
            url,
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    wsurl = None
    for _ in range(100):
        try:
            data = json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json"))
            wsurl = next(item for item in data if item.get("type") == "page")["webSocketDebuggerUrl"]
            break
        except Exception:
            time.sleep(0.15)
    if not wsurl:
        proc.terminate()
        raise RuntimeError(f"chrome {port} did not start")
    ws = await websockets.connect(wsurl)
    cdp = CDP(ws)
    await cdp.call(
        "Emulation.setDeviceMetricsOverride",
        {"width": width, "height": 900, "deviceScaleFactor": 1, "mobile": False},
    )
    await asyncio.sleep(1.7)
    return proc, cdp


async def close_page(proc, cdp):
    await cdp.ws.close()
    proc.terminate()
    try:
        proc.wait(timeout=3)
    except Exception:
        proc.kill()


FONT_EXPR = """(() => {
  const f = (sel) => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const c = getComputedStyle(e);
    return `${parseFloat(c.fontSize).toFixed(1)}/${parseFloat(c.lineHeight).toFixed(1)}`;
  };
  return {
    title: f('.bb-title'),
    exec: f('.bb-metric[data-metric="exec"] .bb-metric-value'),
    secondary: f('.bb-metric[data-metric="average"] .bb-metric-value'),
    label: f('.bb-metric-label'),
    action: f('.bb-label'),
    meta: f('.bb-line2'),
    badge: f('.bb-badge'),
    bytes: f('.bb-bytes--wide'),
    duration: f('.bb-duration'),
    foot: f('.bb-foot'),
    tracking: (() => { const e = document.querySelector('.bb-metric-label'); return e ? getComputedStyle(e).letterSpacing : null; })(),
  };
})()"""


async def table_for(width, theme):
    proc, cdp = await open_page(width, theme)
    try:
        fonts = await cdp.eval(FONT_EXPR)
        # open the first execution to expose the panel pre
        await cdp.eval("document.querySelector('.bb-run .bb-row').click()")
        await asyncio.sleep(0.25)
        code = await cdp.eval(
            "(() => { const e = document.querySelector('.bb-pre'); if (!e) return null;"
            " const c = getComputedStyle(e); return `${parseFloat(c.fontSize).toFixed(1)}/${parseFloat(c.lineHeight).toFixed(1)}`; })()"
        )
        # open the average modal and then a point detail
        await cdp.eval("document.querySelector('[data-metric=\"average\"]').click()")
        await asyncio.sleep(0.3)
        modal = await cdp.eval(
            "(() => { const e = document.querySelector('.bb-adv-session'); if (!e) return null;"
            " const c = getComputedStyle(e); const s = document.querySelector('.bb-adv-sec-title'); const cs = s ? getComputedStyle(s) : null;"
            " const st = document.querySelector('.bb-adv-stat-value'); const stc = st ? getComputedStyle(st) : null;"
            " const sl = document.querySelector('.bb-adv-stat-label'); const slc = sl ? getComputedStyle(sl) : null;"
            " return { title: `${parseFloat(c.fontSize).toFixed(1)}/${parseFloat(c.lineHeight).toFixed(1)}`,"
            " section: cs ? `${parseFloat(cs.fontSize).toFixed(1)}/${parseFloat(cs.lineHeight).toFixed(1)}` : null,"
            " stat: stc ? `${parseFloat(stc.fontSize).toFixed(1)}/${parseFloat(stc.lineHeight).toFixed(1)}` : null,"
            " stat_label: slc ? `${parseFloat(slc.fontSize).toFixed(1)}/${parseFloat(slc.lineHeight).toFixed(1)}` : null }; })()"
        )
        point = await cdp.eval(
            "(() => { const p = document.querySelector('.bb-adv-point[data-point-index=\"3\"]'); if (!p) return null;"
            " p.scrollIntoView({ block: 'center' }); const d = p.querySelector('.bb-adv-point-dot').getBoundingClientRect();"
            " return { x: d.left + d.width / 2, y: d.top + d.height / 2 }; })()"
        )
        if point:
            await cdp.click(point["x"], point["y"])
            await asyncio.sleep(0.3)
        detail = await cdp.eval(
            "(() => { const d = document.querySelector('.bb-adv-detail'); if (!d) return null;"
            " const f = (sel) => { const e = d.querySelector(sel); if (!e) return null; const c = getComputedStyle(e);"
            " return `${parseFloat(c.fontSize).toFixed(1)}/${parseFloat(c.lineHeight).toFixed(1)}`; };"
            " const pre = d.querySelector('.bb-adv-detail-pre'); const pc = pre ? getComputedStyle(pre) : null;"
            " return { title: f('.bb-adv-detail-title'), label: f('.bb-adv-fact-label'), value: f('.bb-adv-fact-value'),"
            " code: pc ? `${parseFloat(pc.fontSize).toFixed(1)}/${parseFloat(pc.lineHeight).toFixed(1)}` : null }; })()"
        )
        modal_over = await cdp.eval(
            "(() => { const sels = ['.bb-adv-modal', '.bb-adv-head', '.bb-adv-body', '.bb-adv-nav', '.bb-adv-summary'];"
            " return sels.map((s) => { const e = document.querySelector(s); return e ? [s, e.clientWidth, e.scrollWidth] : [s, null, null]; })"
            " .filter((x) => x[1] !== null && x[2] > x[1] + 1); })()"
        )
        LINES.append(
            f"table {width} {theme}:"
            f" title={fonts['title']} exec={fonts['exec']} secondary={fonts['secondary']}"
            f" label={fonts['label']} track={fonts['tracking']} action={fonts['action']}"
            f" meta={fonts['meta']} badge={fonts['badge']} bytes={fonts['bytes']} duration={fonts['duration']}"
            f" code={code} foot={fonts['foot']} modal={modal and modal['title']} section={modal and modal['section']}"
            f" stat={modal and modal['stat']} stat_label={modal and modal['stat_label']}"
            f" detail={detail and detail['title']} fact_label={detail and detail['label']} fact_value={detail and detail['value']}"
            f" modal_code={detail and detail['code']}"
        )
        wide = width in (785, 737)
        expected = {
            "title": "18.0/24.0" if wide else "16.0/22.0",
            "exec": "32.0/36.0",
            "secondary": "21.0/26.0",
            "label": "12.0/16.0",
            "track": "0.72px",
            "action": "15.0/20.0",
            "meta": "13.0/18.0" if wide else "12.0/16.0",
            "badge": "13.0/18.0" if wide else "12.0/16.0",
            "bytes": "13.0/18.0" if wide else "12.0/16.0",
            "duration": "13.0/18.0" if wide else "12.0/16.0",
            "foot": "13.0/17.0" if wide else "12.0/16.0",
            "modal": "20.0/26.0",
            "section": "12.0/16.0",
            "stat": "32.0/36.0",
            "stat_label": "12.0/16.0",
            "detail": "17.0/22.0",
            "fact_label": "12.0/16.0",
            "fact_value": "15.0/20.0",
        }
        expected_code = "14.0/21.0" if wide else "13.0/19.0"
        table_ok = bool(fonts and code and modal and detail and not modal_over)
        misses = []
        if code != expected_code:
            misses.append(("code", code, expected_code))
        if detail["code"] != expected_code:
            misses.append(("modal_code", detail["code"], expected_code))
        for key, value in expected.items():
            if key == "track":
                got = fonts.get("tracking")
            elif key in ("title","exec","secondary","label","action","meta","badge","bytes","duration","foot"):
                got = fonts.get(key)
            elif key == "modal":
                got = modal.get("title") if modal else None
            elif key in ("section","stat","stat_label"):
                got = modal.get(key) if modal else None
            elif key == "detail":
                got = detail.get("title") if detail else None
            elif key == "fact_label":
                got = detail.get("label") if detail else None
            elif key == "fact_value":
                got = detail.get("value") if detail else None
            if got != value:
                misses.append((key, got, value))
        table_ok = table_ok and not misses
        check(f"table {width} {theme}", bool(table_ok), f"expected_code={expected_code} misses={misses} modal_overflow={modal_over}")
    finally:
        await close_page(proc, cdp)


async def gaps_for(width, theme):
    proc, cdp = await open_page(width, theme)
    try:
        data = await cdp.eval(
            """(() => {
              const grid = document.querySelector('.bb-metrics');
              const cells = [...grid.querySelectorAll('.bb-metric')];
              const gr = grid.getBoundingClientRect();
              const out = cells.map((cell, index) => {
                const rect = cell.getBoundingClientRect();
                const label = cell.querySelector('.bb-metric-label');
                const range = document.createRange();
                range.selectNodeContents(label);
                const values = [...cell.querySelectorAll('.bb-metric-line > *')].map((e) => e.getBoundingClientRect().right);
                const contentRight = Math.max(range.getBoundingClientRect().right, ...values);
                const next = cells[index + 1];
                const sameRow = next && Math.abs(next.getBoundingClientRect().top - rect.top) < 1;
                const divider = sameRow ? next.getBoundingClientRect().left : gr.right;
                return { id: cell.dataset.metric, width: Number(rect.width.toFixed(1)), gap: Number((divider - contentRight).toFixed(1)) };
              });
              const average = cells.find((cell) => cell.dataset.metric === 'average');
              const sub = average.querySelector('.bb-metric-sub');
              const old = sub.textContent;
              sub.textContent = '120 exec';
              const label = average.querySelector('.bb-metric-label');
              const range = document.createRange();
              range.selectNodeContents(label);
              const contentRight = Math.max(range.getBoundingClientRect().right, ...[...average.querySelectorAll('.bb-metric-line > *')].map((e) => e.getBoundingClientRect().right));
              const next = average.nextElementSibling;
              const divider = next ? next.getBoundingClientRect().left : gr.right;
              const slack120 = Number((divider - contentRight).toFixed(1));
              sub.textContent = old;
              const list = document.querySelector('.bb-list');
              const lr = list.getBoundingClientRect();
              const rows = [...document.querySelectorAll('.bb-run')].map((e) => e.getBoundingClientRect());
              const h = (selector) => { const e = document.querySelector(selector); return e ? Number(e.getBoundingClientRect().height.toFixed(1)) : null; };
              const legend = document.querySelector('.bb-tape-legend');
              return {
                grid: Number(gr.width.toFixed(1)),
                widths: out.map((row) => row.width),
                gaps: out.map((row) => row.gap),
                minGap: Math.min(...out.map((row) => row.gap)),
                slack120,
                head: h('.bb-head'),
                tape: h('.bb-tape'),
                foot: h('.bb-foot'),
                row: h('.bb-row'),
                list: Number(lr.height.toFixed(1)),
                complete: rows.filter((r) => r.top >= lr.top - 0.5 && r.bottom <= lr.bottom + 0.5).length,
                legendHeight: legend ? legend.clientHeight : null,
                legendWidth: legend ? [legend.clientWidth, legend.scrollWidth] : null,
              };
            })()"""
        )
        ok = data["minGap"] >= 16 and data["slack120"] >= 16
        if width in (785, 737):
            ok = ok and data["head"] <= 120 and data["tape"] <= 64 and data["foot"] <= 32 and data["row"] == 56 and data["complete"] >= 11
        if width == 380:
            ok = ok and data["foot"] == 32 and data["row"] == 72 and data["tape"] <= 64 and data["legendHeight"] == 18 and data["legendWidth"][0] == data["legendWidth"][1]
        LINES.append(
            f"gaps {width} {theme}: {'ok' if ok else 'FAIL'} grid={data['grid']} widths={data['widths']} gaps={data['gaps']} min={data['minGap']} slack120={data['slack120']} head={data['head']} tape={data['tape']} foot={data['foot']} row={data['row']} complete={data['complete']} legend={data['legendWidth']} legend_h={data['legendHeight']}"
        )
        if not ok:
            FAIL.append(f"gaps {width} {theme}")
    finally:
        await close_page(proc, cdp)


OVERFLOW_SELS = [
    ".bb-root",
    ".bb-head",
    ".bb-head-top",
    ".bb-title-row",
    ".bb-title",
    ".bb-metrics",
    ".bb-metric",
    ".bb-metric-label",
    ".bb-metric-line",
    ".bb-tape",
    ".bb-tape-legend",
    ".bb-tape-track",
    ".bb-tape-axis",
    ".bb-toolbar",
    ".bb-foot",
    ".bb-foot-main",
    ".bb-foot-item",
    ".bb-body",
    ".bb-list",
]


async def overflow(width, theme):
    proc, cdp = await open_page(width, theme)
    try:
        data = await cdp.eval(
            "(() => { const sels = "
            + json.dumps(OVERFLOW_SELS)
            + "; const bad = [];"
            " for (const s of sels) { const es = [...document.querySelectorAll(s)];"
            " for (const e of es) { if (e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1) bad.push([s, e.clientWidth, e.scrollWidth]); } }"
            " const d = document.documentElement;"
            " if (d.scrollWidth > d.clientWidth + 1) bad.push(['document', d.clientWidth, d.scrollWidth]);"
            " return { bad, doc: [d.clientWidth, d.scrollWidth] }; })()"
        )
        check(f"overflow {width} {theme}", not data["bad"], f"bad={data['bad']} doc={data['doc']}")
    finally:
        await close_page(proc, cdp)


async def capture(width, theme, extra, path):
    proc, cdp = await open_page(width, theme, extra)
    try:
        await asyncio.sleep(0.2)
        await cdp.shot(path)
    finally:
        await close_page(proc, cdp)


async def capture_modal_detail(theme, detail, path):
    proc, cdp = await open_page(785, theme, "&panel=average")
    try:
        await asyncio.sleep(0.3)
        if detail:
            point = await cdp.eval(
                "(() => { const p = document.querySelector('.bb-adv-point[data-point-index=\"3\"]'); p.scrollIntoView({ block: 'center' });"
                " const d = p.querySelector('.bb-adv-point-dot').getBoundingClientRect(); return { x: d.left + d.width / 2, y: d.top + d.height / 2 }; })()"
            )
            await cdp.click(point["x"], point["y"])
            await asyncio.sleep(0.3)
        await cdp.shot(path)
    finally:
        await close_page(proc, cdp)


async def host_capture():
    # Host capture already recorded on screen; the crop uses the OpenCode panel.
    host = OUT / "host-screen.png"
    if not host.exists():
        host = OUT / "host-screen10.png"
    crop = OUT / "host-crop10.png"
    subprocess.run(
        ["convert", str(host), "-crop", "472x900+1442+50", "+repage", str(crop)],
        check=True,
    )
    panel = OUT / "final10-785-light.png"
    out = OUT / "final10-host-785.png"
    subprocess.run(
        [
            "convert",
            "-size",
            "1273x900",
            "xc:#101010",
            str(crop),
            "-geometry",
            "+0+0",
            "-composite",
            str(panel),
            "-geometry",
            "+488+0",
            "-composite",
            str(out),
        ],
        check=True,
    )
    detail = subprocess.check_output(["identify", "-format", "%wx%h", str(out)]).decode().strip()
    check("host capture", out.exists() and detail == "1273x900", f"path={out} size={detail}")


async def main():
    for width in (785, 737, 380):
        await table_for(width, "dark")
        await gaps_for(width, "dark")

    for width in (380, 737, 785, 840):
        for theme in ("dark", "light"):
            await overflow(width, theme)

    for width in (785, 737, 380, 840):
        for theme in ("dark", "light"):
            await capture(width, theme, "", OUT / f"final10-{width}-{theme}.png")

    for theme in ("dark", "light"):
        await capture_modal_detail(theme, False, OUT / f"final10-modal-785-{theme}.png")
        await capture_modal_detail(theme, True, OUT / f"final10-detail-785-{theme}.png")

    await host_capture()

    LINES.append("ALL_OK" if not FAIL else "FAILURES=" + ",".join(FAIL))
    (OUT / "final10-check.txt").write_text("\n".join(LINES) + "\n")
    print("\n".join(LINES))
    raise SystemExit(0 if not FAIL else 1)


asyncio.run(main())
