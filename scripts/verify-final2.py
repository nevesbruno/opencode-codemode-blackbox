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
PORT = 9381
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
            f"--user-data-dir=/tmp/opencode/codemode-panel/chrome-final3-{port}",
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
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
  };
  const head = document.querySelector('.bb-head');
  const panel = document.querySelector('.bb-preview-panel');
  const master = document.querySelector('.bb-head-master');
  const first = document.querySelector('.bb-metric');
  const title = document.querySelector('.bb-title');
  const tileStyle = getComputedStyle(first);
  const glyphBox = first ? first.querySelector('.bb-metric-open') : null;
  const glyph = glyphBox ? glyphBox.querySelector('svg') : null;
  const glyphStyle = glyphBox ? getComputedStyle(glyphBox) : null;
  const gutter = master
    ? master.getBoundingClientRect().left + parseFloat(getComputedStyle(master).paddingLeft)
    : head.getBoundingClientRect().left + parseFloat(getComputedStyle(head).paddingLeft);
  const root = document.querySelector('.bb-root');
  const list = document.querySelector('.bb-list');
  const names = ['.bb-root', '.bb-head', '.bb-tape', '.bb-tape-track', '.bb-tape-legend', '.bb-tape-axis', '.bb-toolbar', '.bb-foot', '.bb-body'];
  const boxes = names.map((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { sel, missing: true };
    const cs = getComputedStyle(el);
    return { sel, cw: el.clientWidth, sw: el.scrollWidth, ch: el.clientHeight, sh: el.scrollHeight, ox: cs.overflowX, oy: cs.overflowY };
  });
  const listBox = list
    ? { cw: list.clientWidth, sw: list.scrollWidth, ch: list.clientHeight, sh: list.scrollHeight }
    : null;
  const ancestors = [];
  for (let el = list ? list.parentElement : null; el; el = el.parentElement) {
    ancestors.push({
      name: String(el.className || el.tagName || ''),
      cw: el.clientWidth,
      sw: el.scrollWidth,
      ch: el.clientHeight,
      sh: el.scrollHeight,
    });
    if (el === root) break;
  }
  const rootWidth = root ? root.clientWidth : 0;
  const ghostY = rootWidth === 380 ? 318 : 228;
  const at = document.elementFromPoint(300, ghostY);
  const minWidth = rootWidth === 380 ? 350 : 600;
  const thin = [...document.querySelectorAll('*')]
    .filter((el) => {
      if (el.closest('.bb-sr')) return false;
      const r = el.getBoundingClientRect();
      return r.top >= ghostY - 13 && r.top <= ghostY + 12 && r.width > minWidth && r.height <= 4;
    })
    .map((el) => ({ tag: el.tagName, cls: String(el.className || '').slice(0, 60) }));
  return {
    panelLeft: panel ? panel.getBoundingClientRect().left : 0,
    gutter,
    first: rect(first),
    title: rect(title),
    firstBorderWidth: parseFloat(tileStyle.borderLeftWidth),
    firstBorderColor: tileStyle.borderLeftColor,
    glyph: glyphBox ? rect(glyphBox) : null,
    plus: glyph ? rect(glyph) : null,
    glyphOpacity: glyphStyle ? parseFloat(glyphStyle.opacity) : null,
    glyphBorderWidth: glyphStyle ? parseFloat(glyphStyle.borderLeftWidth) : null,
    haspopup: first ? first.getAttribute('aria-haspopup') : null,
    ariaLabel: first ? first.getAttribute('aria-label') : null,
    boxes,
    list: listBox,
    ancestors,
    ghost: { y: ghostY, stack: Boolean(document.querySelector('.bb-stack')), at: at ? { tag: at.tagName, cls: String(at.className || '').slice(0, 60) } : null, thin },
  };
})()"""

HOVER_EXPR = """(() => {
  const tile = document.querySelector('.bb-metric');
  const square = tile ? tile.querySelector('.bb-metric-open') : null;
  const plus = square ? square.querySelector('svg') : null;
  const tileStyle = getComputedStyle(tile);
  const squareStyle = square ? getComputedStyle(square) : null;
  const tr = tile ? tile.getBoundingClientRect() : null;
  const sr = square ? square.getBoundingClientRect() : null;
  const pr = plus ? plus.getBoundingClientRect() : null;
  return {
    tile: tr ? { x: tr.left, y: tr.top, w: tr.width, h: tr.height } : null,
    square: sr ? { w: sr.width, h: sr.height } : null,
    plus: pr ? { w: pr.width, h: pr.height } : null,
    tileBorder: tileStyle.borderColor,
    squareOpacity: squareStyle ? parseFloat(squareStyle.opacity) : null,
    squareBorderWidth: squareStyle ? parseFloat(squareStyle.borderLeftWidth) : null,
    haspopup: tile ? tile.getAttribute('aria-haspopup') : null,
    ariaLabel: tile ? tile.getAttribute('aria-label') : null,
  };
})()"""

MODAL_EXPR = """(() => {
  const modal = document.querySelector('.bb-adv-modal');
  if (!modal) return { open: false };
  const info = (sel) => {
    const el = modal.querySelector(sel);
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { fontSize: cs.fontSize, fontFamily: cs.fontFamily };
  };
  const pre = document.querySelector('.bb-pre');
  const preFont = pre ? getComputedStyle(pre).fontFamily : '';
  const summary = modal.querySelector('.bb-adv-summary');
  const section = modal.querySelector('#bb-sec-calls');
  return {
    open: true,
    body: getComputedStyle(modal).fontSize,
    title: info('.bb-adv-session'),
    label: info('.bb-adv-stat-label'),
    sectionTitle: info('.bb-adv-sec-title'),
    number: info('.bb-adv-stat-value'),
    table: info('.bb-adv-table'),
    cell: info('.bb-adv-table td'),
    note: info('.bb-adv-note'),
    mono: getComputedStyle(modal).fontFamily,
    preFont,
    preSize: pre ? getComputedStyle(pre).fontSize : '',
    summaryTop: summary ? summary.getBoundingClientRect().top : null,
    sectionTop: section ? section.getBoundingClientRect().top : null,
  };
})()"""

SWATCH_EXPR = """(() => {
  return [...document.querySelectorAll('.bb-tape-legend .bb-legend-item')].map((item) => {
    const sw = item.querySelector('.bb-legend-swatch');
    const r = sw.getBoundingClientRect();
    const cs = getComputedStyle(sw);
    return {
      label: (item.textContent || '').trim(),
      left: r.left, top: r.top, width: r.width, height: r.height,
      bg: cs.backgroundColor, radius: cs.borderRadius,
    };
  });
})()"""

LAYOUT_380_EXPR = """(() => {
  const panel = document.querySelector('.bb-preview-panel');
  const panelLeft = panel ? panel.getBoundingClientRect().left : 0;
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left - panelLeft, top: r.top, width: r.width, height: r.height, right: r.right - panelLeft, bottom: r.bottom };
  };
  const overlap = (a, b) => a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const row = document.querySelector('.bb-run .bb-row');
  const line1 = row.querySelector('.bb-line1');
  const line2 = row.querySelector('.bb-line2');
  const bytes = row.querySelector('.bb-bytes--wide');
  const duration = row.querySelector('.bb-duration');
  const chevron = row.querySelector('.bb-chevron');
  const filters = document.querySelector('.bb-filters');
  const right = document.querySelector('.bb-toolbar-right');
  const chip = document.querySelector('.bb-sub-chip');
  const footItems = [...document.querySelectorAll('.bb-foot-item')].map(rect);
  const rowRect = rect(row);
  const line1Rect = rect(line1);
  const line2Rect = rect(line2);
  const bytesRect = rect(bytes);
  const durationRect = rect(duration);
  const chevronRect = rect(chevron);
  const filtersRect = rect(filters);
  const rightRect = rect(right);
  const chipRect = rect(chip);
  return {
    footer: { chip: chipRect, items: footItems, overlaps: footItems.filter((item) => overlap(item, chipRect)).length },
    toolbar: { filters: filtersRect, right: rightRect, sameRow: Boolean(filtersRect && rightRect && rightRect.top < filtersRect.bottom && rightRect.bottom > filtersRect.top) },
    row: {
      box: rowRect,
      line1: line1Rect,
      line2: line2Rect,
      bytes: bytesRect,
      duration: durationRect,
      chevron: chevronRect,
      metaUnderAction: Boolean(line1Rect && line2Rect && line2Rect.top >= line1Rect.bottom - 1),
      metaOneLine: Boolean(bytesRect && durationRect && Math.abs(bytesRect.top - durationRect.top) < 1),
      chevronCentered: Boolean(rowRect && chevronRect && Math.abs((chevronRect.top + chevronRect.height / 2) - (rowRect.top + rowRect.height / 2)) < 1.5),
      wideBytesVisible: Boolean(bytesRect && bytesRect.width > 0),
    },
  };
})()"""

PRE_EXPR = """(() => {
  const el = document.querySelector('.bb-pre');
  if (!el) return { missing: true };
  const cs = getComputedStyle(el);
  return { fontSize: cs.fontSize, cw: el.clientWidth, sw: el.scrollWidth, whiteSpace: cs.whiteSpace, overflowWrap: cs.overflowWrap };
})()"""


def gutter_and_overflow():
    for width in (380, 737, 840, 1100):
        for theme in ("dark", "light"):
            data = visit(width, theme, "", PAGE_EXPR)
            first = data["first"]
            title = data["title"]
            panel_left = data["panelLeft"]
            first_left = first["left"] - panel_left
            title_left = title["left"] - panel_left
            head_content = data["gutter"] - panel_left
            delta = first_left - head_content
            title_delta = first_left - title_left
            shot = Image.open(OUT / f"final3-{width}-{theme}.png").convert("RGB")
            border_pixel = shot.getpixel((round(first_left), round(first["top"] + first["height"] / 2)))
            LINES.append(
                check(
                    f"gutter {width} {theme}",
                    abs(delta) < 0.6 and abs(title_delta) < 0.6 and data["firstBorderWidth"] >= 1,
                    f"head={head_content:.1f} first={first_left:.1f} title={title_left:.1f} delta={delta:.1f} border={data['firstBorderWidth']:.0f}px {data['firstBorderColor']} pixel={border_pixel}",
                )
            )
            g = data["glyph"]
            p = data["plus"]
            glyph_ok = (
                bool(g)
                and bool(p)
                and abs(g["width"] - 22) < 0.6
                and abs(g["height"] - 22) < 0.6
                and abs(p["width"] - 14) < 0.6
                and abs(p["height"] - 14) < 0.6
                and abs(data["glyphOpacity"] - 0.55) < 0.01
                and data["glyphBorderWidth"] >= 1
                and data["haspopup"] == "dialog"
                and (data["ariaLabel"] or "").startswith("Abrir métricas de")
            )
            LINES.append(
                check(
                    f"glyph {width} {theme}",
                    glyph_ok,
                    f"box={g['width'] if g else 0:.1f}x{g['height'] if g else 0:.1f} plus={p['width'] if p else 0:.1f}x{p['height'] if p else 0:.1f} opacity={data['glyphOpacity']:.2f} border={data['glyphBorderWidth']:.0f}px haspopup={data['haspopup']} label={data['ariaLabel']}",
                )
            )
            boxes = [b for b in data["boxes"] if not b.get("missing")]
            bad = [b["sel"] for b in boxes if b["sw"] > b["cw"] + 1 or b["sh"] > b["ch"] + 1]
            list_box = data["list"]
            list_h = bool(list_box) and list_box["sw"] > list_box["cw"] + 1
            ancestor_bad = [a["name"] for a in data["ancestors"] if a["sw"] > a["cw"] + 1 or a["sh"] > a["ch"] + 1]
            summary = " ".join(f"{b['sel']}={b['cw']}/{b['sw']}x{b['ch']}/{b['sh']}" for b in boxes)
            LINES.append(
                check(
                    f"overflow {width} {theme}",
                    not bad and not list_h and not ancestor_bad,
                    summary
                    + f" list={list_box['cw']}/{list_box['sw']}x{list_box['ch']}/{list_box['sh']}"
                    + f" ancestors_bad={ancestor_bad} bad={bad}",
                )
            )
            ghost = data["ghost"]
            LINES.append(
                check(
                    f"ghost {width} {theme}",
                    not ghost["stack"] and len(ghost["thin"]) == 0 and not (ghost["at"] and ghost["at"]["cls"] == "bb-stack"),
                    f"y={ghost['y']} stack={ghost['stack']} at={ghost['at']} thin={ghost['thin']}",
                )
            )


def swatches():
    for theme in ("dark", "light"):
        items = visit(737, theme, "", SWATCH_EXPR)
        shot = Image.open(OUT / f"final3-737-{theme}.png").convert("RGB")
        computed = []
        pixels = []
        parts = []
        for item in items:
            px = shot.getpixel((round(item["left"] + item["width"] / 2), round(item["top"] + item["height"] / 2)))
            computed.append(item["bg"])
            pixels.append(px)
            parts.append(f"{item['label']}=computed:{item['bg']} pixel:{px} {item['width']:.0f}x{item['height']:.0f} r:{item['radius']}")
        ok = (
            len(items) == 5
            and len(set(computed)) == 5
            and len(set(pixels)) == 5
            and all(abs(item["width"] - 14) < 0.6 and abs(item["height"] - 8) < 0.6 for item in items)
        )
        LINES.append(check(f"swatches 737 {theme}", ok, " | ".join(parts) + f" unique_computed={len(set(computed))} unique_pixel={len(set(pixels))}"))


def layout_380():
    layout = visit(380, "dark", "", LAYOUT_380_EXPR)
    LINES.append(
        check(
            "footer 380",
            layout["footer"]["overlaps"] == 0,
            f"chip={layout['footer']['chip']} overlaps={layout['footer']['overlaps']}",
        )
    )
    LINES.append(
        check(
            "toolbar 380",
            layout["toolbar"]["sameRow"],
            f"filters={layout['toolbar']['filters']} right={layout['toolbar']['right']} same_row={layout['toolbar']['sameRow']}",
        )
    )
    row = layout["row"]
    LINES.append(
        check(
            "row 380",
            row["metaUnderAction"] and row["metaOneLine"] and row["chevronCentered"] and row["wideBytesVisible"],
            f"meta_under={row['metaUnderAction']} meta_line={row['metaOneLine']} chevron_center={row['chevronCentered']} bytes_visible={row['wideBytesVisible']}",
        )
    )


def modal_scale():
    for width in (737, 840):
        modal = visit(width, "dark", "&panel=exec", MODAL_EXPR)
        ok = (
            modal.get("open")
            and modal.get("body") == "19.2px"
            and modal.get("title", {}).get("fontSize") == "35.2px"
            and modal.get("label", {}).get("fontSize") == "16px"
            and modal.get("sectionTitle", {}).get("fontSize") == "16px"
            and modal.get("number", {}).get("fontSize") == "38.4px"
            and modal.get("table", {}).get("fontSize") == "18.4px"
            and modal.get("cell", {}).get("fontSize") == "18.4px"
            and modal.get("note", {}).get("fontSize") == "19.2px"
            and modal.get("mono") == modal.get("preFont")
            and modal.get("preSize") == "18.4px"
            and (modal.get("sectionTop") or 0) > (560 if width == 737 else 500)
        )
        LINES.append(
            check(
                f"modal {width}",
                ok,
                f"body={modal.get('body')} title={modal.get('title', {}).get('fontSize')} label={modal.get('label', {}).get('fontSize')} section={modal.get('sectionTitle', {}).get('fontSize')} number={modal.get('number', {}).get('fontSize')} table={modal.get('table', {}).get('fontSize')} cell={modal.get('cell', {}).get('fontSize')} note={modal.get('note', {}).get('fontSize')} pre={modal.get('preSize')} section_top={modal.get('sectionTop')} summary_top={modal.get('summaryTop')} mono_match={modal.get('mono') == modal.get('preFont')}",
            )
        )


def pre_check():
    for width in (380, 737):
        pre = visit(width, "dark", "&mode=expanded", PRE_EXPR)
        ok = pre.get("fontSize") == "18.4px" and pre.get("sw") == pre.get("cw")
        LINES.append(check(f"pre {width}", ok, f"font={pre.get('fontSize')} cw/sw={pre.get('cw')}/{pre.get('sw')}"))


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
        (OUT / "final3-hover-737.png").write_bytes(base64.b64decode(shot["data"]))
        ok = (
            rest["square"]["w"] == 22
            and rest["square"]["h"] == 22
            and rest["plus"]["w"] == 14
            and rest["plus"]["h"] == 14
            and abs(rest["squareOpacity"] - 0.55) < 0.01
            and rest["squareBorderWidth"] >= 1
            and rest["haspopup"] == "dialog"
            and (rest["ariaLabel"] or "").startswith("Abrir métricas de")
            and hover["tileBorder"] != rest["tileBorder"]
            and "232, 180, 90" in hover["tileBorder"]
            and abs(hover["squareOpacity"] - 1) < 0.01
        )
        LINES.append(
            check(
                "hover 737 dark",
                ok,
                f"square={rest['square']['w']:.0f}x{rest['square']['h']:.0f} plus={rest['plus']['w']:.0f}x{rest['plus']['h']:.0f} rest_opacity={rest['squareOpacity']:.2f} rest_border={rest['tileBorder']} hover_border={hover['tileBorder']} hover_opacity={hover['squareOpacity']:.2f} capture=final3-hover-737.png",
            )
        )
    finally:
        p.terminate()
        try:
            p.wait(timeout=3)
        except Exception:
            p.kill()
        PORT += 1


gutter_and_overflow()
swatches()
layout_380()
pre_check()
modal_scale()
hover_capture()
LINES.insert(0, "ghost diagnosis: .bb-stack at top 229, height 2, width 713; removed from the header")
LINES.append("ALL_OK" if not FAIL else "FAILURES=" + ",".join(FAIL))
(OUT / "final3-check.txt").write_text("\n".join(LINES) + "\n")
print("\n".join(LINES))
raise SystemExit(0 if not FAIL else 1)
