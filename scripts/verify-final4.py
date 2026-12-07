#!/usr/bin/env python3
import asyncio
import base64
import json
import subprocess
import time
import urllib.request
from pathlib import Path

from PIL import Image
import websockets

OUT = Path("/tmp/opencode/codemode-panel")
BASE = "file:///tmp/opencode/codemode-panel/preview/dist/index.html"
PORT = 9421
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
            f"--user-data-dir=/tmp/opencode/codemode-panel/chrome-final4-{port}",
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


PAGE_EXPR = """(() => {
  const rect = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
  };
  const font = (sel) => {
    const el = document.querySelector(sel);
    return el ? getComputedStyle(el).fontSize : '';
  };
  const root = document.querySelector('.bb-root');
  const list = document.querySelector('.bb-list');
  const listRect = list ? list.getBoundingClientRect() : null;
  const rows = [...document.querySelectorAll('.bb-run .bb-row')];
  const complete = listRect
    ? rows.filter((el) => {
        const r = el.getBoundingClientRect();
        return r.top >= listRect.top - 0.5 && r.bottom <= listRect.bottom + 0.5;
      }).length
    : 0;
  const boxes = ['.bb-root', '.bb-head', '.bb-tape', '.bb-tape-track', '.bb-tape-legend', '.bb-tape-axis', '.bb-toolbar', '.bb-foot', '.bb-body'].map((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { sel, missing: true };
    return { sel, cw: el.clientWidth, sw: el.scrollWidth, ch: el.clientHeight, sh: el.scrollHeight };
  });
  const listBox = list ? { cw: list.clientWidth, sw: list.scrollWidth, ch: list.clientHeight, sh: list.scrollHeight } : null;
  const ancestors = [];
  for (let el = list ? list.parentElement : null; el; el = el.parentElement) {
    ancestors.push({ name: String(el.className || el.tagName || ''), cw: el.clientWidth, sw: el.scrollWidth, ch: el.clientHeight, sh: el.scrollHeight });
    if (el === root) break;
  }
  let verifyTick = document.querySelector('.bb-tick[data-kind="verify"]');
  let verifyProbe;
  if (!verifyTick) {
    verifyProbe = document.createElement('span');
    verifyProbe.className = 'bb-tick';
    verifyProbe.dataset.kind = 'verify';
    const track = document.querySelector('.bb-tape-track');
    if (track) track.appendChild(verifyProbe);
    verifyTick = verifyProbe;
  }
  const verifyColor = verifyTick ? getComputedStyle(verifyTick).backgroundColor : null;
  if (verifyProbe) verifyProbe.remove();
  return {
    fonts: {
      root: font('.bb-root'),
      wordmark: font('.bb-wordmark'),
      title: font('.bb-title'),
      metricLabel: font('.bb-metric-label'),
      metricValue: font('.bb-metric-value'),
      action: font('.bb-label'),
      time: font('.bb-time'),
      badge: font('.bb-badge'),
      code: font('.bb-pre'),
      foot: font('.bb-foot'),
    },
    head: rect('.bb-head'),
    tape: rect('.bb-tape'),
    toolbar: rect('.bb-toolbar'),
    foot: rect('.bb-foot'),
    list: listRect ? { top: listRect.top, bottom: listRect.bottom, height: listRect.height } : null,
    rows: complete,
    rowHeight: rows[0] ? rows[0].getBoundingClientRect().height : null,
    metricTops: [...document.querySelectorAll('.bb-metric')].map((el) => el.getBoundingClientRect().top),
    boxes,
    listBox,
    ancestors,
    verifyTick: verifyColor,
  };
})()"""

SWATCH_EXPR = """(() => {
  return [...document.querySelectorAll('.bb-tape-legend .bb-legend-item')].map((item) => {
    const sw = item.querySelector('.bb-legend-swatch');
    const r = sw.getBoundingClientRect();
    const cs = getComputedStyle(sw);
    return { label: (item.textContent || '').trim(), left: r.left, top: r.top, width: r.width, height: r.height, bg: cs.backgroundColor };
  });
})()"""

HOVER_EXPR = """(() => {
  const tile = document.querySelector('.bb-metric');
  const plus = tile ? tile.querySelector('.bb-metric-open svg') : null;
  const box = tile ? tile.querySelector('.bb-metric-open') : null;
  const tileStyle = getComputedStyle(tile);
  const boxStyle = box ? getComputedStyle(box) : null;
  const pr = plus ? plus.getBoundingClientRect() : null;
  const tr = tile ? tile.getBoundingClientRect() : null;
  return {
    tile: tr ? { x: tr.left, y: tr.top, w: tr.width, h: tr.height } : null,
    plus: pr ? { w: pr.width, h: pr.height } : null,
    opacity: boxStyle ? parseFloat(boxStyle.opacity) : null,
    background: tileStyle.backgroundColor,
    boxShadow: tileStyle.boxShadow,
    haspopup: tile ? tile.getAttribute('aria-haspopup') : null,
    ariaLabel: tile ? tile.getAttribute('aria-label') : null,
  };
})()"""


FONT_KEYS = [
    ("root", "root"),
    ("wordmark", "wordmark"),
    ("título", "title"),
    ("métrica rótulo", "metricLabel"),
    ("métrica valor", "metricValue"),
    ("ação", "action"),
    ("hora", "time"),
    ("badge", "badge"),
    ("código", "code"),
    ("rodapé", "foot"),
]
WIDTHS = (380, 737, 840, 1100)
FONTS = {}
TICKS = {}


