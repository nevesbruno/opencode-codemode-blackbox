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
LINES = []
FAIL = []
PORT = 9701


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

    async def move(self, x, y):
        await self.call(
            "Input.dispatchMouseEvent",
            {"type": "mouseMoved", "x": x, "y": y, "button": "none", "buttons": 0},
        )

    async def click(self, x, y):
        await self.call(
            "Input.dispatchMouseEvent",
            {"type": "mousePressed", "x": x, "y": y, "button": "left", "buttons": 1, "clickCount": 1},
        )
        await self.call(
            "Input.dispatchMouseEvent",
            {"type": "mouseReleased", "x": x, "y": y, "button": "left", "buttons": 0, "clickCount": 1},
        )

    async def key(self, key, code, vk):
        await self.call(
            "Input.dispatchKeyEvent",
            {
                "type": "keyDown",
                "key": key,
                "code": code,
                "windowsVirtualKeyCode": vk,
                "nativeVirtualKeyCode": vk,
            },
        )
        await self.call(
            "Input.dispatchKeyEvent",
            {
                "type": "keyUp",
                "key": key,
                "code": code,
                "windowsVirtualKeyCode": vk,
                "nativeVirtualKeyCode": vk,
            },
        )

    async def shot(self, path):
        result = await self.call("Page.captureScreenshot", {"format": "png"})
        Path(path).write_bytes(base64.b64decode(result["data"]))


