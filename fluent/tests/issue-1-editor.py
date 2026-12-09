"""Issue #1: use the actual editor to edit a CLI project, save and reopen it."""
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[2]
fixture = root / "skills/scratchdrom/references/advanced-example.json"
chrome = os.environ["CHROMIUM"]
subprocess.run(["node", "fluent/build.cjs"], cwd=root, check=True)
baseline = subprocess.check_output(["node", "-e", """const {apply}=require('./fluent/windows/app/cli.cjs');
const request=require(process.argv[1]);process.stdout.write(JSON.stringify({format:'ScratchDrom',version:1,project:apply(null,request)}));""", str(fixture)], cwd=root)
with TemporaryDirectory() as td, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=chrome, args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 980}, accept_downloads=True)
    page.set_default_timeout(4500)
    page.add_init_script("Object.defineProperty(window,'showSaveFilePicker',{value:undefined})")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto((root / "fluent/ScratchDrom-Fluent-Prototype.html").as_uri())

    def open_json(data):
        page.locator("#file").set_input_files({"name":"test.json","mimeType":"application/json","buffer":data})

    def save():
        with page.expect_download() as info:
            page.locator("#save").click()
        return info.value.path().read_bytes()

    preview = page.locator("#WaveDrom_Display_0 svg.WaveDrom")
    open_json(baseline)
    expect(preview).to_be_visible()
    assert preview.locator("[data-timing-mark]").count() >= 2
    expect(preview.locator("[data-kind=band][data-free-note]")).to_have_count(1)
    expect(preview.locator("[data-kind=marker][data-free-note]")).to_have_count(1)
    expect(preview.locator("[data-kind=text][data-free-note]")).to_have_count(1)

    page.locator("#diagram-settings").click()
    dlg = page.locator("#diagram-dialog")
    expect(dlg).to_be_visible()
    dlg.locator("[data-opt=axis]").select_option("none")
    dlg.locator("button[type=submit]").click()
    expect(preview.locator("#gmarks_0 text")).to_have_count(0)

    page.locator("#diagram-settings").click()
    dlg.locator("[data-opt=axis]").select_option("marks")
    dlg.locator("[name=marks]").fill("T0 = 0\nTa = 1.5\nTg = 5")
    dlg.locator("button[type=submit]").click()
    expect(preview.locator("[data-timing-mark=Ta]")).to_have_text("Ta")

    page.locator("#diagram-settings").click()
    dlg.locator("#diagram-which").select_option("new")
    dlg.locator("[name=caption]").fill("Caption outside timeline\nSecond line")
    dlg.locator("[data-opt=atTime]").fill("6.25")
    dlg.locator("[data-opt=atOffset]").fill("-1.25")
    dlg.locator("button[type=submit]").click()
    expect(preview.get_by_text("Second line", exact=True)).to_have_count(1)
    svg_extent = preview.evaluate("""svg=>{const n=[...svg.querySelectorAll('text')].find(n=>n.textContent.includes('Caption outside'));const b=n.getBoundingClientRect(),v=svg.getBoundingClientRect();return b.right<=v.right&&b.top>=v.top}""")
    assert svg_extent, "Text outside the waveform was clipped"

    saved = save()
    open_json(saved)
    p = json.loads(saved)["project"]
    assert p["marks"] == {"T0":0, "Ta":1.5, "Tg":5}
    assert len(p["annotations"]) == 4 and p["annotations"][-1]["at"]["time"] == 6.25
    expect(preview.get_by_text("Second line", exact=True)).to_have_count(1)

    page.locator("#diagram-settings").click()
    dlg.locator("#diagram-which").select_option(p["annotations"][-1]["id"])
    dlg.locator("#diagram-delete").click()
    dlg.locator("#diagram-close").click()
    expect(preview.get_by_text("Second line", exact=True)).to_have_count(0)

    cli = browser.new_page()
    cli.goto((root / "fluent/ScratchDrom-Fluent-Prototype.html").as_uri() + "?cli=1")
    def export(format):
        return cli.evaluate("""async ([source, format])=>ScratchCLI("export",JSON.parse(source),format)""", [saved.decode(),format])
    import base64
    png = base64.b64decode(export("png"))
    assert png.startswith(b"\x89PNG\r\n\x1a\n")
    svg = export("svg")
    assert "Caption outside timeline" in svg and "data-timing-mark" in svg
    import io
    from xml.etree import ElementTree as ET
    with ZipFile(io.BytesIO(base64.b64decode(export("vsdx")))) as z:
        tree = ET.fromstring(z.read("visio/pages/page1.xml"))
        assert any("Caption outside timeline" in "".join(t.itertext()) for t in tree.findall(".//{*}Text")), [("".join(t.itertext())) for t in tree.findall(".//{*}Text")]
    assert not errors, errors
    if os.environ.get("SCREENSHOT"):
        page.screenshot(path=os.environ["SCREENSHOT"])
    print("Issue #1 editor: marks/hide, exterior multiline text, deletion, save/reopen and PNG/SVG/VSDX verified.")
