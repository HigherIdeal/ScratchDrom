#!/usr/bin/env python3
"""Real Chromium: copy rows/nested groups, validate editable JSON and reopen it."""
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

source = Path(__file__).resolve().parents[1]
chrome = os.environ.get("CHROMIUM") or str(source.parents[1] / ".artifact-renders/chromium/chrome-headless-shell-linux64/chrome-headless-shell")

def row(key, name, group=None):
    result = {"id": key, "name": name, "gapAfterPt": 14, "blocks": [
        {"id": f"block-{key}", "kind": "bus", "start": 1, "len": 2, "phase": 0.125, "value": name, "color": 5}]}
    if group:
        result["group"] = {"id": group, "name": group}
    return result

def arrow(key, a, b):
    return {"id": key, "style": "straight", "heads": "end", "label": key,
            "a": {"lane": a, "time": 1.125, "offset": 0, "block": f"block-{a}", "anchor": "left"},
            "b": {"lane": b, "time": 2.75, "offset": -0.25}}

project = {"format": "ScratchDrom", "version": 1, "project": {
    "name": "Clipboard QA", "cycles": 8,
    "groups": [{"id": "parent", "name": "parent", "after": None},
               {"id": "inner", "name": "inner", "parent": "parent", "after": "a"},
               {"id": "empty", "name": "empty", "parent": "inner", "after": "b"}],
    "lanes": [row("a", "DQ0", "parent"), row("b", "DQ1", "inner"), row("c", "OUT")],
    "arrows": [arrow("internal", "a", "b"), arrow("external", "b", "c"), arrow("self", "c", "c")]}}

with TemporaryDirectory(prefix="sd-group-clipboard-") as temporary, sync_playwright() as pw:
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

    def open_project(payload):
        page.locator("#file").set_input_files({"name": "clipboard.json", "mimeType": "application/json", "buffer": json.dumps(payload).encode()})

    def save():
        with page.expect_download() as info:
            page.locator("#save").click()
        return json.loads(info.value.path().read_text())

    def active():
        return page.evaluate("document.activeElement.outerHTML")

    open_project(project)
    expect(page.locator(".lane")).to_have_count(3)
    page.locator('[data-group-label="parent"]').click()
    assert "data-group-label" in active(), active()
    page.keyboard.press("Control+c")
    page.keyboard.press("Control+v")
    expect(page.locator(".lane")).to_have_count(5)
    # Paste on the original group makes a sibling. Both occupied and empty descendants are retained.
    copied = save()["project"]
    a, b, new_a, new_b, c = copied["lanes"]
    assert [l["name"] for l in copied["lanes"]] == ["DQ0", "DQ1", "DQ0", "DQ1", "OUT"], copied["lanes"]
    groups = {g["id"]: g for g in copied["groups"]}
    new_parent = groups[new_a["group"]["id"]]
    new_inner = groups[new_b["group"]["id"]]
    new_empty = next(g for g in groups.values() if g["name"] == "empty" and g["id"] != "empty")
    assert new_a["id"] != a["id"] and new_a["blocks"][0]["id"] != a["blocks"][0]["id"] and new_a["gapAfterPt"] == a["gapAfterPt"]
    assert new_parent.get("parent") is None and new_inner["parent"] == new_parent["id"] and new_empty["parent"] == new_inner["id"]
    assert new_empty["after"] == new_b["id"] and new_inner["after"] == new_a["id"]
    duplicated = [arrow for arrow in copied["arrows"] if arrow["id"] not in ("internal", "external", "self")]
    assert len(duplicated) == 1 and duplicated[0]["label"] == "internal"
    assert duplicated[0]["a"]["lane"] == new_a["id"] and duplicated[0]["a"]["block"] == new_a["blocks"][0]["id"]
    assert duplicated[0]["b"] == {"lane": new_b["id"], "time": 2.75, "offset": -0.25}

    page.keyboard.press("Control+z")
    expect(page.locator(".lane")).to_have_count(3)
    page.keyboard.press("Control+y")
    expect(page.locator(".lane")).to_have_count(5)
    page.locator('[data-reorder="4"]').click()
    assert "data-reorder" in active(), active()
    page.keyboard.press("Control+c")
    # Selecting text and copying should not displace the copied signal row.
    page.locator('[data-row="4"]').click()
    page.keyboard.press("Control+a")
    page.keyboard.press("Control+c")
    page.locator(f'[data-group-label="{new_inner["id"]}"]').click()
    page.keyboard.press("Control+v")
    expect(page.locator(".lane")).to_have_count(6)
    saved = save()
    assert saved["project"]["lanes"][4]["name"] == "OUT"
    assert saved["project"]["lanes"][4]["group"]["id"] == new_inner["id"]
    self_arrows = [a for a in saved["project"]["arrows"] if a["label"] == "self"]
    assert len(self_arrows) == 2 and self_arrows[1]["a"]["lane"] == saved["project"]["lanes"][4]["id"]
    page.once("dialog", lambda dialog: dialog.accept())
    open_project(saved)
    expect(page.locator("#status")).to_have_text("편집용 프로젝트를 열었습니다.")
    expect(page.locator(".lane")).to_have_count(6)
    expect(page.locator("#WaveDrom_Display_0 svg.WaveDrom")).to_be_visible()
    # Cross-project paste expands the destination timeline to retain absolute phase/time.
    open_project({"format": "ScratchDrom", "version": 1, "project": {"name": "Short", "cycles": 1, "lanes": [], "arrows": []}})
    expect(page.locator(".lane")).to_have_count(0)
    page.locator("#board").focus()
    page.keyboard.press("Control+v")
    expect(page.locator(".lane")).to_have_count(1)
    short = save()["project"]
    assert short["cycles"] == 4 and short["lanes"][0]["blocks"][0]["phase"] == 0.125
    assert not errors, errors
    print("Nested group/empty descendant/internal anchors, signal paste, native copy, undo/redo, JSON reopen and cross-project paste PASS")
