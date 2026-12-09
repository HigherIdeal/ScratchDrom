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
visual_dir = os.environ.get("SCREENSHOT_DIR")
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
    assert a["b"].get("block") == "clock" and a["b"]["anchor"] == "left", a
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

    if visual_dir:
        out = Path(visual_dir)
        out.mkdir(parents=True, exist_ok=True)

    def make_group(name):
        page.locator('#group-tool').click()
        page.locator('[data-group-name]').fill(name)
        if visual_dir:
            page.screenshot(path=out / "create-group.png")
        page.locator('[data-group-action="create"]').click()

    def middle(rect):
        return rect["x"] + rect["width"] / 2, rect["y"] + rect["height"] / 2

    def drag_row(index, target):
        handle = page.locator(f'[data-reorder="{index}"]')
        handle.scroll_into_view_if_needed()
        page.mouse.move(*middle(handle.bounding_box()))
        page.mouse.down()
        page.mouse.move(*middle(handle.bounding_box()), steps=2)
        x, y = middle(handle.bounding_box())
        page.mouse.move(x - 8, y, steps=4)
        page.mouse.move(*middle(box(target)), steps=8)
        expect(page.locator(target)).to_have_attribute("data-drop-hot", "")
        if visual_dir and target == '[data-group-empty]':
            page.screenshot(path=out / "drop-into-group.png")
        page.mouse.up()

    make_group("Read\npaths")
    st = save()
    assert len(st.get("emptyGroups", [])) == 1 and not any("group" in lane for lane in st["lanes"]), st
    page.once("dialog", lambda dialog: dialog.accept())
    page.locator("#file").set_input_files({"name": "QA-empty-group.json", "mimeType": "application/json",
                                         "buffer": json.dumps({**project, "project": st}).encode()})
    expect(page.locator("#status")).to_have_text("편집용 프로젝트를 열었습니다.")
    expect(page.locator('[data-group-empty]')).to_have_count(1)
    drag_row(0, '[data-group-empty]')
    card = page.locator('[data-group-card]')
    expect(card).to_have_count(1)
    assert card.evaluate("(e) => !e.closest('.lane')")
    drag_row(2, '[data-group-card]')
    st = save()
    assert [l["id"] for l in st["lanes"]] == ["clk", "cmd", "dq"], st
    assert st["lanes"][0]["group"] == st["lanes"][1]["group"] and st["lanes"][1]["group"]["name"] == "Read\npaths", st
    assert not st["lanes"][2].get("group") and not st.get("emptyGroups"), st
    assert {a["b"].get("block") for a in st["arrows"]} == {"clock", None}, st
    drag_row(1, '#ungroup-target')
    assert "group" not in save()["lanes"][1]
    page.locator('#undo').click()
    assert save()["lanes"][1]["group"]["name"] == "Read\npaths"
    card.click()
    page.locator('[data-group-name]').fill("Renamed")
    page.locator('[data-group-action="rename"]').click()
    assert save()["lanes"][0]["group"]["name"] == "Renamed"
    # Reordering within or beyond a group remains independent from membership.
    page.locator('[data-reorder="1"]').focus()
    page.keyboard.press("ArrowDown")
    assert [l["id"] for l in save()["lanes"]] == ["clk", "dq", "cmd"]
    assert page.locator('[data-group-card]').count() == 2
    print("PASS persistent empty group, actual drag/drop, regroup/reorder, anchors, drag-out, Undo and rename")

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

    # Exercise the layout at three desktop sizes with and without content.
    visual = browser.new_page()
    visual.on("pageerror", lambda error: errors.append(str(error)))
    path = (temp / "ScratchDrom-Fluent-Prototype.html").as_uri()
    dense = {"format": "ScratchDrom", "version": 1, "project": {
        "name": "DDR Timing · Read return", "cycles": 12, "arrows": [],
        "lanes": [{"id": f"lane-{i}", "name": name,
                   **({"group": {"id": group, "name": group_name}} if group else {}),
                   "blocks": [{"id": f"b-{i}", "kind": kind, "start": start, "len": length, "phase": phase, "value": value,
                               **({"freq": 1, "duty": 50, "edge": True, "negative": False}
                                  if kind == "clock" else {"color": 5} if kind == "bus" else {})}]}
                  for i, (name, group, group_name, kind, start, length, phase, value) in enumerate([
                      ("CK", "request", "Request", "clock", 0, 12, 0, ""),
                      ("ACT", "request", "Request", "signal", 1, 1.5, 0, "1"),
                      ("CMD", "request", "Request", "bus", 3, 2, 0, "READ"),
                      ("Read strobe", "return", "Data Return", "clock", 6, 4, 0, ""),
                      ("DQ 0", "return", "Data Return", "bus", 6, 4, .125, "BURST 0"),
                      ("DQ 1", "return", "Data Return", "bus", 6, 4, .125, "BURST 1"),
                      ("Ready", None, "", "signal", 8, 4, 0, "1"),
                  ])],
        "emptyGroups": [{"id": "extras", "name": "Reference"}]}}
    for width, height in [(1440, 900), (1024, 768), (768, 640)]:
        visual.set_viewport_size({"width": width, "height": height})
        for fixture in ["blank", "dense"]:
            visual.goto(path)
            if fixture == "dense":
                visual.locator("#file").set_input_files({"name": "Layout.json", "mimeType": "application/json", "buffer": json.dumps(dense).encode()})
                expect(visual.locator("#status")).to_have_text("편집용 프로젝트를 열었습니다.")
            else:
                expect(visual.locator("#group-shelf")).to_be_hidden()
            dims = visual.evaluate("""() => {
                const b = s => document.querySelector(s).getBoundingClientRect();
                const near = (x, y) => Math.abs(x - y) <= 1;
                const row = b('[data-row-track="0"]'), ruler = b('.ruler'), tool = b('[data-tool="clock"]');
                const workspace = b('.workspace'), preview = b('.preview'), header = b('#timeline-bar'), rail = b('.rail');
                const lastTool = b('[data-tool="arrow"]'), tools = b('#rail');
                return { width: document.documentElement.scrollWidth, firstY: row.y, top: row.y-ruler.bottom,
                    horizontal: near(workspace.x,preview.x) && near(workspace.right,preview.right),
                    vertical: near(preview.y-workspace.bottom,8) && near(workspace.y-b('.commands').bottom,8),
                    rail: near(header.bottom,rail.y) && near(b('.rail-label').bottom,ruler.bottom),
                    tool: Math.abs(tool.y-row.y) <= 8,
                    gutter: near(row.left,b('#notes').left), accessible: b('#group-tool').bottom <= workspace.bottom && lastTool.bottom <= tools.bottom,
                    railGeometry: [lastTool.bottom, tools.bottom, b('#group-tool').bottom, workspace.bottom], compact: row.left < (innerWidth <= 820 ? 256 : 320),
                    previewInset: near(b('#WaveDrom_Display_0').x-preview.x,13) };
            }""")
            assert dims["width"] == width and dims["top"] == 8 and dims["firstY"] < 170, dims
            assert all(dims[key] for key in ("horizontal", "vertical", "rail", "tool", "gutter", "accessible", "compact", "previewInset")), dims
            if visual_dir:
                visual.screenshot(path=out / f"{fixture}-{width}x{height}.png")
            if fixture == "dense":
                expect(visual.locator('[data-group-empty]')).to_be_visible()
                expect(visual.locator('[data-group-card]')).to_have_count(2)
                card_x = visual.locator('[data-group-card]').first.bounding_box()["x"]
                visual.locator('#scroller').evaluate("(e) => e.scrollLeft=320")
                assert abs(visual.locator('[data-group-card]').first.bounding_box()["x"] - card_x) <= 1
                visual.locator('#scroller').evaluate("(e) => e.scrollLeft=0")
                visual.locator('[data-tool="clock"]').click()
                p1 = visual.locator("#popover").bounding_box()
                visual.locator('[data-tool="signal"]').click()
                p2 = visual.locator("#popover").bounding_box()
                assert p1["x"] == p2["x"] and p1["y"] == p2["y"], (p1,p2)
        print(f"PASS blank+dense {width}×{height}, first row y={dims['firstY']:.0f}, top band={dims['top']:.0f}px, aligned seams/tool rail")
    assert not errors, errors
