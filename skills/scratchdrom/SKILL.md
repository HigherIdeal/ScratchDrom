---
name: scratchdrom
description: Turn a timing specification, waveform sketch, or ScratchDrom project into an editable ScratchDrom JSON and local PNG or SVG. Use for digital timing diagrams with clocks, delayed signals, data buses, and timing annotations, or when asked to edit or export an existing ScratchDrom diagram.
---

# ScratchDrom

Use the local ScratchDrom 3.2+ CLI. It renders with the editor's timing engine; it does not call an AI service. Do not generate an image by hand in place of ScratchDrom when the user wants an editable waveform.

## Choose the runner

- Linux: use `/path/to/extracted/scratchdrom-cli`. Run `--help` to check discovery. Follow the Linux ZIP's setup instructions if the host reports missing display or system libraries.
- Windows: use `ScratchDrom.exe --cli` with stdout and stderr piped when launching from a process API. If the unpacked release has `scratchdrom-cli.cmd`, the wrapper is also usable in a Windows shell.
- Substitute the chosen runner for `scratchdrom-cli` below. Pass arguments as an array where possible; quote all paths with spaces in shell commands. Do not install, download, or upload anything just to render a user's local diagram.

## Create, revise, render

1. Decide the shared reference unit `1T` and the time window. Map input events to start/end times on that axis, using named marks where several signals depend on an event. Keep assumptions explicit; do not invent protocol timing requirements or infer exact values from an unlabeled image. For an existing project, run `inspect --project diagram.json` and reuse stable IDs rather than guessing.
2. Run `schema` and read its JSON `data` field for the installed CLI's supported operations and options. Write a UTF-8 JSON edit request, not hand-written project internals. For a quick start, copy [timing-example.json](references/timing-example.json) to `edits.json`. It makes a reference clock, a divide-by-two clock, and a bus changing at `READ+1/8T`.
3. Run these commands in a writable output directory, replacing filenames with your actual paths. Include `--project original.json` on both `apply` calls when editing an existing diagram; never overwrite the source.

   ```sh
   scratchdrom-cli apply --request edits.json --dry-run
   scratchdrom-cli apply --request edits.json --out diagram.json
   scratchdrom-cli export --project diagram.json --out diagram.png
   scratchdrom-cli export --project diagram.json --out diagram.svg
   ```

   Export only the requested formats. Prefer SVG for sharp lines in documents and PNG for easy sharing. A successful export returns `path`, `format`, and `bytes` in the JSON object on stdout, not image bytes. Check exit status, `ok`, and that the returned path exists. Return the actual absolute image path and the editable JSON path; attach the image only if the host supports local attachments and the user wants it shown. Help is plain text. For a failed command, use `error.message` to correct the request or report the blocker; do not silently move events or add `--replace`.

## Timing invariants

- All rows share the same `1T` grid even when their clocks have different rates. `freq:0.5` is **divide by 2** (period 2T), while `freq:8` is **multiply by 8**. Rates do not rescale timestamps. Use fractions such as `"READ+1/8T"` to avoid ambiguity.
- Set `start` and `end` on the shared axis. `phase` is a nonnegative offset in T applied to both ends, not degrees or a percentage; don't use it again if the endpoints already include the delay. Adjacent intervals may share an endpoint, but waveform blocks on a row cannot overlap. Keep every interval within `0..END`.
- Use explicit unknown (`kind:"special", value:"x"`), high-Z (`"z"`), or repeated bus values if the specification calls for them. Do not fill undefined time with invented zeros. Export crops to occupied drawing bounds. To show a fixed common window, extend relevant rows explicitly and verify the edge conditions.
- Use `block.put` for clocks/buses and `arrow.put` for annotations; the schema shows valid fields and endpoints. Preserve labels, widths and row order when modifying an existing diagram unless asked to change them.
- The CLI accepts supported WaveDrom diagrams as strict JSON in `--project`. GUI Open also accepts WaveDrom JSON5; CLI input files must be strict JSON. If given JSON5 source, use GUI Open and save an editable ScratchDrom JSON or convert the input with a proper JSON5 parser before handing it to the CLI. Never evaluate the input as JavaScript.
