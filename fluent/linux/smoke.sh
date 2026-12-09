#!/bin/sh
# Run from the unpacked Linux bundle as a normal user, with no display.
set -eu
cd "${1:?Usage: smoke.sh <extracted-linux-bundle>}"
unset DISPLAY WAYLAND_DISPLAY
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT HUP INT TERM
./scratchdrom-cli --help > "$out/help.txt" || { cat "$out/help.txt"; exit 1; }
grep -F 'local CLI (protocol 1)' "$out/help.txt"
./scratchdrom-cli schema > "$out/schema.json"
./scratchdrom-cli apply --request skills/scratchdrom/references/timing-example.json --dry-run
./scratchdrom --cli apply --request skills/scratchdrom/references/timing-example.json --out "$out/diagram.json"
./scratchdrom-cli inspect --project "$out/diagram.json" > "$out/inspect.json"
./scratchdrom-cli export --project "$out/diagram.json" --out "$out/diagram.png" > "$out/png.json"
./scratchdrom-cli export --project "$out/diagram.json" --out "$out/diagram.svg" > "$out/svg.json"
python3 - "$out" <<'PY'
import json, pathlib, sys
out = pathlib.Path(sys.argv[1])
check = lambda f: json.loads((out / (f + '.json')).read_text())
assert check('schema')['data']['protocol'] == 1
assert check('inspect')['rows'] >= 3
for fmt in ('png', 'svg'):
    result = check(fmt)
    artifact = out / ('diagram.' + fmt)
    assert result['ok'] and result['path'] == str(artifact.resolve())
    assert artifact.stat().st_size == result['bytes']
assert (out / 'diagram.png').read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
assert '<svg' in (out / 'diagram.svg').read_text()
PY
