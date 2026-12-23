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
    for name in [b["kind"]+" "+b["id"] for l in project["lanes"] for b in l["blocks"] if b["kind"] in {"bus","text"}] + ["Signal group Reference clocks"]:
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
    for arrow in project["arrows"]:
        group = shapes["Arrow "+arrow["id"]]
        assert group.get("Type") == "Group"
        assert group.find('v:Shapes/v:Shape[@NameU="Arrow shaft"]',ns) is not None
    # Geometry and native text are resize-relative; child placements and sizes
    # refer to their parent, not the original fixed bounding box.
    import re
    all_shapes = {s.get("ID"):s for s in drawing.findall(".//v:Shape",ns)}
    def cell(shape, name):
        return shape.find(f'v:Cell[@N="{name}"]',ns)
    def value(shape, name):
        return float(cell(shape,name).get("V"))
    formulas = 0
    for shape in all_shapes.values():
        for c in shape.findall("v:Cell",ns)+shape.findall('v:Section[@N="Geometry"]/v:Row/v:Cell',ns):
            m = re.fullmatch(r"(?:Sheet\.(\d+)!)?(Width|Height|TxtWidth|TxtHeight)\*(-?\d+(?:\.\d+)?(?:e-?\d+)?)",c.get("F",""))
            if m:
                ref=all_shapes[m[1]] if m[1] else shape
                assert abs(value(ref,m[2])*float(m[3])-float(c.get("V")))<0.00002,c.attrib
                formulas += 1
    assert formulas > 1000, formulas
    for name in ["bus p0", "bus p1", "bus p2"]:
        shape=shapes[name]
        assert cell(shape,"TxtPinX").get("F").startswith("Width*")
        for c in shape.findall('v:Section[@N="Geometry"]/v:Row/v:Cell',ns):
            if float(c.get("V")):
                assert c.get("F").startswith("Width*" if c.get("N")=="X" else "Height*"),c.attrib
    for child in shapes["clock diff"].findall("v:Shapes/v:Shape",ns):
        assert cell(child,"Width").get("F").startswith("Sheet."+shapes["clock diff"].get("ID")+"!Width*")
    browser.close()
print("PASS Visio native shape text, no overlay labels, shared UI/CLI exporter.")
