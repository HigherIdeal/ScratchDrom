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

    page.locator('[data-tool="clock"]').click()
    panel=page.locator("#popover")
    panel.locator('[data-opt="differential"]').select_option("true")
    expect(panel.locator('[data-opt="dash"]')).to_have_value("c")
    assert not panel.locator('[data-opt="edge"]').is_checked()
    panel.locator('[data-opt="dash"]').select_option("t")
    panel.locator('[data-opt="edge"]').check()
    page.keyboard.press("Escape")
    expect(panel).to_be_hidden()
    print("PASS differential toggle initially dashes c and hides arrows without disabling explicit controls")


    tool("arrow")
    page.mouse.click(*xy(row(2), 1))
    page.mouse.click(box(row(2))["x"]+3*float(page.locator("#zoom").input_value()),box(".blank-canvas .track")["y"]+6)
    st = save()
    assert len(st["lanes"]) == 3 and len(st["arrows"]) == 2, st
    assert st["arrows"][1]["b"]["lane"] == "cmd" and st["arrows"][1]["b"]["offset"] > .5, st
    print("PASS arrow below final signal without a phantom lane")

    lane_pitch = box(row(2))["y"] - box(row(1))["y"]
    def gap(pt):
        page.locator('[data-gap-edit="0"]').click()
        page.locator('[data-gap-row="0"]').fill(str(pt))
        page.locator('[data-gap-apply]').click()

    handle=page.locator('[data-gap-edit="0"]')
    assert handle.bounding_box()["width"]>65
    assert handle.evaluate("(e)=>getComputedStyle(e).opacity")== "1"
    gap(0)
    assert save()["lanes"][0]["gapAfterPt"] == 0
    gap(72)
    st = save()
    assert st["lanes"][0]["gapAfterPt"] == 72 and "gapAfterPt" not in st["lanes"][1], st
    assert abs(box('[data-gap-track="0"]')["height"] - 96) < 1
    assert box(row(2))["y"] - box(row(1))["y"] == lane_pitch
    assert page.locator('[data-gap-track="0"]').evaluate("(e)=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+30,r.y+r.height/2)===e}")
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

    def add(kind, parent=None):
        selector=f'[data-add-group="{parent}"]' if parent else '[data-add-root]'
        page.locator(selector).click()
        page.locator(f'[data-add-kind="{kind}"]').click()

    def make_group(name):
        add("group")
        key=save()["groups"][-1]["id"]
        rename(key,name)
        return key

    def middle(rect):
        return rect["x"] + rect["width"] / 2, rect["y"] + rect["height"] / 2

    def drag(source, target, accepted=True):
        handle = page.locator(source)
        handle.scroll_into_view_if_needed()
        point = middle(handle.bounding_box())
        page.mouse.move(*point)
        page.mouse.down()
        page.mouse.move(point[0] - 8, point[1], steps=4)
        page.mouse.move(*middle(box(target)), steps=8)
        if accepted:
            expect(page.locator(target)).to_have_attribute("data-drop-hot", "")
        else:
            expect(page.locator(target)).not_to_have_attribute("data-drop-hot", "")
        page.mouse.up()

    def gc(key):
        return f'[data-group-card="{key}"]'

    def rename(key, value):
        page.locator(f'[data-group-label="{key}"]').click()
        page.locator('[data-group-name]').fill(value)
        page.locator('[data-group-action="rename"]').click()

    page.set_viewport_size({"width": 1024, "height": 768})
    child = make_group("Read\npaths")
    parent = make_group("Memory")
    st = save()
    assert len(st.get("groups", [])) == 2 and not any("group" in lane for lane in st["lanes"]), st
    expect(page.locator('#group-tree')).to_have_count(0)
    assert box(gc(child))["x"] < box(row(0))["x"]
    page.once("dialog", lambda dialog: dialog.accept())
    page.locator("#file").set_input_files({"name": "QA-empty-groups.json", "mimeType": "application/json",
                                         "buffer": json.dumps({**project, "project": st}).encode()})
    expect(page.locator("#status")).to_have_text("편집용 프로젝트를 열었습니다.")
    expect(page.locator('[data-empty-group]')).to_have_count(2)
    drag('[data-reorder="0"]', gc(child))
    drag('[data-reorder="1"]', gc(child))
    drag(f'[data-group-move="{child}"]', gc(parent))
    expect(page.locator(gc(child))).to_have_attribute("data-depth","1")
    st = save()
    assert [l["id"] for l in st["lanes"]] == ["dq", "clk", "cmd"], st
    assert st["lanes"][1]["group"] == st["lanes"][2]["group"] and st["lanes"][1]["group"]["name"] == "Read\npaths", st
    assert not st["lanes"][0].get("group"), st
    assert {a["b"].get("block") for a in st["arrows"]} == {"clock", None}, st
    drag(f'[data-group-move="{parent}"]',gc(child),accepted=False)
    assert all(g.get("parent") != child for g in save()["groups"]), "Cycle accepted"
    drag('[data-reorder="2"]','#ungroup-target')
    assert "group" not in save()["lanes"][2]
    page.locator('#undo').click()
    assert save()["lanes"][2]["group"]["id"] == child
    drag(f'[data-group-move="{child}"]','#ungroup-target')
    expect(page.locator(gc(child))).to_have_attribute("data-depth","0")
    page.locator('#undo').click()
    expect(page.locator(gc(child))).to_have_attribute("data-depth","1")
    rename(parent,"Memory read")
    rename(child,"Command section")
    st = save()
    assert st["lanes"][1]["group"]["name"] == "Command section"
    assert next(g for g in st["groups"] if g["id"]==parent)["name"] == "Memory read"
    page.once("dialog", lambda dialog: dialog.accept())
    page.locator("#file").set_input_files({"name": "QA-nested.json", "mimeType": "application/json",
                                         "buffer": json.dumps({**project, "project": st}).encode()})
    expect(page.locator("#status")).to_have_text("편집용 프로젝트를 열었습니다.")
    expect(page.locator(gc(child))).to_have_attribute("data-depth","1")
    expect(page.locator('#WaveDrom_Display_0 [data-visio-group="Memory read"]')).to_have_count(1)
    expect(page.locator('#WaveDrom_Display_0 [data-visio-group="Command section"]')).to_have_count(1)
    page.locator('#exports').click()
    with page.expect_download() as grabbed:
        page.locator('[data-export="json"]').click()
    wd=json.loads(grabbed.value.path().read_text())
    nested=next(row for row in wd["signal"] if isinstance(row,list))
    assert nested[0]=="Memory read" and nested[1][0]=="Command section",wd["signal"]
    assert next(g for g in wd["scratchdrom"]["groups"] if g["id"]==child)["parent"]==parent
    page.locator('[data-reorder="1"]').focus()
    page.keyboard.press("ArrowDown")
    assert [l["id"] for l in save()["lanes"]] == ["dq", "cmd", "clk"]
    assert page.locator('[data-group-card]').count() == 2
    print("PASS named empty groups, actual row/group drag/drop, cycles rejected, row/group detach and Undo, both labels renamed, reopened, nested WaveJSON/SVG")
    for i in [2,1]:
        page.locator(f'[data-reorder="{i}"]').focus()
        page.keyboard.press("ArrowUp")
    assert save()["lanes"][0]["id"]=="clk"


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
    visual = browser.new_page(accept_downloads=True)
    visual.add_init_script("Object.defineProperty(window, 'showSaveFilePicker', {value: undefined})")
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
        "groups": [{"id": "ddr", "name": "DDR I/O"}, {"id": "request", "name": "Request", "parent": "ddr"},
                   {"id": "return", "name": "Data Return", "parent": "ddr"}, {"id": "extras", "name": "Reference"}]}}
    for width, height in [(1440, 900), (1024, 768), (768, 640)]:
        visual.set_viewport_size({"width": width, "height": height})
        for fixture in ["blank", "dense"]:
            visual.goto(path)
            if fixture == "dense":
                visual.locator("#file").set_input_files({"name": "Layout.json", "mimeType": "application/json", "buffer": json.dumps(dense).encode()})
                expect(visual.locator("#status")).to_have_text("편집용 프로젝트를 열었습니다.")
            else:
                expect(visual.locator("textarea[data-row]")).to_have_count(0)
                expect(visual.locator("[data-add-root]")).to_have_count(1)
                assert visual.locator(".lane").count()==0
            dims = visual.evaluate("""() => {
                const b = s => document.querySelector(s).getBoundingClientRect();
                const near = (x, y) => Math.abs(x - y) <= 1;
                const content = b('.top-band'), first = b('.empty-group-row,.lane,.root-add'), ruler = b('.ruler'), tool = b('[data-tool="clock"]');
                const row = document.querySelector('[data-row-track="0"]')?.getBoundingClientRect()||b('.blank-canvas .track');
                const workspace = b('.workspace'), preview = b('.preview'), header = b('#timeline-bar'), rail = b('.rail');
                const lastTool = b('[data-tool="arrow"]'), tools = b('#rail');
                return { width: document.documentElement.scrollWidth, firstY: first.y, top: content.height,
                    horizontal: near(workspace.x,preview.x) && near(workspace.right,preview.right),
                    vertical: near(preview.y-workspace.bottom,8) && near(workspace.y-b('.commands').bottom,8),
                    rail: near(header.bottom,rail.y) && near(b('.rail-label').bottom,ruler.bottom),
                    tool: Math.abs(tool.y-first.y) <= 8,
                    gutter: near(row.left,b('#notes').left), accessible: lastTool.bottom <= tools.bottom,
                    railGeometry: [lastTool.bottom, tools.bottom, workspace.bottom], compact: row.left < (innerWidth <= 820 ? 362 : 405),
                    previewInset: near(b('#WaveDrom_Display_0').x-preview.x,13) };
            }""")
            assert dims["width"] == width and dims["top"] == 0 and dims["firstY"] < 162, dims
            assert all(dims[key] for key in ("horizontal", "vertical", "rail", "tool", "gutter", "accessible", "compact", "previewInset")), dims
            if visual_dir:
                visual.screenshot(path=out / f"{fixture}-{width}x{height}.png")
            if fixture=="blank" and width==1024:
                visual.locator('[data-tool="clock"]').click()
                expect(visual.locator("#status")).to_contain_text("신호 행을 먼저 추가")
                visual.locator('.blank-canvas .track').click(position={"x":10,"y":10})
                assert visual.locator('.lane').count()==0
                with visual.expect_download() as empty_save:
                    visual.locator('#save').click()
                raw=empty_save.value.path().read_bytes()
                assert json.loads(raw)["project"]["lanes"]==[]
                visual.locator("#file").set_input_files({"name": "Blank.json", "mimeType": "application/json", "buffer": raw})
                expect(visual.locator("#status")).to_have_text("편집용 프로젝트를 열었습니다.")
                assert visual.locator('.lane').count()==0
                def via(scope,kind):
                    visual.locator(f'[data-add-group="{scope}"]' if scope else '[data-add-root]').click()
                    visual.locator(f'[data-add-kind="{kind}"]').click()
                via(None,"signal")
                root_signal=visual.locator('[data-row-track="0"]').bounding_box()
                root_ruler=visual.locator('.ruler').bounding_box()
                assert root_signal["y"]==root_ruler["y"]+root_ruler["height"]
                expect(visual.locator('.group-bar')).to_have_count(0)
                visual.locator('#undo').click()
                expect(visual.locator('.lane')).to_have_count(0)
                via(None,"group")
                g=visual.locator('[data-group-card]').get_attribute("data-group-card")
                assert visual.locator('.lane').count()==0
                assert visual.locator('.empty-group-row').first.locator('[data-group-label]').text_content()=="Group 1"
                assert visual.locator(".empty-group-row").bounding_box()["y"]==visual.locator(".ruler").bounding_box()["y"]+28
                via(g,"signal")
                plain_row=visual.locator('[data-row-track="0"]').bounding_box()
                ruler=visual.locator('.ruler').bounding_box()
                assert plain_row["y"]==ruler["y"]+ruler["height"]
                vertical=visual.locator(f'[data-group-label="{g}"]')
                expect(vertical).to_be_visible()
                assert vertical.evaluate("(e)=>getComputedStyle(e).writingMode")=="vertical-rl"
                vertical.click()
                name=visual.locator('#lane-panel [data-group-name]')
                assert name.input_value()=="Group 1"
                assert name.evaluate("(e)=>getComputedStyle(e).writingMode")=="horizontal-tb"
                visual.keyboard.press("Escape")
                if visual_dir:
                    visual.screenshot(path=out / "single-row-group-1024x768.png")
                via(g,"group")
                child_group=visual.locator('.empty-group-row [data-group-card]').get_attribute("data-group-card")
                via(child_group,"signal")
                via(None,"signal")
                via(None,"group")
                assert visual.locator(".lane").count()==3
                assert visual.locator('.lane textarea').evaluate_all("(es)=>es.map(e=>e.value)")==["Signal 1","Signal 2","Signal 3"]
                assert visual.locator('[data-lane-index="0"]').get_attribute("data-member-group")==g
                assert visual.locator('[data-lane-index="1"]').get_attribute("data-member-group")==child_group
                assert visual.locator('[data-lane-index="2"]').get_attribute("data-member-group") is None
                assert visual.locator('.empty-group-row').last.bounding_box()["y"]<visual.locator('.root-add').bounding_box()["y"]
                assert visual.locator(f'[data-group-card="{child_group}"]').bounding_box()["x"]>visual.locator(f'[data-group-card="{g}"]').bounding_box()["x"]
                visual.locator('.lane textarea').last.fill("Root Rename")
                visual.locator('[data-add-root]').click()
                expect(visual.locator('[data-add-kind="signal"]')).to_be_visible()
                visual.keyboard.press("Escape")
                assert visual.locator('.lane textarea').last.input_value()=="Root Rename"
                old_height=visual.locator('.top-band').bounding_box()
                assert old_height is None or old_height["height"]==0
                if visual_dir:
                    visual.screenshot(path=out / "scoped-plus-1024x768.png")
                    visual.locator(f'[data-add-group="{g}"]').click()
                    visual.screenshot(path=out / "scope-menu-1024x768.png")
                    visual.keyboard.press("Escape")
            if fixture == "dense":
                expect(visual.locator('[data-empty-group]')).to_be_visible()
                expect(visual.locator('[data-group-card]')).to_have_count(4)
                assert visual.locator('[data-group-card="request"]').get_attribute("data-depth") == "1"
                card_x = visual.locator('.group-bar').first.bounding_box()["x"]
                visual.locator('#scroller').evaluate("(e) => e.scrollLeft=320")
                assert abs(visual.locator('.group-bar').first.bounding_box()["x"] - card_x) <= 1
                visual.locator('#scroller').evaluate("(e) => e.scrollLeft=0")
                visual.locator('[data-tool="clock"]').click()
                p1 = visual.locator("#popover").bounding_box()
                visual.locator('[data-tool="signal"]').click()
                p2 = visual.locator("#popover").bounding_box()
                assert p1["x"] == p2["x"] and p1["y"] == p2["y"], (p1,p2)
        print(f"PASS blank+dense {width}×{height}, first row y={dims['firstY']:.0f}, top band={dims['top']:.0f}px, aligned seams/tool rail")
    theme_page = browser.new_page()
    theme_page.goto((temp / "ScratchDrom-Fluent-Prototype.html").as_uri())
    theme = theme_page.locator('#theme')
    assert theme.input_value() == 'light'
    theme_page.locator('#file').set_input_files({"name":"theme.json","mimeType":"application/json","buffer":json.dumps(project).encode()})
    theme.select_option('dark')
    expect(theme_page.locator('html')).to_have_attribute('data-theme','dark')
    assert theme_page.locator('#WaveDrom_Display_0').evaluate("e=>getComputedStyle(e).backgroundColor") == 'rgb(255, 255, 255)'
    theme_page.reload()
    assert theme.input_value() == 'dark'
    theme.select_option('light')
    theme_page.reload()
    assert theme.input_value() == 'light'
    theme_page.close()
    print("PASS Light/Dark persistence and white waveform artwork")
    assert not errors, errors
