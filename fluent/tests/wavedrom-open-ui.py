#!/usr/bin/env python3
"""Open ordinary WaveDrom JSON and lossless ScratchDrom files via the actual chooser."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

source = Path(__file__).resolve().parents[1]
chrome = os.environ.get("CHROMIUM") or str(source.parents[1] / ".artifact-renders/chromium/chrome-headless-shell-linux64/chrome-headless-shell")
input_wave = {
    "signal": [
        ["Request", {"name": "CK", "wave": "P.......", "node": ".a......"},
         ["Data", {"name": "DQ", "wave": "x3.|4.z.", "data": ["D0", "D1"], "node": "....b..."}]],
        {"name": "Sub-clock", "wave": "n.......", "period": .5, "phase": .25},
        {"name": "Levels", "wave": "x10zu.d."},
        {}
    ],
    "edge": ["a~>b Window"],
}
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=chrome,args=["--no-sandbox"])
    page = browser.new_page(viewport={"width":1440,"height":900},accept_downloads=True)
    page.add_init_script("Object.defineProperty(window,'showSaveFilePicker',{value:undefined})")
    page.on("dialog",lambda d:d.accept())
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((source/"ScratchDrom-Fluent-Prototype.html").as_uri())
    def open_file(name, raw):
        with page.expect_file_chooser() as event:
            page.locator("#open").click()
        content=raw if isinstance(raw,bytes) else json.dumps(raw).encode()
        event.value.set_files({"name":name,"mimeType":"application/json","buffer":content})
    def saved():
        with page.expect_download() as info: page.locator("#save").click()
        return json.loads(info.value.path().read_text())["project"]
    def exported():
        page.locator("#exports").click()
        with page.expect_download() as info: page.locator('[data-export="json"]').click()
        return json.loads(info.value.path().read_text())

    open_file("Imported.wave.json",input_wave)
    expect(page.locator("#status")).to_have_text("WaveDrom JSON을 편집용으로 열었습니다.")
    expect(page.locator(".lane")).to_have_count(5)
    expect(page.locator('#WaveDrom_Display_0 svg.WaveDrom')).to_be_visible()
    p=saved()
    assert p["name"]=="Imported" and p["cycles"]==8
    assert [l["name"] for l in p["lanes"]]==["CK","DQ","Sub-clock","Levels"," "]
    assert [g["name"] for g in p["groups"]]==["Request","Data"]
    assert p["groups"][1]["parent"]==p["groups"][0]["id"]
    ck,dq,sub,levels,empty=p["lanes"]
    assert ck["blocks"][0]["edge"] and ck["blocks"][0]["freq"]==1
    assert [(b["value"],b["start"],b["len"],b["color"]) for b in dq["blocks"] if b["kind"]=="bus"]==[("D0",1,2,3),("D1",4,2,4)]
    assert [(b["start"],b["len"]) for b in dq["blocks"] if b["value"]=="|"]==[(3,1)]
    assert [(b["kind"],b["value"],b["start"],b["len"]) for b in sub["blocks"]][:2]==[("signal","1",0,.25),("signal","0",.25,.25)]
    assert [b["value"] for b in levels["blocks"]]==["x","1","0","z","u","d"]
    assert not empty["blocks"]
    a=p["arrows"][0]
    assert a["heads"]=="end" and a["style"]=="curve" and a["label"]=="Window"
    assert a["a"]["time"]==1 and a["b"]["time"]==4

    # Bare WaveDrom becomes editable; its native Save and extension-bearing export preserve every field.
    page.locator(".lane .row-name").first.fill("Editable imported clock")
    page.locator(".titlebar h1").click()
    edited=saved()
    assert edited["lanes"][0]["name"]=="Editable imported clock"
    plain_export=exported()
    open_file("Extension.Wave.json",plain_export)
    expect(page.locator("#status")).to_have_text("편집용 프로젝트를 열었습니다.")
    assert saved()==edited
    open_file("Native.json",{"format":"ScratchDrom","version":1,"project":edited})
    expect(page.locator("#status")).to_have_text("편집용 프로젝트를 열었습니다.")
    assert saved()==edited
    # Invalid JSON, invalid shape/wave, unknown extension must not replace the current project.
    for raw in (b'{"signal":[', {"signal":[{"wave":18}]}, {"signal":[{"wave":"0?1"}]},
                {"signal":[],"scratchdrom":{"version":92}}, {"signal":False}):
        open_file("Invalid.json",raw)
        expect(page.locator("#status")).to_contain_text("열 수 없습니다")
        assert saved()==edited
    open_file("Style.json",{"signal":[{"wave":"01","over":"x"}],"head":{"text":"title"}})
    expect(page.locator("#status")).to_contain_text("일부 표시 제외")
    loose = b'''{
      // WaveDrom examples use single quotes and bare keys.
      signal: [
        {name: 'clk', wave: 'P.|...', node: '.a|'},
        ['Data', {name: 'data', wave: 'x.|25.', data: 'A B', node: '...b'},],
      ],
      edge: ['a~>b capture',],
      head: {text: 'Copied timing diagram', tick: 0},
    }'''
    for extension in ('.json','.json5'):
        open_file('Site' + extension, loose)
        expect(page.locator("#status")).to_contain_text("WaveDrom JSON을 편집용으로 열었습니다.")
        p=saved()
        assert p["name"]=="Copied timing diagram"
        assert [r["name"] for r in p["lanes"]]==['clk','data']
        assert [a["label"] for a in p["arrows"]]==["capture"]
    open_file('NotData.json',b"{signal: new Array()}")
    expect(page.locator("#status")).to_contain_text("열 수 없습니다")
    assert saved()==p
    if fixture := os.environ.get("WAVEDROM_SITE_FIXTURE"):
        open_file("AXI4.json",Path(fixture).read_bytes())
        expect(page.locator("#status")).to_contain_text("WaveDrom JSON을 편집용으로 열었습니다.")
        p=saved()
        assert len(p["lanes"])==11
        assert {g["name"] for g in p["groups"]}=={"Addr Ch","Data Ch"}
        assert [a["label"] for a in p["arrows"]]==["accept","+2 cyc","stall"]
        assert [b["value"] for r in p["lanes"] if r["name"]=="rdata" for b in r["blocks"] if b["kind"]=="bus"]==["D0","D1","D2","ERR"]
    assert not errors, errors
    browser.close()
print("WaveDrom chooser: editable plain JSON, clock/level/bus/gap/phase/nested groups/nodes, native and extended round trip, malformed files leave current project intact.")
