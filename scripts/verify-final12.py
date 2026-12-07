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
PORT = 9951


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
            f"--user-data-dir=/tmp/opencode/codemode-panel/chrome-final12-{port}",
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


async def open_triage_if_narrow(cdp, width):
    if width < 700:
        await cdp.eval("document.querySelector('.bb-adv-triage-toggle').click()")
        await asyncio.sleep(0.15)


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


async def test_ui_flow():
    proc, cdp = await open_page(785, query="&live=1&panel=average")
    try:
        await open_detail(cdp)
        empty = await cdp.eval(
            "(() => ({ chip: document.querySelector('.bb-adv-triage-chip')?.textContent, suggestions: document.querySelectorAll('.bb-adv-suggestion').length, input: !!document.querySelector('.bb-adv-triage-input') }))()"
        )
        await click_suggestion(cdp)
        after = await cdp.eval(
            "(() => ({ msgs: document.querySelectorAll('.bb-adv-msg').length, kind: document.querySelector('.bb-adv-triage-kind')?.textContent, chip: document.querySelector('.bb-adv-triage-chip')?.textContent, issue: !!document.querySelector('.bb-adv-issue'), calls: window.__bbChatCalls ?? 0 }))()"
        )
        await send_text(cdp, "Crie uma issue para melhorar esse script e reduzir chamadas repetidas.")
        pedido = await cdp.eval(
            "(() => ({ msgs: document.querySelectorAll('.bb-adv-msg').length, kinds: [...document.querySelectorAll('.bb-adv-triage-kind')].map((e) => e.textContent), issue: document.querySelector('.bb-adv-issue-title')?.textContent, label: document.querySelector('.bb-adv-issue-label')?.textContent, chip: document.querySelector('.bb-adv-triage-chip')?.textContent }))()"
        )
        await cdp.eval("document.querySelector('.bb-adv-issue .bb-adv-copy')?.click()")
        url = await cdp.eval("window.__bbOpenExternal ?? ''")
        reset = await cdp.eval(
            "(() => { document.querySelector('.bb-adv-triage-head .bb-adv-copy')?.click();"
            " return { msgs: document.querySelectorAll('.bb-adv-msg').length, chip: document.querySelector('.bb-adv-triage-chip')?.textContent, suggestions: document.querySelectorAll('.bb-adv-suggestion').length }; })()"
        )
        check(
            "ui empty",
            empty["suggestions"] == 3 and empty["input"] and empty["chip"] == "execução + 0 mensagens",
            f"{empty}",
        )
        check(
            "ui receive",
            after["msgs"] == 2 and after["kind"] == "DÚVIDA" and after["chip"] == "execução + 2 mensagens" and not after["issue"] and after["calls"] == 1,
            f"{after}",
        )
        check(
            "ui pedido issue",
            pedido["msgs"] == 4 and pedido["kinds"] == ["DÚVIDA", "PEDIDO"] and bool(pedido["issue"]) and pedido["label"] == "feature" and pedido["chip"] == "execução + 4 mensagens" and url.startswith("https://github.com/nevesbruno/codemode-blackbox/issues/new?") and len(url) <= 7000,
            f"{pedido} url_len={len(url)}",
        )
        check("ui reset", reset["msgs"] == 0 and reset["chip"] == "execução + 0 mensagens" and reset["suggestions"] == 3, f"{reset}")
    finally:
        await close_page(proc, cdp)


async def test_reopen_narrow():
    proc, cdp = await open_page(380, query="&live=1&panel=average")
    try:
        await open_detail(cdp)
        await open_triage_if_narrow(cdp, 380)
        await click_suggestion(cdp)
        first = await cdp.eval("document.querySelectorAll('.bb-adv-msg').length")
        await cdp.eval("document.querySelector('.bb-adv-triage-toggle').click()")
        await asyncio.sleep(0.12)
        closed = await cdp.eval("getComputedStyle(document.querySelector('.bb-adv-triage')).display === 'none' && getComputedStyle(document.querySelector('.bb-adv-detail-main')).display !== 'none'")
        await cdp.eval("document.querySelector('.bb-adv-triage-toggle').click()")
        await asyncio.sleep(0.12)
        reopened = await cdp.eval("document.querySelectorAll('.bb-adv-msg').length")
        check("ui reopen", first == 2 and closed and reopened == 2, f"first={first} closed={closed} reopened={reopened}")
    finally:
        await close_page(proc, cdp)


async def test_error(error, expected):
    proc, cdp = await open_page(785, query=f"&live=1&panel=average&chaterror={error}")
    try:
        await open_detail(cdp)
        await click_suggestion(cdp)
        text = await cdp.eval("document.querySelector('.bb-adv-triage-error')?.textContent ?? ''")
        retry = await cdp.eval("!!document.querySelector('.bb-adv-triage-error .bb-adv-copy')")
        check(f"ui error {error}", expected in text and retry, f"text={text!r} retry={retry}")
    finally:
        await close_page(proc, cdp)


