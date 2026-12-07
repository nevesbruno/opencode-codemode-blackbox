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
PORT = 9971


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

    async def key(self, key, code, vk, modifiers=0, text=None):
        params = {
            "type": "keyDown",
            "key": key,
            "code": code,
            "windowsVirtualKeyCode": vk,
            "nativeVirtualKeyCode": vk,
            "modifiers": modifiers,
        }
        if text is not None:
            params["text"] = text
        await self.call("Input.dispatchKeyEvent", params)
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
            f"--user-data-dir=/tmp/opencode/codemode-panel/chrome-final13-{port}",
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


async def wait_selector(cdp, selector, timeout=5):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if await cdp.eval("!!document.querySelector(" + json.dumps(selector) + ")"):
            return True
        await asyncio.sleep(0.08)
    return False


async def open_detail(cdp):
    await wait_selector(cdp, ".bb-adv-overlay")
    point = await cdp.eval(
        "(() => { const p = document.querySelector('.bb-adv-point[data-point-index=\"2\"]'); if (!p) return null;"
        " p.scrollIntoView({ block: 'center' }); const r = p.getBoundingClientRect();"
        " return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()"
    )
    if not point:
        return False
    await cdp.click(point["x"], point["y"])
    await asyncio.sleep(0.25)
    return await wait_selector(cdp, ".bb-adv-detail")


async def open_sheet(cdp):
    await cdp.eval("document.querySelector('.bb-adv-bubble')?.click()")
    await asyncio.sleep(0.25)
    return await wait_selector(cdp, ".bb-adv-sheet")


async def set_input(cdp, text):
    await cdp.eval(
        "(() => { const t = document.querySelector('.bb-adv-triage-input'); if (!t) return false;"
        " const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;"
        " setter.call(t, " + json.dumps(text) + "); t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()"
    )


async def click_suggestion(cdp):
    await cdp.eval("document.querySelector('.bb-adv-suggestion')?.click()")
    await asyncio.sleep(0.45)


async def send_text(cdp, text):
    await set_input(cdp, text)
    await cdp.eval("document.querySelector('.bb-adv-triage-send')?.click()")
    await asyncio.sleep(0.45)


async def sheet_geometry(cdp):
    return await cdp.eval(
        "(() => { const s = document.querySelector('.bb-adv-sheet'); const d = document.querySelector('.bb-adv-dock');"
        " const h = document.querySelector('.bb-adv-head'); const c = document.querySelector('.bb-adv-close');"
        " if (!s || !d) return null; const sr = s.getBoundingClientRect(), dr = d.getBoundingClientRect();"
        " const hr = h.getBoundingClientRect(), cr = c.getBoundingClientRect();"
        " return { left: sr.left - dr.left, top: sr.top - dr.top, right: dr.right - sr.right, bottom: dr.bottom - sr.bottom,"
        " width: sr.width, height: sr.height, headerBottom: hr.bottom - dr.top, closeTop: cr.top - dr.top,"
        " scrollW: s.scrollWidth, clientW: s.clientWidth }; })()"
    )