async def open_page(url, width, height=900):
    global PORT
    port = PORT
    PORT += 1
    proc = subprocess.Popen(
        [
            "google-chrome",
            "--headless=new",
            "--no-sandbox",
            "--disable-gpu",
            f"--remote-debugging-port={port}",
            f"--user-data-dir=/tmp/opencode/codemode-panel/chrome-final8-{port}",
            f"--window-size={width},{height}",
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
        {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": False},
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


async def wait_modal(cdp, want=True, timeout=5):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        present = await cdp.eval("!!document.querySelector('.bb-adv-modal')")
        if bool(present) == want:
            return True
        await asyncio.sleep(0.08)
    return False


async def wait_selector(cdp, selector, timeout=5):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if await cdp.eval("!!document.querySelector(" + json.dumps(selector) + ")"):
            return True
        await asyncio.sleep(0.08)
    return False


async def click_sel(cdp, selector, allow_outside=False):
    expr = (
        "(() => { const e = document.querySelector("
        + json.dumps(selector)
        + "); if (!e) return null; e.scrollIntoView({ block: 'center', inline: 'nearest' });"
        " const r = e.getBoundingClientRect(); const x = r.left + r.width / 2; const y = r.top + r.height / 2;"
        " const hit = document.elementFromPoint(x, y);"
        " return { x, y, inside: !!hit?.closest('.bb-adv-modal'), at: hit?.className?.baseVal ?? hit?.className }; })()"
    )
    point = await cdp.eval(expr)
    if not point:
        return False
    if not allow_outside and not point["inside"]:
        return False
    await cdp.click(point["x"], point["y"])
    await asyncio.sleep(0.16)
    return True


async def open_metric(cdp, metric):
    await cdp.eval("document.querySelector('[data-metric=" + json.dumps(metric) + "]').click()")
    await asyncio.sleep(0.25)
    return await wait_modal(cdp)


def url_for(theme="dark", width=785, query=""):
    return f"{BASE}?theme={theme}&width={width}{query}"


async def test_five_clicks():
    for metric in ("exec", "one", "average", "output", "errors"):
        proc, cdp = await open_page(url_for(query=f"&wide=1&host=1&panel={metric}"), 785)
        try:
            await wait_modal(cdp)
            rect = await cdp.eval(
                "(() => { const r = document.querySelector('.bb-adv-modal').getBoundingClientRect();"
                " return { left: r.left, top: r.top, width: r.width, height: r.height }; })()"
            )
            points = [(0.18, 0.10), (0.50, 0.24), (0.30, 0.48), (0.70, 0.70), (0.50, 0.88)]
            kept = 0
            for fx, fy in points:
                x = rect["left"] + rect["width"] * fx
                y = rect["top"] + rect["height"] * fy
                inside = await cdp.eval(
                    "(() => { const e = document.elementFromPoint("
                    + str(x)
                    + ","
                    + str(y)
                    + "); return !!e?.closest('.bb-adv-modal'); })()"
                )
                if not inside:
                    break
                await cdp.click(x, y)
                await asyncio.sleep(0.12)
                if not await cdp.eval("!!document.querySelector('.bb-adv-modal')"):
                    break
                kept += 1
            check(
                f"clicks {metric}",
                kept == 5,
                f"kept={kept}/5 host_pointerdown=on",
            )
            # backdrop
            await cdp.click(6, 6)
            await asyncio.sleep(0.18)
            backdrop_closed = not await cdp.eval("!!document.querySelector('.bb-adv-modal')")
            # X
            await open_metric(cdp, metric)
            await click_sel(cdp, ".bb-adv-close")
            await asyncio.sleep(0.15)
            x_closed = not await cdp.eval("!!document.querySelector('.bb-adv-modal')")
            # Escape
            await open_metric(cdp, metric)
            await cdp.key("Escape", "Escape", 27)
            await asyncio.sleep(0.18)
            esc_closed = not await cdp.eval("!!document.querySelector('.bb-adv-modal')")
            check(
                f"close {metric}",
                backdrop_closed and x_closed and esc_closed,
                f"backdrop={backdrop_closed} x={x_closed} escape={esc_closed}",
            )
        finally:
            await close_page(proc, cdp)


async def test_interior_types():
    proc, cdp = await open_page(url_for(query="&wide=1&host=1&panel=exec"), 785)
    try:
        await wait_modal(cdp)
        checks = []
        checks.append(("title", await click_sel(cdp, ".bb-adv-session")))
        checks.append(("summary", await click_sel(cdp, '.bb-adv-navlink[data-nav-section="summary"]') and await click_sel(cdp, ".bb-adv-stat")))
        calls_click = await click_sel(cdp, '.bb-adv-navlink[data-nav-section="calls"]') and await click_sel(cdp, ".bb-adv-bar-row")
        calls_list = await cdp.eval("!!document.querySelector('.bb-adv-run-list')")
        if calls_list:
            await click_sel(cdp, ".bb-adv-back")
        checks.append(("calls", calls_click and calls_list))
        checks.append(("chart", await click_sel(cdp, '.bb-adv-navlink[data-nav-section="average"]') and await click_sel(cdp, ".bb-adv-legend-item")))
        rhythm_click = await click_sel(cdp, '.bb-adv-navlink[data-nav-section="rhythm"]') and await click_sel(cdp, ".bb-adv-block")
        rhythm_list = await cdp.eval("!!document.querySelector('.bb-adv-run-list')")
        if rhythm_list:
            await click_sel(cdp, ".bb-adv-back")
        checks.append(("rhythm", rhythm_click and rhythm_list))
        checks.append(("table", await click_sel(cdp, '.bb-adv-navlink[data-nav-section="subagents"]') and await click_sel(cdp, ".bb-adv-table td")))
        open_now = await cdp.eval("!!document.querySelector('.bb-adv-modal')")
        check("interior title/summary/bars/chart/rhythm/table", open_now and all(v for _, v in checks), f"{checks} open={open_now}")
    finally:
        await close_page(proc, cdp)


async def test_affordance():
    proc, cdp = await open_page(url_for(query="&wide=1&panel=calls"), 785)
    try:
        await wait_modal(cdp)
        await wait_selector(cdp, ".bb-adv-bar-row")
        bar = await cdp.eval(
            "(() => { const e = document.querySelector('.bb-adv-bar-row'); e.scrollIntoView({ block: 'center' });"
            " const r = e.getBoundingClientRect(); const x = r.left + 24; const y = r.top + r.height / 2;"
            " const hit = document.elementFromPoint(x, y);"
            " return { x, y, cursor: getComputedStyle(e).cursor, bg: getComputedStyle(e).backgroundColor,"
            " hit: hit?.closest('.bb-adv-bar-row') === e }; })()"
        )
        await cdp.move(bar["x"], bar["y"])
        await asyncio.sleep(0.35)
        bar_hover = await cdp.eval(
            "(() => { const e = document.querySelector('.bb-adv-bar-row'); const bg = getComputedStyle(e).backgroundColor;"
            " const alpha = bg.includes('/') ? Number(bg.split('/')[1].replace(')', '').trim()) :"
            " (bg.startsWith('rgba') ? Number(bg.split(',')[3].replace(')', '').trim()) : 1);"
            " return { hover: e.matches(':hover'), bg, alpha, cursor: getComputedStyle(e).cursor }; })()"
        )
        await cdp.eval("document.querySelector('.bb-adv-navlink[data-nav-section=\"average\"]').click()")
        await asyncio.sleep(0.25)
        await wait_selector(cdp, ".bb-adv-plot-hit")
        chart = await cdp.eval(
            "(() => { const e = document.querySelector('.bb-adv-plot-hit'); const r = e.getBoundingClientRect();"
            " return { x: r.left + r.width / 2, y: r.top + r.height / 2, cursor: getComputedStyle(e).cursor }; })()"
        )
        await cdp.move(chart["x"], chart["y"])
        await asyncio.sleep(0.2)
        surface = await cdp.eval(
            "(() => { const e = document.querySelector('.bb-adv-point-surface');"
            " return e ? { opacity: getComputedStyle(e).opacity, fill: getComputedStyle(e).fill } : null; })()"
        )
        ok = (
            bar["hit"]
            and bar["cursor"] == "pointer"
            and bar_hover["hover"]
            and bar_hover["alpha"] > 0.01
            and chart["cursor"] == "pointer"
            and surface is not None
        )
        check(
            "affordance",
            ok,
            f"bar_hit={bar['hit']} bar_cursor={bar['cursor']} bar_hover={bar_hover['hover']} bar_alpha={bar_hover['alpha']} chart_cursor={chart['cursor']} surface={surface}",
        )
    finally:
        await close_page(proc, cdp)


async def test_chart_detail():
    proc, cdp = await open_page(url_for(query="&wide=1&limit=24&host=1&panel=average"), 785)
    try:
        await wait_modal(cdp)
        point = await cdp.eval(
            "(() => { const p = document.querySelector('.bb-adv-point[data-point-index=\"2\"]');"
            " const hit = p.querySelector('.bb-adv-point-hit').getBoundingClientRect();"
            " const dot = p.querySelector('.bb-adv-point-dot').getBoundingClientRect();"
            " return { id: p.dataset.runId, created: p.dataset.runCreated, calls: p.dataset.runCalls,"
            " aria: p.getAttribute('aria-label'), hitW: hit.width, hitH: hit.height,"
            " x: dot.left + dot.width / 2, y: dot.top + dot.height / 2 }; })()"
        )
        fetch_before = await cdp.eval("window.__bbFetchCount ?? 0")
        await cdp.click(point["x"], point["y"])
        await asyncio.sleep(0.35)
        detail = await cdp.eval(
            "(() => { const d = document.querySelector('.bb-adv-detail'); if (!d) return null;"
            " const pre = [...d.querySelectorAll('.bb-adv-detail-pre')];"
            " const run = (window.__bbRuns ?? []).find((r) => r.id === d.getAttribute('data-detail-run'));"
            " return { id: d.getAttribute('data-detail-run'), created: d.getAttribute('data-detail-created'),"
            " calls: d.getAttribute('data-detail-calls'), pager: d.querySelector('.bb-adv-pager-count')?.textContent,"
            " hour: d.querySelector('.bb-adv-fact .bb-adv-fact-value')?.textContent,"
            " script: pre[0]?.textContent ?? null, output: pre[1]?.textContent ?? null,"
            " sourceScript: run?.script ?? null, sourceOutput: run?.output ?? null,"
            " copyButtons: d.querySelectorAll('.bb-adv-copy').length,"
            " ms: Number(d.getAttribute('data-render-ms')) }; })()"
        )
        fetch_after = await cdp.eval("window.__bbFetchCount ?? 0")
        ok = (
            detail is not None
            and detail["id"] == point["id"]
            and detail["created"] == point["created"]
            and detail["calls"] == point["calls"]
            and detail["pager"] == "3 de 24"
            and abs(point["hitW"] - 24) < 0.2
            and abs(point["hitH"] - 24) < 0.2
            and point["aria"].endswith(f"{point['calls']} chamadas")
            and point["aria"].startswith(detail["hour"])
            and detail["script"] == detail["sourceScript"]
            and detail["output"] == detail["sourceOutput"]
            and detail["copyButtons"] == 2
        )
        check(
            "chart point detail",
            ok,
            f"pager={detail and detail['pager']} id_match={detail and detail['id'] == point['id']} hour={detail and detail['hour']} calls={detail and detail['calls']} hit={point['hitW']:.1f}x{point['hitH']:.1f} script_full={detail and detail['script'] == detail['sourceScript']} copy={detail and detail['copyButtons']}",
        )
        check("chart detail fetch", fetch_after == fetch_before, f"before={fetch_before} after={fetch_after}")
        check("chart detail render", detail is not None and detail["ms"] < 50, f"ms={detail and detail['ms']}")

        await click_sel(cdp, ".bb-adv-pager button:last-of-type")
        next_pager = await cdp.eval("document.querySelector('.bb-adv-pager-count')?.textContent")
        await click_sel(cdp, ".bb-adv-pager button:first-of-type")
        prev_pager = await cdp.eval("document.querySelector('.bb-adv-pager-count')?.textContent")
        check("detail prev next", next_pager == "4 de 24" and prev_pager == "3 de 24", f"next={next_pager} prev={prev_pager}")

        await cdp.key("Escape", "Escape", 27)
        await asyncio.sleep(0.2)
        back_to_main = await cdp.eval("!!document.querySelector('.bb-adv-modal') && !document.querySelector('.bb-adv-detail')")
        await cdp.eval("document.querySelector('.bb-adv-point[data-point-index=\"0\"]').focus()")
        await cdp.key("ArrowRight", "ArrowRight", 39)
        await cdp.key("ArrowRight", "ArrowRight", 39)
        await asyncio.sleep(0.15)
        active = await cdp.eval("document.activeElement?.getAttribute('data-point-index')")
        await cdp.key("Enter", "Enter", 13)
        await asyncio.sleep(0.3)
        entered_pager = await cdp.eval("document.querySelector('.bb-adv-pager-count')?.textContent")
        check("chart arrows", back_to_main and active == "2" and entered_pager == "3 de 24", f"active={active} pager={entered_pager}")
        await cdp.key("Escape", "Escape", 27)
        await asyncio.sleep(0.2)
        first_esc = await cdp.eval("!!document.querySelector('.bb-adv-modal') && !document.querySelector('.bb-adv-detail')")
        await cdp.key("Escape", "Escape", 27)
        await asyncio.sleep(0.2)
        second_esc = not await cdp.eval("!!document.querySelector('.bb-adv-modal')")
        check("chart escape", first_esc and second_esc, f"detail_to_main={first_esc} close={second_esc}")
    finally:
        await close_page(proc, cdp)


async def bucket_case(cdp, bucket):
    expected = await cdp.eval(
        "(() => { const runs = window.__bbRuns ?? [];"
        f" return runs.filter((r) => r.calls {">= 11" if bucket == "elevenPlus" else ">= 4 && r.calls <= 10"}).length; }})()"
    )
    await cdp.eval("document.querySelector('[data-bucket=\"" + bucket + "\"]').click()")
    await asyncio.sleep(0.3)
    data = await cdp.eval(
        "(() => { const rows = [...document.querySelectorAll('.bb-adv-run')];"
        " return { count: rows.length, calls: rows.map((r) => Number(r.dataset.calls)),"
        " title: document.querySelector('.bb-adv-view-title')?.textContent,"
        " chevrons: document.querySelectorAll('.bb-adv-run .bb-adv-chevron').length }; })()"
    )
    return expected, data


async def test_buckets():
    proc, cdp = await open_page(url_for(query="&wide=1&host=1&panel=calls"), 785)
    try:
        await wait_modal(cdp)
        expected, data = await bucket_case(cdp, "elevenPlus")
        ok = data["count"] == expected and all(calls >= 11 for calls in data["calls"]) and data["chevrons"] == data["count"]
        check("bucket 11+", ok, f"count={data['count']} expected={expected} calls={data['calls']} title={data['title']!r}")
        await click_sel(cdp, ".bb-adv-back")
        expected, data = await bucket_case(cdp, "fourTen")
        ok = data["count"] == expected and all(4 <= calls <= 10 for calls in data["calls"]) and data["chevrons"] == data["count"]
        check("bucket 4 a 10", ok, f"count={data['count']} expected={expected} calls={data['calls']} title={data['title']!r}")
        await click_sel(cdp, ".bb-adv-run")
        pager = await cdp.eval("document.querySelector('.bb-adv-pager-count')?.textContent")
        await click_sel(cdp, ".bb-adv-back")
        button_back = await cdp.eval("!!document.querySelector('.bb-adv-run-list')")
        await click_sel(cdp, ".bb-adv-run")
        await cdp.key("Escape", "Escape", 27)
        await asyncio.sleep(0.18)
        list_back = await cdp.eval("!!document.querySelector('.bb-adv-modal') && !!document.querySelector('.bb-adv-run-list')")
        await cdp.key("Escape", "Escape", 27)
        await asyncio.sleep(0.18)
        closed = not await cdp.eval("!!document.querySelector('.bb-adv-modal')")
        check(
            "bucket escape",
            button_back and list_back and closed,
            f"button_back={button_back} detail_to_list={list_back} second_escape_closed={closed} pager={pager!r}",
        )
    finally:
        await close_page(proc, cdp)


async def test_rhythm():
    proc, cdp = await open_page(url_for(query="&wide=1&host=1&panel=rhythm"), 785)
    try:
        await wait_modal(cdp)
        await cdp.eval("document.querySelector('[data-block-index=\"0\"]').click()")
        await asyncio.sleep(0.3)
        data = await cdp.eval(
            "(() => { const rows = [...document.querySelectorAll('.bb-adv-run')];"
            " return { count: rows.length, title: document.querySelector('.bb-adv-view-title')?.textContent }; })()"
        )
        check("rhythm block", data["count"] == 10, f"count={data['count']} title={data['title']!r}")
        await cdp.eval("document.querySelector('.bb-adv-run').click()")
        await asyncio.sleep(0.3)
        pager = await cdp.eval("document.querySelector('.bb-adv-pager-count')?.textContent")
        check("rhythm detail", pager == "1 de 10", f"pager={pager!r}")
    finally:
        await close_page(proc, cdp)


async def capture(url, width, action, path):
    proc, cdp = await open_page(url, width)
    try:
        await wait_modal(cdp)
        await action(cdp)
        await asyncio.sleep(0.25)
        await cdp.shot(path)
    finally:
        await close_page(proc, cdp)


async def noop(cdp):
    return None


async def click_point_three(cdp):
    await click_sel(cdp, '.bb-adv-point[data-point-index="3"] .bb-adv-point-hit')
    await asyncio.sleep(0.25)


async def click_bucket_four(cdp):
    await cdp.eval("document.querySelector('[data-bucket=\"fourTen\"]').click()")
    await asyncio.sleep(0.25)


async def main():
    await test_five_clicks()
    await test_interior_types()
    await test_affordance()
    await test_chart_detail()
    await test_buckets()
    await test_rhythm()

    for theme in ("dark", "light"):
        await capture(
            url_for(theme, 785, "&live=1&panel=average"),
            785,
            noop,
            OUT / f"final8-modal-785-{theme}.png",
        )
        await capture(
            url_for(theme, 785, "&live=1&panel=average"),
            785,
            click_point_three,
            OUT / f"final8-detail-785-{theme}.png",
        )
        await capture(
            url_for(theme, 785, "&live=1&panel=calls"),
            785,
            click_bucket_four,
            OUT / f"final8-bucket-785-{theme}.png",
        )
    await capture(
        url_for("dark", 380, "&live=1&panel=average"),
        380,
        noop,
        OUT / "final8-modal-380-dark.png",
    )

    LINES.append("ALL_OK" if not FAIL else "FAILURES=" + ",".join(FAIL))
    (OUT / "final8-check.txt").write_text("\n".join(LINES) + "\n")
    print("\n".join(LINES))
    raise SystemExit(0 if not FAIL else 1)


asyncio.run(main())
