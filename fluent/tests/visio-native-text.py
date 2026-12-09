#!/usr/bin/env python3
"""Open and export a real project, then check Visio shape-owned captions."""
from base64 import b64decode
import json
import os
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect

folder = Path(__file__).resolve().parents[1]
html = (folder / "ScratchDrom-Fluent-Prototype.html").as_uri()
doc = json.loads((folder / "tests/visio-audit.project.json").read_text())
project = doc["project"]
project["groups"] = [{"id":"timing","name":"Reference clocks"}]
for lane in project["lanes"][:2]:
    lane["group"] = project["groups"][0].copy()
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=["--no-sandbox"])
    page = browser.new_page(accept_downloads=True)
    page.goto(html)
    page.locator("#file").set_input_files({"name":"native.json","mimeType":"application/json","buffer":json.dumps(doc).encode()})
    expect(page.locator("#status")).to_have_text("편집용 프로젝트를 열었습니다.")
    page.locator("#exports").click()
    with page.expect_download() as result:
        page.locator('[data-export="vsdx"]').click()
    output = result.value.path()
    cli = browser.new_page()
    cli.goto(html + "?cli=1")
    assert output.read_bytes() == b64decode(cli.evaluate('p=>ScratchCLI("export",p,"vsdx")', doc))
    if path := os.environ.get("VISIO_SAMPLE"):
        result.value.save_as(path)
    with ZipFile(output) as archive:
        assert archive.testzip() is None
        drawing = ET.fromstring(archive.read("visio/pages/page1.xml"))
    ns = {"v":"http://schemas.microsoft.com/office/visio/2012/main"}
    shapes = {s.get("NameU"):s for s in drawing.findall("v:Shapes/v:Shape",ns)}
    for name in [b["kind"]+" "+b["id"] for l in project["lanes"] for b in l["blocks"] if b["kind"] in {"bus","text"}] + ["Arrow "+a["id"] for a in project["arrows"]] + ["Signal group Reference clocks"]:
        shape=shapes[name]
        assert shape.get("Type") == "Shape", name
        assert shape.find("v:Text",ns) is not None, name
        assert shape.find("v:Shapes",ns) is None, name
        assert shape.find('v:Cell[@N="TxtPinX"]',ns) is not None, name
        if not name.startswith("text "):
            assert shape.find('v:Section[@N="Geometry"]',ns) is not None, name
    assert not "".join(shapes["bus empty-bus"].find("v:Text",ns).itertext())
    assert not any(shape.get("NameU","").startswith("Label.") for shape in drawing.findall(".//v:Shapes/v:Shape/v:Shapes/v:Shape",ns))
    assert shapes["clock diff"].get("Type") == "Group"
    browser.close()
print("PASS Visio native shape text, no overlay labels, shared UI/CLI exporter.")
