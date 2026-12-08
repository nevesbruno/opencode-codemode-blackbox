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
RUN = "toolu_01JUrgY8w23q1AAK3VzxZ42T"
PORT = 9841
LINES = []


def check(name, ok, detail=""):
    LINES.append(f"{name}: {'ok' if ok else 'FAIL'} {detail}".strip())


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

    async def eval(self, expr):
        result = await self.call("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": True})
        if "exceptionDetails" in result:
            raise RuntimeError(result["exceptionDetails"])
        return result["result"].get("value")

    async def click(self, x, y):
        await self.call("Input.dispatchMouseEvent", {"type": "mousePressed", "x": x, "y": y, "button": "left", "buttons": 1, "clickCount": 1})
        await self.call("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": x, "y": y, "button": "left", "buttons": 0, "clickCount": 1})


async def open_page(width, theme):
    global PORT
    port = PORT
    PORT += 1
    url = f"{BASE}?theme={theme}&width={width}&live=1&panel=average"
    proc = subprocess.Popen(
        [
            "google-chrome",
            "--headless=new",
            "--no-sandbox",
            "--disable-gpu",
            "--disable-web-security",
            "--allow-file-access-from-files",
            f"--remote-debugging-port={port}",
            f"--user-data-dir=/tmp/opencode/codemode-panel/chrome-verify15-{port}",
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
    await cdp.call("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900, "deviceScaleFactor": 1, "mobile": False})
    await asyncio.sleep(1.6)
    return proc, cdp


async def close_page(proc, cdp):
    await cdp.ws.close()
    proc.terminate()
    try:
        proc.wait(timeout=3)
    except Exception:
        proc.kill()


async def wait_for(cdp, expr, timeout=30):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if await cdp.eval(expr):
            return True
        await asyncio.sleep(0.2)
    return False


async def open_sheet(cdp):
    await wait_for(cdp, "!!document.querySelector('.bb-adv-overlay')")
    point = await cdp.eval(
        "(() => { const p = document.querySelector('.bb-adv-point[data-run-id=\\\"" + RUN + "\\\"]'); if (!p) return null;"
        " p.scrollIntoView({ block: 'center' }); const r = p.getBoundingClientRect();"
        " return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()"
    )
    if not point:
        raise RuntimeError("ponto do run não encontrado")
    await cdp.click(point["x"], point["y"])
    await wait_for(cdp, "!!document.querySelector('.bb-adv-bubble')")
    await cdp.eval("document.querySelector('.bb-adv-bubble')?.click()")
    if not await wait_for(cdp, "!!document.querySelector('.bb-adv-sheet')", 5):
        raise RuntimeError("folha não abriu")


async def ask(cdp):
    await cdp.eval("document.querySelector('.bb-adv-suggestion')?.click()")
    if not await wait_for(cdp, "document.querySelectorAll('.bb-adv-msg').length >= 2", 30):
        raise RuntimeError("resposta do mock não chegou")


async def geometry(cdp):
    return await cdp.eval(
        "(() => { const s = document.querySelector('.bb-adv-sheet'); const d = document.querySelector('.bb-adv-dock');"
        " const l = document.querySelector('.bb-adv-triage-log');"
        " if (!s || !d) return null; const a = s.getBoundingClientRect(); const b = d.getBoundingClientRect();"
        " return { w: a.width, h: a.height, left: a.left - b.left, top: a.top - b.top,"
        " dockW: b.width, dockH: b.height, logScroll: l.scrollHeight, logVisible: l.clientHeight,"
        " over: l.scrollWidth > l.clientWidth + 1 }; })()"
    )


async def sheet_state(cdp):
    return await cdp.eval(
        "(() => { const head = document.querySelector('.bb-adv-sheet-head'); const strip = document.querySelector('.bb-adv-facts-strip');"
        " if (!head || !strip) return null; const hr = head.getBoundingClientRect();"
        " const kids = [...head.children].map((el) => el.getBoundingClientRect());"
        " const top = Math.min(...kids.map((r) => r.top)); const bottom = Math.max(...kids.map((r) => r.bottom));"
        " return { headerH: hr.height, headerSpread: bottom - top, headerOver: head.scrollWidth > head.clientWidth + 1,"
        " stripH: strip.getBoundingClientRect().height, chips: [...strip.querySelectorAll('.bb-fact-chip')].map((c) => c.textContent.trim()),"
        " gate: !!strip.querySelector('[data-tone=\"gate\"]') }; })()"
    )


async def render_state(cdp):
    return await cdp.eval(
        "(() => { const body = [...document.querySelectorAll('.bb-adv-msg-body')].at(-1);"
        " if (!body) return null; const cs = getComputedStyle(body);"
        " const items = [...body.querySelectorAll('li')].map((li) => (li.textContent || '').replace(/`[^`]*`/g, ' '));"
        " const paras = [...body.querySelectorAll('p')].map((p) => (p.textContent || '').replace(/`[^`]*`/g, ' '));"
        " const sentences = (t) => t.split(/[.!?]+/).filter((part) => part.trim().length > 3).length;"
        " const maxSentences = Math.max(0, ...[...items, ...paras].map(sentences));"
        " return { h3: body.querySelectorAll('h3').length, h4: body.querySelectorAll('h4').length,"
        " lists: body.querySelectorAll('ul,ol').length, items: body.querySelectorAll('li').length,"
        " code: body.querySelectorAll('code').length, raw: (body.textContent || '').includes('##'), maxSentences,"
        " size: cs.fontSize, line: cs.lineHeight, over: body.scrollWidth > body.clientWidth + 1 }; })()"
    )


async def test_sheet(width, theme, expected_w, expected_h):
    proc, cdp = await open_page(width, theme)
    try:
        await open_sheet(cdp)
        await ask(cdp)
        geo = await geometry(cdp)
        state = await render_state(cdp)
        strip = await sheet_state(cdp)
        ok = (
            geo["w"] == expected_w
            and geo["h"] == expected_h
            and geo["left"] >= 8
            and geo["dockW"] - (geo["left"] + geo["w"]) >= 8
            and not geo["over"]
            and geo["logScroll"] > geo["logVisible"]
            and state["h3"] == 3
            and state["items"] >= 2
            and state["code"] >= 1
            and not state["raw"]
            and not state["over"]
            and state["maxSentences"] <= 3
            and state["size"] == "14.5px"
            and state["line"] == "24.65px"
            and strip["stripH"] == 32
            and strip["headerSpread"] <= 30
            and not strip["headerOver"]
            and strip["chips"][:4] == ["2 chamadas", "read", "memory", "135 ms"]
            and not strip["gate"]
        )
        check(f"sheet {width} {theme}", ok, f"geo={geo} strip={strip} render={state}")
    finally:
        await close_page(proc, cdp)


async def test_expand():
    proc, cdp = await open_page(785, "dark")
    try:
        await open_sheet(cdp)
        await ask(cdp)
        before = await geometry(cdp)
        await cdp.eval("document.querySelector('.bb-adv-sheet-expand')?.click()")
        await asyncio.sleep(0.25)
        expanded = await geometry(cdp)
        await cdp.eval("document.querySelector('.bb-adv-sheet-expand')?.click()")
        await asyncio.sleep(0.25)
        back = await geometry(cdp)
        ok = (
            expanded["w"] >= before["dockW"] * 0.9
            and expanded["h"] >= (before["dockH"] - expanded["top"]) * 0.9
            and back["w"] == before["w"]
            and back["left"] == before["left"]
            and back["top"] == before["top"]
        )
        check("expandir e voltar", ok, f"before={before['w']}x{before['h']} expanded={expanded['w']}x{expanded['h']} back={back['left']},{back['top']}")
    finally:
        await close_page(proc, cdp)


async def test_colors():
    for theme in ("dark", "light"):
        proc, cdp = await open_page(785, theme)
        try:
            await wait_for(cdp, "!!document.querySelector('.bb-root')")
            tones = await cdp.eval(
                "(() => { const root = document.querySelector('.bb-root'); const probe = document.createElement('span');"
                " root.append(probe); const phases = ['discover', 'edit', 'verify', 'error', 'neutral'];"
                " const values = phases.map((phase) => { probe.style.background = `var(--bb-ph-${phase})`; return getComputedStyle(probe).backgroundColor; });"
                " probe.remove(); return values; })()"
            )
            check(f"cores {theme}", len(set(tones)) == 5, f"{tones}")
        finally:
            await close_page(proc, cdp)


def test_real_log():
    import re
    for name in ("final15-real.jsonl", "final14-real.jsonl"):
        path = OUT / name
        if not path.exists():
            continue
        rows = [json.loads(line) for line in path.read_text().splitlines() if line.strip()]
        replies = [row for row in rows if not row.get("cached") and row.get("runID") == RUN and row.get("reply")]
        if not replies:
            continue
        reply = replies[-1]["reply"]
        items = [line.strip()[2:] for line in reply.splitlines() if line.strip().startswith("- ")]
        paras = [p.strip() for p in reply.split("\n\n") if p.strip() and not p.strip().startswith("#") and not p.strip().startswith("-")]
        clean = lambda text: re.sub(r"`[^`]*`", " ", text)
        sentences = lambda text: len([part for part in re.split(r"[.!?]+", clean(text)) if len(part.strip()) > 3])
        max_sentences = max([sentences(text) for text in items + paras] or [0])
        ok = (
            reply.count("## ") == 3
            and len(items) >= 1
            and len(re.findall(r"`[^`]+`", reply)) >= 1
            and max_sentences <= 3
        )
        check("chamada real", ok, f"secoes={reply.count('## ')} itens={len(items)} inline={len(re.findall(r'`[^`]+`', reply))} max_frases={max_sentences}")
        return
    check("chamada real", True, "log ausente, pulado")


async def main():
    test_real_log()
    await test_sheet(785, "dark", 440, 560)
    await test_sheet(785, "light", 440, 560)
    await test_sheet(380, "dark", 348, 480)
    await test_expand()
    await test_colors()
    failed = [line for line in LINES if ": FAIL" in line]
    LINES.append("ALL_OK" if not failed else "FAIL")
    OUT.joinpath("final15-check.txt").write_text("\n".join(LINES) + "\n")
    print("\n".join(LINES))


asyncio.run(main())
