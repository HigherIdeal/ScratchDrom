#!/bin/sh
set -eu
cd "$(dirname -- "$0")/../.."
version=$(node -p "require('./fluent/windows/app/package.json').version")
name=ScratchDrom-$version-RHEL8-x64
out=fluent/windows/out
node fluent/build.cjs
node node_modules/electron-builder/cli.js --projectDir fluent/windows/app --linux dir --x64 --publish never "$@"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT HUP INT TERM
mkdir "$stage/$name"
cp -a "$out/linux-unpacked" "$stage/$name/app"
# A portable ZIP cannot set up a root-owned setuid helper. Use the Chromium user-namespace sandbox.
rm -f "$stage/$name/app/chrome-sandbox"
cp -a skills "$stage/$name/"
cp README.md "$stage/$name/"
cp fluent/linux/scratchdrom fluent/linux/scratchdrom-cli fluent/windows/agent-example.json "$stage/$name/"
chmod +x "$stage/$name/scratchdrom" "$stage/$name/scratchdrom-cli"
dest="$(pwd)/$out/$name.zip"
(cd "$stage" && zip -q -3 -r "$stage/archive.zip" "$name")
mv "$stage/archive.zip" "$dest"
printf '%s\n' "$dest"