async def test_cancel():
    proc, cdp = await open_page(785, query="&live=1&panel=average")
    try:
        await open_detail(cdp)
        await set_input(cdp, "Por que 2 chamadas?")
        await cdp.eval("document.querySelector('.bb-adv-triage-send').click()")
        await asyncio.sleep(0.03)
        thinking = await cdp.eval("!!document.querySelector('.bb-adv-triage-thinking')")
        await cdp.eval("document.querySelector('.bb-adv-triage-thinking .bb-adv-copy')?.click()")
        await asyncio.sleep(0.35)
        after = await cdp.eval(
            "(() => ({ thinking: !!document.querySelector('.bb-adv-triage-thinking'), msgs: document.querySelectorAll('.bb-adv-msg').length }))()"
        )
        check("ui cancel", thinking and not after["thinking"] and after["msgs"] == 1, f"thinking={thinking} {after}")
    finally:
        await close_page(proc, cdp)


async def test_layout():
    for width in (785, 737, 380):
        for theme in ("dark", "light"):
            proc, cdp = await open_page(width, theme, "&live=1&panel=average")
            try:
                await open_detail(cdp)
                await open_triage_if_narrow(cdp, width)
                await send_text(cdp, "Crie uma issue para melhorar o fan-out e reduzir chamadas.")
                data = await cdp.eval(
                    "(() => { const o = document.querySelector('.bb-adv-overlay'); const d = document.querySelector('.bb-adv-detail');"
                    " const cols = document.querySelector('.bb-adv-detail-columns'); const tri = document.querySelector('.bb-adv-triage');"
                    " const log = document.querySelector('.bb-adv-triage-log'); const issue = document.querySelector('.bb-adv-issue');"
                    " const input = document.querySelector('.bb-adv-triage-input'); const main = document.querySelector('.bb-adv-detail-main');"
                    " const over = [o,d,cols,tri,log,issue,input].filter(Boolean).map((e) => [e.className?.baseVal ?? e.className, e.clientWidth, e.scrollWidth]).filter((x) => x[1] !== null && x[2] > x[1] + 1);"
                    " const doc = document.documentElement; if (doc.scrollWidth > doc.clientWidth + 1) over.push(['document', doc.clientWidth, doc.scrollWidth]);"
                    " return { triage: tri.clientWidth, cols: getComputedStyle(cols).display, main: getComputedStyle(main).display, triageDisplay: getComputedStyle(tri).display, over, doc: [doc.clientWidth, doc.scrollWidth], issue: !!issue }; })()"
                )
                ok = not data["over"] and data["issue"] and data["doc"][0] == data["doc"][1]
                if width >= 700:
                    ok = ok and 300 <= data["triage"] <= 340 and data["cols"] == "grid" and data["triageDisplay"] == "flex"
                else:
                    ok = ok and data["cols"] == "flex" and data["triageDisplay"] == "flex" and data["main"] == "none"
                check(f"layout triage {width} {theme}", ok, f"triage={data['triage']} cols={data['cols']} main={data['main']} triage_display={data['triageDisplay']} over={data['over']} issue={data['issue']}")
            finally:
                await close_page(proc, cdp)


async def capture_triage(width, theme, path):
    proc, cdp = await open_page(width, theme, "&live=1&panel=average")
    try:
        await open_detail(cdp)
        await open_triage_if_narrow(cdp, width)
        await click_suggestion(cdp)
        await cdp.eval("document.querySelector('.bb-adv-body')?.scrollTo({ top: 0 })")
        await asyncio.sleep(0.2)
        await cdp.shot(path)
    finally:
        await close_page(proc, cdp)


async def capture_pedido(path):
    proc, cdp = await open_page(785, "dark", "&live=1&panel=average")
    try:
        await open_detail(cdp)
        await click_suggestion(cdp)
        await send_text(cdp, "Crie uma issue para melhorar esse script e reduzir chamadas repetidas.")
        await cdp.eval("document.querySelector('.bb-adv-issue')?.scrollIntoView({ block: 'center' })")
        await asyncio.sleep(0.2)
        await cdp.shot(path)
    finally:
        await close_page(proc, cdp)


async def main():
    await test_ui_flow()
    await test_reopen_narrow()
    await test_error("no_key", "Chave DeepSeek ausente.")
    await test_error("timeout", "DeepSeek excedeu 30 s.")
    await test_cancel()
    await test_layout()

    for theme in ("dark", "light"):
        await capture_triage(785, theme, OUT / f"final12-triage-785-{theme}.png")
    await capture_triage(380, "dark", OUT / "final12-triage-380-dark.png")
    await capture_pedido(OUT / "final12-pedido-785-dark.png")

    LINES.append("ALL_OK" if not FAIL else "FAILURES=" + ",".join(FAIL))
    (OUT / "final12-check.txt").write_text("\n".join(LINES) + "\n")
    print("\n".join(LINES))
    raise SystemExit(0 if not FAIL else 1)


asyncio.run(main())