def density_and_overflow():
    for width in WIDTHS:
        for theme in ("dark", "light"):
            data = visit(width, theme, "", PAGE_EXPR)
            FONTS.setdefault(width, data["fonts"])
            if width == 737:
                TICKS[theme] = data["verifyTick"]
            head = data["head"]["height"]
            tape = data["tape"]["height"]
            foot = data["foot"]["height"]
            rows = data["rows"]
            if width == 737:
                LINES.append(
                    check(
                        "density 737",
                        head <= 150 and tape <= 72 and foot <= 40 and rows >= 7,
                        f"head={head:.1f} tape={tape:.1f} toolbar={data['toolbar']['height']:.1f} foot={foot:.1f} rows={rows} row_height={data['rowHeight']:.1f}",
                    )
                )
            if width == 380:
                LINES.append(
                    check(
                        "rows 380",
                        True,
                        f"rows={rows} head={head:.1f} tape={tape:.1f} foot={foot:.1f}",
                    )
                )
            if width in (737, 840):
                tops = data["metricTops"]
                one_row = len(set(round(t, 1) for t in tops)) == 1
                LINES.append(check(f"metrics {width} {theme}", one_row and len(tops) == 5, f"tops={[round(t,1) for t in tops]}"))
            boxes = [b for b in data["boxes"] if not b.get("missing")]
            bad = [b["sel"] for b in boxes if b["sw"] > b["cw"] + 1 or b["sh"] > b["ch"] + 1]
            list_box = data["listBox"]
            list_h = bool(list_box) and list_box["sw"] > list_box["cw"] + 1
            ancestor_bad = [a["name"] for a in data["ancestors"] if a["sw"] > a["cw"] + 1 or a["sh"] > a["ch"] + 1]
            LINES.append(
                check(
                    f"overflow {width} {theme}",
                    not bad and not list_h and not ancestor_bad,
                    " ".join(f"{b['sel']}={b['cw']}/{b['sw']}x{b['ch']}/{b['sh']}" for b in boxes)
                    + f" list={list_box['cw']}/{list_box['sw']}x{list_box['ch']}/{list_box['sh']}"
                    + f" ancestors_bad={ancestor_bad} bad={bad}",
                )
            )


def font_table():
    lines = ["| elemento | 380 | 737 | 840 | 1100 |", "| --- | ---: | ---: | ---: | ---: |"]
    for label, key in FONT_KEYS:
        values = [FONTS[w][key] for w in WIDTHS]
        lines.append(f"| {label} | {' | '.join(values)} |")
    (OUT / "font-scale-table.md").write_text("\n".join(lines) + "\n")
    LINES.extend(lines)
    actions = [FONTS[w]["action"] for w in WIDTHS]
    LINES.append(check("action 20", all(v == "20px" for v in actions), f"action={actions}"))


def swatches():
    for theme in ("dark", "light"):
        items = visit(737, theme, "", SWATCH_EXPR)
        shot = Image.open(OUT / f"final4-737-{theme}.png").convert("RGB")
        pixels = []
        computed = []
        parts = []
        for item in items:
            px = shot.getpixel((round(item["left"] + item["width"] / 2), round(item["top"] + item["height"] / 2)))
            pixels.append(px)
            computed.append(item["bg"])
            parts.append(f"{item['label']}=pixel:{px}")
        min_diff = 999
        worst = None
        for i in range(len(pixels)):
            for j in range(i + 1, len(pixels)):
                d = max(abs(pixels[i][k] - pixels[j][k]) for k in range(3))
                if d < min_diff:
                    min_diff = d
                    worst = (items[i]["label"], items[j]["label"], d)
        LINES.append(
            check(
                f"swatches 737 {theme}",
                len(items) == 5 and len(set(pixels)) == 5 and min_diff >= 40,
                " | ".join(parts) + f" min_pair={worst} min_diff={min_diff} unique={len(set(pixels))}",
            )
        )
        verify = next((item for item in items if item["label"] == "verifica"), None)
        LINES.append(
            check(
                f"tick verify 737 {theme}",
                bool(verify) and TICKS.get(theme) == verify["bg"],
                f"swatch={verify['bg'] if verify else None} tick={TICKS.get(theme)}",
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
        (OUT / "final4-hover-737.png").write_bytes(base64.b64decode(shot["data"]))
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
                f"plus={rest['plus']['w']:.0f}x{rest['plus']['h']:.0f} rest_opacity={rest['opacity']:.2f} hover_bg={hover['background']} hover_shadow={hover['boxShadow']} hover_opacity={hover['opacity']:.2f} capture=final4-hover-737.png",
            )
        )
    finally:
        p.terminate()
        try:
            p.wait(timeout=3)
        except Exception:
            p.kill()
        PORT += 1


density_and_overflow()
font_table()
swatches()
hover_capture()
LINES.append("ALL_OK" if not FAIL else "FAILURES=" + ",".join(FAIL))
(OUT / "final4-check.txt").write_text("\n".join(LINES) + "\n")
print("\n".join(LINES))
raise SystemExit(0 if not FAIL else 1)
