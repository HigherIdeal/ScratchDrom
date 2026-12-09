#!/usr/bin/env python3
"""Exercise the offline 3.1 editor with real Chromium pointer, keyboard and download events."""
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright, expect

source = Path(__file__).resolve().parents[1]
chrome = os.environ.get("CHROMIUM") or str(source.parents[1] / ".artifact-renders/chromium/chrome-headless-shell-linux64/chrome-headless-shell")
screenshot = os.environ.get("SCREENSHOT")
project = {"format": "ScratchDrom", "version": 1, "project": {"name": "Layout QA", "cycles": 8, "lanes": [
    {"id": "clk", "name": "Clock", "blocks": [{"id": "clock", "kind": "clock", "start": 1, "len": 4, "phase": 0, "value": "", "freq": 1, "duty": 50, "edge": False, "negative": False}]},
    {"id": "dq", "name": "Data", "blocks": [{"id": "data", "kind": "bus", "start": 0, "len": 4, "phase": 0, "value": "DQ", "color": 5}]},
    {"id": "cmd", "name": "Command", "blocks": [{"id": "command", "kind": "signal", "start": 0, "len": 4, "phase": 0, "value": "1"}]},
], "arrows": []}}

with TemporaryDirectory(prefix="sd307-gui-") as temporary, sync_playwright() as pw:
    temp = Path(temporary)
    for file in ("index.html", "build.cjs", "LICENSE.txt", "annotations.js", "timing.js", "visio.js", "editor.js", "windows/app/package.json"):
        (temp / file).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source / file, temp / file)
    (temp / "node_modules").symlink_to((source.parent / "node_modules").resolve(), target_is_directory=True)
    subprocess.run(["node", "build.cjs"], cwd=temp, check=True)
    browser = pw.chromium.launch(executable_path=chrome, args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 1000}, accept_downloads=True)
    page.set_default_timeout(3500)
    page.add_init_script("Object.defineProperty(window, 'showSaveFilePicker', {value: undefined})")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto((temp / "ScratchDrom-Fluent-Prototype.html").as_uri())
    page.locator("#file").set_input_files({"name": "QA.json", "mimeType": "application/json", "buffer": json.dumps(project).encode()})
    expect(page.locator('.lane:not(.spare)')).to_have_count(3)
    expect(page.locator("#WaveDrom_Display_0 svg.WaveDrom")).to_be_visible()

    def save():
        with page.expect_download(timeout=5000) as info:
            page.locator("#save").click()
        return json.loads(info.value.path().read_text())["project"]

    def tool(kind):
        page.locator(f'[data-tool="{kind}"]').click()
        page.locator("#place-mode").click()

    def box(selector):
        found = page.locator(selector).bounding_box()
        assert found, selector
        return found

    def xy(selector, time, y=.5):
        b = box(selector)
        return b["x"] + time * float(page.locator("#zoom").input_value()), b["y"] + b["height"] * y

    def row(index):
        return f'[data-row-track="{index}"]'

    tool("arrow")
    page.mouse.click(*xy(".top-band .track", 1.5, .2))
    c = box('.block[data-item="clock"]')
    page.mouse.click(c["x"] + 3, c["y"] + c["height"] / 2)
    st = save()
    assert st["lanes"][0]["blocks"][0]["len"] == 4, st
    a, = st["arrows"]
    assert a["a"]["lane"] == "clk" and a["a"]["offset"] < -.5, a
    assert a["b"]["block"] == "clock" and a["b"]["anchor"] == "left", a
    print("PASS first-row top band → left block edge with actual browser hit-testing")

    tool("arrow")
    page.mouse.click(*xy(row(2), 1))
    page.mouse.click(*xy(row(3), 3))
    st = save()
    assert len(st["lanes"]) == 3 and len(st["arrows"]) == 2, st
    assert st["arrows"][1]["b"]["lane"] == "cmd" and st["arrows"][1]["b"]["offset"] > .5, st
    print("PASS arrow below final signal without a phantom lane")

    lane_pitch = box(row(2))["y"] - box(row(1))["y"]
    def gap(pt):
        page.locator('[data-gap-edit="0"]').click()
        page.locator('[data-gap-row="0"]').fill(str(pt))
        page.locator('[data-gap-apply]').click()

    gap(0)
    assert save()["lanes"][0]["gapAfterPt"] == 0
    gap(72)
    st = save()
    assert st["lanes"][0]["gapAfterPt"] == 72 and "gapAfterPt" not in st["lanes"][1], st
    assert abs(box('[data-gap-track="0"]')["height"] - 96) < 1
    assert box(row(2))["y"] - box(row(1))["y"] == lane_pitch
    print("PASS reopening zero pt and local gap without affecting adjacent pitch")

    tool("text")
    page.mouse.click(*xy('[data-gap-track="0"]', 4.375, .26))
    st = save()
    block, = [block for lane in st["lanes"] for block in lane["blocks"] if block["kind"] == "text"]
    assert abs(block["offset"]) > .5 and len(st["lanes"]) == 3, st
    text_node = page.locator(f'#notes [data-item="{block["id"]}"] [data-inline]')
    text_node.dblclick()
    edit = page.locator("textarea.inline-caption")
    expect(edit).to_be_focused()
    edit.press("Control+a")
    edit.press("R")
    edit.press("Enter")
    edit.press("X")
    assert edit.input_value() == "R\nX"
    edit.press("Control+Enter")
    expect(edit).to_have_count(0)
    assert "R\nX" in [b["value"] for l in save()["lanes"] for b in l["blocks"]]
    assert page.locator('#WaveDrom_Display_0 svg.WaveDrom tspan', has_text="R").count()
    assert page.locator('#WaveDrom_Display_0 svg.WaveDrom tspan', has_text="X").count()
    print("PASS text in gap, Enter newline, Ctrl+Enter applies, preview renders both lines")

    page.locator('#group-tool').click()
    page.locator('[data-lane-index="0"]').click()
    page.locator('[data-lane-index="1"]').click()
    expect(page.locator('[data-group-first]')).to_have_value("0")
    expect(page.locator('[data-group-last]')).to_have_value("1")
    page.locator('[data-group-name]').fill("Read\npaths")
    page.locator('[data-group-action="create"]').click()
    card = page.locator('[data-group-card]')
    expect(card).to_have_count(1)
    assert card.evaluate("(e) => !e.closest('.lane')")
    st = save()
    assert st["lanes"][0]["group"] == st["lanes"][1]["group"] and st["lanes"][1]["group"]["name"] == "Read\npaths", st
    assert not st["lanes"][2].get("group"), st
    card.click()
    page.locator('[data-group-name]').fill("Renamed")
    page.locator('[data-group-action="rename"]').click()
    assert save()["lanes"][0]["group"]["name"] == "Renamed"
    print("PASS explicit row range, independently displayed group card, multiline group and rename")

    page.locator('.block[data-item="clock"]').click(button="right")
    swatch = page.locator('#format-popover [data-opt="border"][aria-label="빨강"]')
    swatch.click()
    border = save()["lanes"][0]["blocks"][0]["border"]
    assert border == "#b02a37"
    assert page.locator('.block[data-item="clock"]').evaluate("(e) => e.style.borderColor"), border
    expect(page.locator("#format-popover")).to_be_hidden()
    print("PASS right-click waveform swatch persists and closes")

    if screenshot:
        page.screenshot(path=screenshot)

    st = save()
    st["lanes"][0]["blocks"][0]["differential"] = True
    page.once("dialog", lambda dialog: dialog.accept())
    st["lanes"][0]["differentialNames"] = ["CK_t", "CK_c"]
    page.locator("#file").set_input_files({"name": "QA-differential.json", "mimeType": "application/json",
                                         "buffer": json.dumps({**project, "project": st}).encode()})
    high = page.locator('[data-diff-row="0"][data-diff-side="0"]')
    low = page.locator('[data-diff-row="0"][data-diff-side="1"]')
    expect(high).to_be_visible()
    expect(low).to_be_visible()
    font = "(e) => getComputedStyle(e).fontSize"
    assert high.evaluate(font) == low.evaluate(font) == page.locator('textarea[data-row="1"]').evaluate(font)
    pair = page.locator('#WaveDrom_Display_0 [data-diff-label]')
    expect(pair).to_have_count(2)
    normal = page.locator('#WaveDrom_Display_0 #wavelane_1_0 > text')
    assert normal.evaluate(font) == pair.nth(0).evaluate(font) == pair.nth(1).evaluate(font)
    high.dblclick()
    edit = page.locator("textarea.inline-caption")
    edit.press("Control+a")
    edit.press("C")
    edit.press("Enter")
    edit.press("K")
    edit.press("Control+Enter")
    assert save()["lanes"][0]["differentialNames"] == ["C\nK", "CK_c"]
    print("PASS differential labels use normal font sizes in both editor and preview; independent multiline edit")
    assert not errors, errors