async def test_flow():
    proc, cdp = await open_page(785, query="&live=1&panel=average")
    try:
        await open_detail(cdp)
        bubble = await cdp.eval(
            "(() => { const b = document.querySelector('.bb-adv-bubble'); const r = b.getBoundingClientRect(); const d = document.querySelector('.bb-adv-dock').getBoundingClientRect(); return { w: r.width, h: r.height, right: d.right - r.right, bottom: d.bottom - r.bottom, badge: document.querySelector('.bb-adv-bubble-badge')?.textContent ?? null }; })()"
        )
        fetch_before = await cdp.eval("window.__bbFetchCount ?? 0")
        await open_sheet(cdp)
        opened = await cdp.eval(
            "(() => ({ focus: document.activeElement?.classList.contains('bb-adv-triage-input'), chip: document.querySelector('.bb-adv-triage-chip')?.textContent, suggestions: document.querySelectorAll('.bb-adv-suggestion').length, calls: window.__bbChatCalls ?? 0 }))()"
        )
        fetch_after = await cdp.eval("window.__bbFetchCount ?? 0")
        await click_suggestion(cdp)
        received = await cdp.eval(
            "(() => ({ msgs: document.querySelectorAll('.bb-adv-msg').length, kind: document.querySelector('.bb-adv-triage-kind')?.textContent, chip: document.querySelector('.bb-adv-triage-chip')?.textContent }))()"
        )
        await cdp.eval("document.querySelector('.bb-adv-sheet-collapse')?.click()")
        await asyncio.sleep(0.2)
        collapsed = await cdp.eval(
            "(() => ({ bubble: !!document.querySelector('.bb-adv-bubble'), badge: document.querySelector('.bb-adv-bubble-badge')?.textContent, focus: document.activeElement?.classList.contains('bb-adv-bubble'), sheet: !!document.querySelector('.bb-adv-sheet') }))()"
        )
        await open_sheet(cdp)
        reopened = await cdp.eval(
            "(() => ({ msgs: document.querySelectorAll('.bb-adv-msg').length, focus: document.activeElement?.classList.contains('bb-adv-triage-input'), chip: document.querySelector('.bb-adv-triage-chip')?.textContent }))()"
        )
        await cdp.eval("document.querySelector('.bb-adv-sheet-head .bb-adv-copy')?.click()")
        await asyncio.sleep(0.15)
        reset = await cdp.eval(
            "(() => ({ msgs: document.querySelectorAll('.bb-adv-msg').length, chip: document.querySelector('.bb-adv-triage-chip')?.textContent, suggestions: document.querySelectorAll('.bb-adv-suggestion').length }))()"
        )
        check("bubble", bubble["w"] == 52 and bubble["h"] == 52 and bubble["right"] == 16 and bubble["bottom"] == 16 and bubble["badge"] is None, f"{bubble}")
        check("sheet open", opened["focus"] and opened["chip"] == "execução + 0 mensagens" and opened["suggestions"] == 3 and opened["calls"] == 0 and fetch_after == fetch_before, f"{opened} fetch={fetch_before}->{fetch_after}")
        check("sheet receive", received["msgs"] == 2 and received["kind"] == "DÚVIDA" and received["chip"] == "execução + 2 mensagens", f"{received}")
        check("sheet collapse", collapsed["bubble"] and collapsed["badge"] == "2" and collapsed["focus"] and not collapsed["sheet"], f"{collapsed}")
        check("sheet reopen", reopened["msgs"] == 2 and reopened["focus"] and reopened["chip"] == "execução + 2 mensagens", f"{reopened}")
        check("sheet reset", reset["msgs"] == 0 and reset["chip"] == "execução + 0 mensagens" and reset["suggestions"] == 3, f"{reset}")
    finally:
        await close_page(proc, cdp)


async def test_issue_and_enter():
    proc, cdp = await open_page(785, query="&live=1&panel=average")
    try:
        await open_detail(cdp)
        await open_sheet(cdp)
        await click_suggestion(cdp)
        # Enter sends
        await set_input(cdp, "Pergunta por Enter")
        await cdp.eval("document.querySelector('.bb-adv-triage-input').focus()")
        await cdp.key("Enter", "Enter", 13, text="\r")
        await asyncio.sleep(0.5)
        enter = await cdp.eval("document.querySelectorAll('.bb-adv-msg').length")
        # Shift+Enter must not send
        await set_input(cdp, "linha")
        await cdp.eval("document.querySelector('.bb-adv-triage-input').focus()")
        await cdp.key("Enter", "Enter", 13, modifiers=8, text="\r")
        await asyncio.sleep(0.2)
        shift = await cdp.eval(
            "(() => ({ msgs: document.querySelectorAll('.bb-adv-msg').length, value: document.querySelector('.bb-adv-triage-input')?.value }))()"
        )
        await send_text(cdp, "Crie uma issue para melhorar o fan-out e reduzir chamadas.")
        issue = await cdp.eval(
            "(() => ({ title: document.querySelector('.bb-adv-issue-title')?.textContent, label: document.querySelector('.bb-adv-issue-label')?.textContent, kind: [...document.querySelectorAll('.bb-adv-triage-kind')].at(-1)?.textContent }))()"
        )
        await cdp.eval("document.querySelector('.bb-adv-issue .bb-adv-copy')?.click()")
        url = await cdp.eval("window.__bbOpenExternal ?? ''")
        check("enter shift", enter >= 3 and shift["msgs"] == enter and "\n" in (shift["value"] or ""), f"enter={enter} shift={shift}")
        check("issue card", issue["kind"] == "PEDIDO" and bool(issue["title"]) and issue["label"] in ("feature", "correcao", "bug") and url.startswith("https://github.com/nevesbruno/codemode-blackbox/issues/new?") and len(url) <= 7000, f"{issue} url_len={len(url)}")
    finally:
        await close_page(proc, cdp)


