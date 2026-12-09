#!/usr/bin/env python3
"""Exercise real signal/group reorder and drop targets in the offline editor."""
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright, expect

source = Path(__file__).resolve().parents[1]
chrome = os.environ.get("CHROMIUM") or str(source.parents[1] / ".artifact-renders/chromium/chrome-headless-shell-linux64/chrome-headless-shell")
capture = os.environ.get("GROUP_SCREENSHOT_DIR")

def signal(id, group=None):
    return {"id":id,"name":id,"blocks":[{"id":"s-"+id,"kind":"signal","start":0,"len":2,"value":"1","phase":0}],
            **({"group":{"id":group,"name":group.upper()}} if group else {})}

def fixture(lanes, groups):
    return {"format":"ScratchDrom","version":1,"project":{"name":"Group QA","cycles":8,"lanes":lanes,"arrows":[],"groups":groups}}

groups=[{"id":"a","name":"A"},{"id":"b","name":"B"},{"id":"c","name":"C","parent":"a"}]
dense=fixture([signal("a1","a"),signal("a2","a"),signal("c1","c"),signal("r1"),signal("r2"),signal("b1","b"),signal("b2","b")],groups)

with TemporaryDirectory(prefix="sd-groups-") as folder, sync_playwright() as pw:
    temp=Path(folder)
    for name in ("index.html","build.cjs","LICENSE.txt","annotations.js","timing.js","visio.js","editor.js","windows/app/package.json"):
        (temp/name).parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(source/name,temp/name)
    if (source/"structure-clipboard.js").exists():
        shutil.copyfile(source/"structure-clipboard.js",temp/"structure-clipboard.js")
    (temp/"node_modules").symlink_to(source.parent/"node_modules",target_is_directory=True)
    subprocess.run(["node","build.cjs"],cwd=temp,check=True)
    browser=pw.chromium.launch(executable_path=chrome,args=["--no-sandbox"])
    p=browser.new_page(viewport={"width":1450,"height":1100},accept_downloads=True)
    p.add_init_script("Object.defineProperty(window,'showSaveFilePicker',{value:undefined})")
    p.set_default_timeout(3500)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.on("dialog",lambda d:d.accept())
    p.goto((temp/"ScratchDrom-Fluent-Prototype.html").as_uri())

    def open_project(model):
        p.locator("#file").set_input_files({"name":"QA.json","mimeType":"application/json","buffer":json.dumps(model).encode()})
        expect(p.locator("#status")).to_have_text("편집용 프로젝트를 열었습니다.")

    def saved():
        with p.expect_download() as d: p.locator("#save").click()
        return json.loads(d.value.path().read_text())["project"]

    def names(expect_names, memberships=None):
        expect(p.locator('.lane [data-row]')).to_have_count(len(expect_names))
        assert p.locator('.lane [data-row]').evaluate_all("(es)=>es.map(e=>e.value)")==expect_names
        if memberships is not None:
            assert p.locator('.lane .name').evaluate_all("(es)=>es.map(e=>e.dataset.memberGroup||null)")==memberships

    def card(group):
        return p.locator(f'[data-group-card="{group}"]')

    def grip(index):
        return p.locator(f'[data-reorder="{index}"]')

    def track(index):
        return p.locator(f'[data-row-track="{index}"]')

    def drag(src,dst,fx=.45,fy=.5,guide=None):
        src.scroll_into_view_if_needed()
        dst.scroll_into_view_if_needed()
        a,b=src.bounding_box(),dst.bounding_box()
        p.mouse.move(a["x"]+a["width"]*.5,a["y"]+a["height"]*.5)
        p.mouse.down()
        r=p.locator("#scroller").bounding_box()
        x=min(r["x"]+r["width"]-12,b["x"]+b["width"]*fx)
        p.mouse.move(x,b["y"]+b["height"]*fy,steps=12)
        if guide:
            expect(p.locator("#row-drop-line")).to_be_visible()
            expect(p.locator("#row-drop-line")).to_have_attribute("data-group-scope",guide)
        p.mouse.up()

    def check_span(group,first,last):
        c=card(group)
        expect(c).to_have_count(1)
        expect(c).to_have_attribute("data-first-row",str(first))
        expect(c).to_have_attribute("data-last-row",str(last))
        box=c.bounding_box(); top=track(first).bounding_box(); bottom=track(last).bounding_box()
        assert abs(box["y"]-top["y"]-2)<=1
        assert abs(box["y"]+box["height"]-bottom["y"]-bottom["height"]+2)<=1
        plus=c.locator("[data-add-group]").bounding_box()
        assert abs(plus["height"]-box["height"])<=6, (group,plus,box)
        return box["height"]

    open_project(dense)
    p.locator("#toggle-preview").click()
    check_span("a",0,2)
    grouped_add=p.locator('[data-add-group="a"]')
    root_add=p.locator('[data-add-root]')
    assert grouped_add.bounding_box()["width"]>=30
    assert root_add.bounding_box()["width"]>=p.locator(".root-add .name").bounding_box()["width"]-10
    root_add.click(position={"x":4,"y":12})
    expect(p.locator('[data-add-kind="group"]')).to_be_visible()
    p.keyboard.press("Escape")
    grouped_add.click(position={"x":4,"y":12})
    expect(p.locator('[data-add-kind="signal"]')).to_be_visible()
    p.keyboard.press("Escape")
    short=check_span("b",5,6)
    drag(grip(3),card("b"))
    names(["a1","a2","c1","r2","b1","b2","r1"],["a","a","c",None,"b","b","b"])
    assert check_span("b",4,6)>short

    drag(grip(1),track(3),fy=.18,guide="root")
    names(["a1","c1","a2","r2","b1","b2","r1"],["a","c",None,None,"b","b","b"])
    check_span("a",0,1)
    drag(grip(4),track(5),fy=.81,guide="group")
    names(["a1","c1","a2","r2","b2","b1","r1"])

    drag(p.locator('[data-group-label="b"]'),card("a"))
    names(["a1","c1","b2","b1","r1","a2","r2"],["a","c","b","b","b",None,None])
    check_span("a",0,4)
    check_span("b",2,4)
    assert next(g for g in saved()["groups"] if g["id"]=="b")["parent"]=="a"

    drag(p.locator('[data-group-label="a"]'),card("b"))
    names(["a1","c1","b2","b1","r1","a2","r2"]) # no cycle
    drag(p.locator('[data-group-label="b"]'),card("c"),fy=.06,guide="group")
    names(["a1","b2","b1","r1","c1","a2","r2"])
    drag(p.locator('[data-group-label="b"]'),p.locator(".root-add"),fy=.55,guide="root")
    names(["a1","c1","a2","r2","b2","b1","r1"])
    assert not next(g for g in saved()["groups"] if g["id"]=="b").get("parent")

    p.locator("#undo").click()
    names(["a1","b2","b1","r1","c1","a2","r2"])
    check_span("a",0,4)
    for i in range(2):
        p.locator('[data-add-group="b"]').click()
        p.locator('[data-add-kind="signal"]').click()
    check_span("b",1,5)
    check_span("a",0,6)

    if capture:
        out=Path(capture)
        out.mkdir(parents=True,exist_ok=True)
        p.locator(".ruler .name").click()
        p.locator("#scroller").evaluate("e=>e.scrollLeft=0")
        p.screenshot(path=out/"Group-Merged.png")
        p.locator("#theme").select_option("dark")
        p.screenshot(path=out/"Group-Merged-Dark.png")

    open_project(fixture([signal("a1","a"),signal("r1"),signal("a2","a")],[groups[0]]))
    expect(card("a")).to_have_count(2)
    drag(grip(1),card("a").first)
    names(["a1","r1","a2"],["a","a","a"])
    check_span("a",0,2)
    assert not errors,errors
    browser.close()
print("PASS expanded groups, row input/output/reorder, nested group move/cycle prevention/reorder/detach/undo, repeated +, legacy disjoint healing")
