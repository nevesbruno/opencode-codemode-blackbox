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
PORT = 9901
SECTIONS = {
    "exec": "summary",
    "one": "calls",
    "average": "average",
    "output": "output",
    "errors": "rhythm",
}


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

    async def key(self, key, code, vk, modifiers=0):
        await self.call(
            "Input.dispatchKeyEvent",
            {
                "type": "keyDown",
                "key": key,
                "code": code,
                "windowsVirtualKeyCode": vk,
                "nativeVirtualKeyCode": vk,
                "modifiers": modifiers,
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
                "modifiers": modifiers,
            },
        )

    async def shot(self, path):
        result = await self.call("Page.captureScreenshot", {"format": "png"})
        Path(path).write_bytes(base64.b64decode(result["data"]))


async def open_page(width, theme="dark", query=""):
    global PORT
    port = PORT
    PORT += 1
    url = f"{BASE}?theme={theme}&width={width}{query}"
    proc = subprocess.Popen(
        [
            "google-chrome",
            "--headless=new",
            "--no-sandbox",
            "--disable-gpu",
            f"--remote-debugging-port={port}",
            f"--user-data-dir=/tmp/opencode/codemode-panel/chrome-final11-{port}",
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


async def wait_overlay(cdp, want=True, timeout=5):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        present = await cdp.eval("!!document.querySelector('.bb-adv-overlay')")
        if bool(present) == want:
            return True
        await asyncio.sleep(0.08)
    return False


async def click_sel(cdp, selector):
    point = await cdp.eval(
        "(() => { const e = document.querySelector(" + json.dumps(selector) + "); if (!e) return null;"
        " e.scrollIntoView({ block: 'center', inline: 'nearest' }); const r = e.getBoundingClientRect();"
        " const x = r.left + r.width / 2, y = r.top + r.height / 2; const hit = document.elementFromPoint(x, y);"
        " return { x, y, inside: !!hit?.closest('.bb-adv-overlay') }; })()"
    )
    if not point or not point["inside"]:
        return False
    await cdp.click(point["x"], point["y"])
    await asyncio.sleep(0.16)
    return True


async def open_metric(cdp, metric):
    await cdp.eval("document.querySelector('[data-metric=" + json.dumps(metric) + "]').click()")
    await asyncio.sleep(0.25)
    return await wait_overlay(cdp)


async def test_metrics_clicks():
    proc, cdp = await open_page(785, query="&wide=1")
    try:
        total_clicks = 0
        kept = 0
        sections_ok = True
        focus_return = True
        for metric, section in SECTIONS.items():
            await open_metric(cdp, metric)
            info = await cdp.eval(
                "(() => { const o = document.querySelector('.bb-adv-overlay');"
                " const focused = document.querySelector('.bb-adv-sec[data-focus=\"true\"]');"
                " return { w: o?.clientWidth, active: focused?.id, closeFocus: document.activeElement?.classList.contains('bb-adv-close'),"
                " parent: o?.parentElement?.classList.contains('bb-root'), role: o?.getAttribute('role'), modal: o?.getAttribute('aria-modal') }; })()"
            )
            sections_ok = sections_ok and info["active"] == f"bb-sec-{section}" and info["w"] == 785 and info["parent"] and info["role"] == "dialog" and info["modal"] == "true" and info["closeFocus"]
            rect = await cdp.eval(
                "(() => { const r = document.querySelector('.bb-adv-overlay').getBoundingClientRect();"
                " return { left: r.left, top: r.top, width: r.width, height: r.height }; })()"
            )
            for fx, fy in ((0.2, 0.15), (0.5, 0.35), (0.3, 0.6), (0.7, 0.8)):
                x = rect["left"] + rect["width"] * fx
                y = rect["top"] + rect["height"] * fy
                inside = await cdp.eval(
                    "(() => { const e = document.elementFromPoint(" + str(x) + "," + str(y) + ");"
                    " return !!e?.closest('.bb-adv-overlay'); })()"
                )
                if not inside:
                    break
                total_clicks += 1
                await cdp.click(x, y)
                await asyncio.sleep(0.1)
                if await cdp.eval("!!document.querySelector('.bb-adv-overlay')"):
                    kept += 1
            await click_sel(cdp, ".bb-adv-close")
            await asyncio.sleep(0.2)
            closed = not await cdp.eval("!!document.querySelector('.bb-adv-overlay')")
            active = await cdp.eval("document.activeElement?.getAttribute('data-metric')")
            focus_return = focus_return and closed and active == metric
        check("5 metrics sections", sections_ok, f"sections={list(SECTIONS.values())} width=785 parent=bb-root role=dialog")
        check("20 overlay clicks", total_clicks == 20 and kept == 20, f"clicks={total_clicks} kept={kept}")
        check("focus return metric", focus_return, f"returned={focus_return}")
    finally:
        await close_page(proc, cdp)


async def test_focus_trap():
    proc, cdp = await open_page(785, query="&wide=1&panel=average")
    try:
        await wait_overlay(cdp)
        first_last = await cdp.eval(
            "(() => { const o = document.querySelector('.bb-adv-overlay');"
            " const list = [...o.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex=\"-1\"])')].filter((e) => e.getClientRects().length > 0);"
            " return { count: list.length, first: list[0]?.className?.baseVal ?? list[0]?.className, last: list[list.length - 1]?.className?.baseVal ?? list[list.length - 1]?.className }; })()"
        )
        # focus the last and Tab; focus the first and Shift+Tab
        await cdp.eval("(() => { const o = document.querySelector('.bb-adv-overlay'); const list = [...o.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex=\"-1\"])')].filter((e) => e.getClientRects().length > 0); list[list.length - 1].focus(); })()")
        await cdp.key("Tab", "Tab", 9)
        after_last = await cdp.eval("!!document.activeElement?.closest('.bb-adv-overlay')")
        await cdp.eval("(() => { const o = document.querySelector('.bb-adv-overlay'); const list = [...o.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex=\"-1\"])')].filter((e) => e.getClientRects().length > 0); list[0].focus(); })()")
        await cdp.key("Tab", "Tab", 9, 8)
        after_first = await cdp.eval("!!document.activeElement?.closest('.bb-adv-overlay')")
        inside = True
        for _ in range(12):
            await cdp.key("Tab", "Tab", 9)
            inside = inside and await cdp.eval("!!document.activeElement?.closest('.bb-adv-overlay')")
        for _ in range(12):
            await cdp.key("Tab", "Tab", 9, 8)
            inside = inside and await cdp.eval("!!document.activeElement?.closest('.bb-adv-overlay')")
        check("focus trap", after_last and after_first and inside, f"focusables={first_last['count']} last_to_first={after_last} first_to_last={after_first} 24_cycles_inside={inside}")
        await click_sel(cdp, ".bb-adv-close")
        await asyncio.sleep(0.2)
        active = await cdp.eval("document.activeElement?.getAttribute('data-metric')")
        check("focus close metric", active == "average", f"active={active}")
    finally:
        await close_page(proc, cdp)


async def test_escape():
    proc, cdp = await open_page(785, query="&wide=1&panel=average")
    try:
        await wait_overlay(cdp)
        await cdp.key("Escape", "Escape", 27)
        await asyncio.sleep(0.2)
        root_closed = not await cdp.eval("!!document.querySelector('.bb-adv-overlay')")
        active = await cdp.eval("document.activeElement?.getAttribute('data-metric')")
        await open_metric(cdp, "average")
        point = await cdp.eval(
            "(() => { const p = document.querySelector('.bb-adv-point[data-point-index=\"3\"]'); p.scrollIntoView({ block: 'center' });"
            " const r = p.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()"
        )
        await cdp.click(point["x"], point["y"])
        await asyncio.sleep(0.3)
        detail = await cdp.eval("!!document.querySelector('.bb-adv-detail')")
        await cdp.key("Escape", "Escape", 27)
        await asyncio.sleep(0.2)
        detail_to_main = await cdp.eval("!!document.querySelector('.bb-adv-overlay') && !document.querySelector('.bb-adv-detail')")
        await cdp.key("Escape", "Escape", 27)
        await asyncio.sleep(0.2)
        second_closed = not await cdp.eval("!!document.querySelector('.bb-adv-overlay')")
        check("escape levels", root_closed and active == "average" and detail and detail_to_main and second_closed, f"root_closed={root_closed} active={active} detail={detail} detail_to_main={detail_to_main} second_closed={second_closed}")
    finally:
        await close_page(proc, cdp)


async def test_drilldown():
    proc, cdp = await open_page(785, query="&wide=1&limit=24&panel=average")
    try:
        await wait_overlay(cdp)
        point = await cdp.eval(
            "(() => { const p = document.querySelector('.bb-adv-point[data-point-index=\"2\"]'); p.scrollIntoView({ block: 'center' });"
            " const r = p.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()"
        )
        await cdp.click(point["x"], point["y"])
        await asyncio.sleep(0.3)
        pager = await cdp.eval("document.querySelector('.bb-adv-pager-count')?.textContent")
        await click_sel(cdp, ".bb-adv-pager button:last-of-type")
        next_pager = await cdp.eval("document.querySelector('.bb-adv-pager-count')?.textContent")
        await click_sel(cdp, ".bb-adv-pager button:first-of-type")
        prev_pager = await cdp.eval("document.querySelector('.bb-adv-pager-count')?.textContent")
        check("chart drilldown", pager == "3 de 24" and next_pager == "4 de 24" and prev_pager == "3 de 24", f"pager={pager} next={next_pager} prev={prev_pager}")
        await cdp.key("Escape", "Escape", 27)
        await cdp.key("Escape", "Escape", 27)
        await asyncio.sleep(0.2)
        closed = not await cdp.eval("!!document.querySelector('.bb-adv-overlay')")
        check("chart close", closed, f"closed={closed}")
    finally:
        await close_page(proc, cdp)

    proc, cdp = await open_page(785, query="&wide=1&panel=calls")
    try:
        await wait_overlay(cdp)
        await cdp.eval("document.querySelector('[data-bucket=\"elevenPlus\"]').click()")
        await asyncio.sleep(0.3)
        data = await cdp.eval(
            "(() => { const rows = [...document.querySelectorAll('.bb-adv-run')];"
            " return { count: rows.length, calls: rows.map((r) => Number(r.dataset.calls)), chevrons: document.querySelectorAll('.bb-adv-run .bb-adv-chevron').length }; })()"
        )
        await click_sel(cdp, ".bb-adv-run")
        pager = await cdp.eval("document.querySelector('.bb-adv-pager-count')?.textContent")
        await click_sel(cdp, ".bb-adv-pager button:last-of-type")
        next_pager = await cdp.eval("document.querySelector('.bb-adv-pager-count')?.textContent")
        await cdp.key("Escape", "Escape", 27)
        await asyncio.sleep(0.2)
        back_list = await cdp.eval("!!document.querySelector('.bb-adv-run-list')")
        await cdp.key("Escape", "Escape", 27)
        await asyncio.sleep(0.2)
        closed = not await cdp.eval("!!document.querySelector('.bb-adv-overlay')")
        check("bucket 11+", data["count"] == 2 and data["calls"] == [15, 12] and data["chevrons"] == 2 and pager == "1 de 2" and next_pager == "2 de 2" and back_list and closed, f"count={data['count']} calls={data['calls']} pager={pager} next={next_pager} back={back_list} closed={closed}")
    finally:
        await close_page(proc, cdp)

    proc, cdp = await open_page(785, query="&wide=1&panel=rhythm")
    try:
        await wait_overlay(cdp)
        await cdp.eval("document.querySelector('[data-block-index=\"0\"]').click()")
        await asyncio.sleep(0.3)
        count = await cdp.eval("document.querySelectorAll('.bb-adv-run').length")
        await click_sel(cdp, ".bb-adv-run")
        pager = await cdp.eval("document.querySelector('.bb-adv-pager-count')?.textContent")
        check("rhythm block", count == 10 and pager == "1 de 10", f"rows={count} pager={pager}")
    finally:
        await close_page(proc, cdp)


async def test_fetch_render():
    proc, cdp = await open_page(785, query="&wide=1&panel=average")
    try:
        await wait_overlay(cdp)
        before = await cdp.eval("window.__bbFetchCount ?? 0")
        ms = await cdp.eval("Number(document.querySelector('.bb-adv-overlay')?.getAttribute('data-render-ms'))")
        after = await cdp.eval("window.__bbFetchCount ?? 0")
        check("overlay fetch", after == before, f"before={before} after={after}")
        check("overlay render", ms < 50, f"ms={ms}")
    finally:
        await close_page(proc, cdp)


async def test_layout():
    for width in (380, 737, 785, 840):
        for theme in ("dark", "light"):
            proc, cdp = await open_page(width, theme, "&live=1&panel=average")
            try:
                await wait_overlay(cdp)
                data = await cdp.eval(
                    "(() => { const o = document.querySelector('.bb-adv-overlay'); const root = document.querySelector('.bb-root');"
                    " const m = document.querySelector('.bb-adv-modal'); const head = document.querySelector('.bb-adv-head'); const body = document.querySelector('.bb-adv-body');"
                    " const nav = document.querySelector('.bb-adv-nav'); const summary = document.querySelector('.bb-adv-summary'); const chart = document.querySelector('.bb-adv-chart');"
                    " const rhythm = document.querySelector('.bb-adv-rhythm'); const table = document.querySelector('.bb-adv-table-wrap');"
                    " const gr = o.getBoundingClientRect(), rr = root.getBoundingClientRect();"
                    " const over = [o,m,head,body,nav,summary,chart,rhythm,table].filter(Boolean).map((e) => [e.className?.baseVal ?? e.className, e.clientWidth, e.scrollWidth]).filter((x) => x[1] !== null && x[2] > x[1] + 1);"
                    " const d = document.documentElement; if (d.scrollWidth > d.clientWidth + 1) over.push(['document', d.clientWidth, d.scrollWidth]);"
                    " const beforeTop = head.getBoundingClientRect().top; body.scrollTop = 200;"
                    " return { w: o.clientWidth, rootW: root.clientWidth, h: o.clientHeight, rootH: root.clientHeight, parent: o.parentElement === root, role: o.getAttribute('role'), modal: o.getAttribute('aria-modal'), summaryCols: getComputedStyle(summary).gridTemplateColumns.split(' ').length, chartW: chart.clientWidth, over, headTop: head.getBoundingClientRect().top, bodyScroll: body.scrollTop, beforeTop, doc: [d.clientWidth, d.scrollWidth] }; })()"
                )
                # the scrollTop assignment above happens in the same evaluation; read header after
                header_after = await cdp.eval("document.querySelector('.bb-adv-head').getBoundingClientRect().top")
                ok = (
                    data["w"] == width
                    and data["rootW"] == width
                    and data["h"] == data["rootH"]
                    and data["parent"]
                    and data["role"] == "dialog"
                    and data["modal"] == "true"
                    and data["bodyScroll"] > 0
                    and abs(header_after - data["headTop"]) < 1
                    and not data["over"]
                )
                if width == 380:
                    ok = ok and data["summaryCols"] == 1
                else:
                    ok = ok and data["summaryCols"] == 4
                if width == 785:
                    ok = ok and data["chartW"] >= 700
                check(
                    f"layout {width} {theme}",
                    ok,
                    f"overlay={data['w']}x{data['h']} root={data['rootW']}x{data['rootH']} summary_cols={data['summaryCols']} chart={data['chartW']} head_fixed={header_after} scroll={data['bodyScroll']} over={data['over']} doc={data['doc']}",
                )
            finally:
                await close_page(proc, cdp)


async def capture(width, theme, query, path):
    proc, cdp = await open_page(width, theme, query)
    try:
        await asyncio.sleep(0.3)
        await cdp.shot(path)
    finally:
        await close_page(proc, cdp)


async def capture_detail(theme, path):
    proc, cdp = await open_page(785, theme, "&live=1&panel=average")
    try:
        await asyncio.sleep(0.3)
        point = await cdp.eval(
            "(() => { const p = document.querySelector('.bb-adv-point[data-point-index=\"2\"]'); p.scrollIntoView({ block: 'center' });"
            " const r = p.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()"
        )
        await cdp.click(point["x"], point["y"])
        await asyncio.sleep(0.3)
        await cdp.shot(path)
    finally:
        await close_page(proc, cdp)


async def capture_bucket(path):
    proc, cdp = await open_page(785, "dark", "&live=1&panel=calls")
    try:
        await wait_overlay(cdp)
        await asyncio.sleep(0.2)
        await cdp.eval("document.querySelector('[data-bucket=\"fourTen\"]').click()")
        await asyncio.sleep(0.3)
        await cdp.shot(path)
    finally:
        await close_page(proc, cdp)


async def main():
    await test_metrics_clicks()
    await test_focus_trap()
    await test_escape()
    await test_drilldown()
    await test_fetch_render()
    await test_layout()

    for width in (785, 737, 380):
        for theme in ("dark", "light"):
            await capture(width, theme, "&live=1&panel=average", OUT / f"final11-overlay-{width}-{theme}.png")
    for theme in ("dark", "light"):
        await capture_detail(theme, OUT / f"final11-detail-785-{theme}.png")
    await capture_bucket(OUT / "final11-bucket-785-dark.png")

    LINES.append("ALL_OK" if not FAIL else "FAILURES=" + ",".join(FAIL))
    (OUT / "final11-check.txt").write_text("\n".join(LINES) + "\n")
    print("\n".join(LINES))
    raise SystemExit(0 if not FAIL else 1)


asyncio.run(main())