async def test_escape_and_switch():
    proc, cdp = await open_page(785, query="&live=1&panel=average")
    try:
        await open_detail(cdp)
        await open_sheet(cdp)
        await click_suggestion(cdp)
        await cdp.key("Escape", "Escape", 27)
        await asyncio.sleep(0.2)
        sheet_closed = await cdp.eval("!document.querySelector('.bb-adv-sheet') && !!document.querySelector('.bb-adv-detail') && document.activeElement?.classList.contains('bb-adv-bubble')")
        await cdp.key("Escape", "Escape", 27)
        await asyncio.sleep(0.2)
        detail_closed = await cdp.eval("!document.querySelector('.bb-adv-detail') && !!document.querySelector('.bb-adv-overlay')")
        await cdp.key("Escape", "Escape", 27)
        await asyncio.sleep(0.2)
        overlay_closed = await cdp.eval("!document.querySelector('.bb-adv-overlay')")
        check("escape three", sheet_closed and detail_closed and overlay_closed, f"sheet={sheet_closed} detail={detail_closed} overlay={overlay_closed}")
    finally:
        await close_page(proc, cdp)

    proc, cdp = await open_page(785, query="&live=1&panel=average")
    try:
        await open_detail(cdp)
        await open_sheet(cdp)
        await click_suggestion(cdp)
        before = await cdp.eval("document.querySelectorAll('.bb-adv-msg').length")
        await cdp.eval("document.querySelector('.bb-adv-pager button:last-of-type')?.click()")
        await asyncio.sleep(0.25)
        switched = await cdp.eval(
            "(() => ({ sheet: !!document.querySelector('.bb-adv-sheet'), bubble: !!document.querySelector('.bb-adv-bubble'), badge: document.querySelector('.bb-adv-bubble-badge')?.textContent ?? null }))()"
        )
        await open_sheet(cdp)
        after = await cdp.eval("document.querySelectorAll('.bb-adv-msg').length")
        check("switch run clears", before == 2 and not switched["sheet"] and switched["bubble"] and switched["badge"] is None and after == 0, f"before={before} switched={switched} after={after}")
    finally:
        await close_page(proc, cdp)


async def test_errors_cancel():
    for error, expected in (("no_key", "Chave DeepSeek ausente."), ("timeout", "DeepSeek excedeu 30 s.")):
        proc, cdp = await open_page(785, query=f"&live=1&panel=average&chaterror={error}")
        try:
            await open_detail(cdp)
            await open_sheet(cdp)
            await click_suggestion(cdp)
            data = await cdp.eval(
                "(() => ({ text: document.querySelector('.bb-adv-triage-error')?.textContent ?? '', retry: !!document.querySelector('.bb-adv-triage-error .bb-adv-copy') }))()"
            )
            check(f"error {error}", expected in data["text"] and data["retry"], f"{data}")
        finally:
            await close_page(proc, cdp)

    proc, cdp = await open_page(785, query="&live=1&panel=average")
    try:
        await open_detail(cdp)
        await open_sheet(cdp)
        await set_input(cdp, "Por que 2 chamadas?")
        await cdp.eval("document.querySelector('.bb-adv-triage-send').click()")
        await asyncio.sleep(0.03)
        thinking = await cdp.eval("!!document.querySelector('.bb-adv-triage-thinking')")
        await cdp.eval("document.querySelector('.bb-adv-triage-thinking .bb-adv-copy')?.click()")
        await asyncio.sleep(0.35)
        after = await cdp.eval("(() => ({ thinking: !!document.querySelector('.bb-adv-triage-thinking'), msgs: document.querySelectorAll('.bb-adv-msg').length }))()")
        check("cancel", thinking and not after["thinking"] and after["msgs"] == 1, f"thinking={thinking} {after}")
    finally:
        await close_page(proc, cdp)


async def drag_to(cdp, x, y):
    grip = await cdp.eval(
        "(() => { const e = document.querySelector('.bb-adv-sheet-grip'); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()"
    )
    await cdp.call("Input.dispatchMouseEvent", {"type": "mousePressed", "x": grip["x"], "y": grip["y"], "button": "left", "buttons": 1, "clickCount": 1})
    await cdp.call("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y, "button": "left", "buttons": 1})
    await cdp.call("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": x, "y": y, "button": "left", "buttons": 0, "clickCount": 1})
    await asyncio.sleep(0.12)


async def test_drag():
    proc, cdp = await open_page(785, query="&live=1&panel=average")
    try:
        await open_detail(cdp)
        await open_sheet(cdp)
        dock = await cdp.eval("(() => { const r = document.querySelector('.bb-adv-dock').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; })()")
        corners = [(0, 0), (dock["width"], 0), (0, dock["height"]), (dock["width"], dock["height"])]
        results = []
        for cx, cy in corners:
            await drag_to(cdp, dock["left"] + cx, dock["top"] + cy)
            geo = await sheet_geometry(cdp)
            ok = geo["left"] >= 8 and geo["right"] >= 8 and geo["top"] >= 8 and geo["bottom"] >= 8 and geo["top"] >= geo["headerBottom"] and geo["scrollW"] <= geo["clientW"] + 1
            results.append((geo, ok))
        check("drag corners", all(ok for _, ok in results), f"corners={[(g['left'], g['top'], g['right'], g['bottom']) for g, _ in results]} header={results[0][0]['headerBottom']} close={results[0][0]['closeTop']}")
    finally:
        await close_page(proc, cdp)


async def test_layout():
    for width in (785, 737, 380):
        for theme in ("dark", "light"):
            proc, cdp = await open_page(width, theme, "&live=1&panel=average")
            try:
                await open_detail(cdp)
                await open_sheet(cdp)
                await click_suggestion(cdp)
                data = await cdp.eval(
                    "(() => { const s = document.querySelector('.bb-adv-sheet'); const d = document.querySelector('.bb-adv-dock');"
                    " const i = document.querySelector('.bb-adv-triage-input'); const b = document.querySelector('.bb-adv-triage-send');"
                    " const log = document.querySelector('.bb-adv-sheet-log'); const doc = document.documentElement;"
                    " const sr = s.getBoundingClientRect(), dr = d.getBoundingClientRect(), ir = i.getBoundingClientRect(), br = b.getBoundingClientRect();"
                    " const over = [s, log, i].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => [e.className, e.clientWidth, e.scrollWidth]);"
                    " if (doc.scrollWidth > doc.clientWidth + 1) over.push(['document', doc.clientWidth, doc.scrollWidth]);"
                    " return { w: sr.width, h: sr.height, left: sr.left - dr.left, right: dr.right - sr.right, bottom: dr.bottom - sr.bottom,"
                    " input: { l: ir.left - dr.left, r: ir.right - dr.left, b: ir.bottom - dr.top }, send: { l: br.left - dr.left, r: br.right - dr.left, b: br.bottom - dr.top },"
                    " over, doc: [doc.clientWidth, doc.scrollWidth] }; })()"
                )
                ok = (
                    not data["over"]
                    and data["doc"][0] == data["doc"][1]
                    and data["left"] >= 8
                    and data["right"] >= 8
                    and data["bottom"] >= 8
                    and data["input"]["l"] >= data["left"] + 8
                    and data["input"]["r"] <= data["left"] + data["w"] - 8
                    and data["send"]["r"] <= data["left"] + data["w"] - 8
                )
                if width == 380:
                    ok = ok and data["w"] == 300 and data["h"] == 480 and data["left"] == 64 and data["right"] == 16
                else:
                    ok = ok and data["w"] == 440 and data["h"] == 560
                check(f"layout sheet {width} {theme}", ok, f"w={data['w']} h={data['h']} left={data['left']} right={data['right']} bottom={data['bottom']} input={data['input']} send={data['send']} over={data['over']}")
            finally:
                await close_page(proc, cdp)


async def capture_bubble():
    proc, cdp = await open_page(785, "dark", "&live=1&panel=average")
    try:
        await open_detail(cdp)
        await open_sheet(cdp)
        await click_suggestion(cdp)
        await cdp.eval("document.querySelector('.bb-adv-sheet-collapse')?.click()")
        await asyncio.sleep(0.2)
        await cdp.shot(OUT / "final13-test-bubble-785-dark.png")
    finally:
        await close_page(proc, cdp)


async def capture_sheet(width, theme, path):
    proc, cdp = await open_page(width, theme, "&live=1&panel=average")
    try:
        await open_detail(cdp)
        await open_sheet(cdp)
        await click_suggestion(cdp)
        await asyncio.sleep(0.2)
        await cdp.shot(path)
    finally:
        await close_page(proc, cdp)


async def capture_issue():
    proc, cdp = await open_page(785, "dark", "&live=1&panel=average")
    try:
        await open_detail(cdp)
        await open_sheet(cdp)
        await click_suggestion(cdp)
        await send_text(cdp, "Crie uma issue para melhorar esse script e reduzir chamadas repetidas.")
        await cdp.eval("document.querySelector('.bb-adv-issue')?.scrollIntoView({ block: 'center' })")
        await asyncio.sleep(0.2)
        await cdp.shot(OUT / "final13-test-issue-785-dark.png")
    finally:
        await close_page(proc, cdp)


async def main():
    await test_flow()
    await test_issue_and_enter()
    await test_escape_and_switch()
    await test_errors_cancel()
    await test_drag()
    await test_layout()
    await capture_bubble()
    for theme in ("dark", "light"):
        await capture_sheet(785, theme, OUT / f"final13-test-sheet-785-{theme}.png")
    await capture_sheet(380, "dark", OUT / "final13-test-sheet-380-dark.png")
    await capture_issue()

    LINES.append("ALL_OK" if not FAIL else "FAILURES=" + ",".join(FAIL))
    (OUT / "final13-check.txt").write_text("\n".join(LINES) + "\n")
    print("\n".join(LINES))
    raise SystemExit(0 if not FAIL else 1)


asyncio.run(main())
