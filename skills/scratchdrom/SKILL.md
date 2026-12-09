---
name: scratchdrom
description: Convert an agreed timing specification into editable ScratchDrom JSON and PNG/SVG in one pass. Use for digital timing diagrams, clock division and phase, differential clocks, data buses, X/Hi-Z, setup/hold annotations, and precise edits of existing diagrams.
---

# ScratchDrom: plan first, render once

Build a timing model before asking ScratchDrom to draw. Never use the rendered image as a scratchpad for choosing timing, guessing signal intent, or repeatedly tweaking layout. The user agrees to missing **electrical or timing facts**, not routine drawing choices.

## 1. Read the input and discover the installed CLI

- Use the local ScratchDrom 3.2+ CLI. Linux: `/path/to/scratchdrom-cli`. Windows: pass `--cli` first to `ScratchDrom.exe` using an argument array, or use the unpacked `scratchdrom-cli.cmd` in a Windows shell. Read `--help` if the executable is unclear.
- Run `schema` once per job; JSON `data` is authoritative for supported options, enums and defaults. Do not invent CLI or MCP operations. For an existing diagram, run `inspect --project input.json` and preserve stable IDs, timing, labels, group and styling outside the requested edit. A reference image is evidence for visible order/shape, not unlabeled numerical timing.
- Keep diagram inputs and outputs local. The CLI does not call an AI API. Do not install anything, change system security, or transmit design data to an external service to make the diagram.

## 2. Ask only for what changes the meaning

Use the user's request, attached evidence, and existing project before asking. If any of the following is unresolved **and matters to the requested result**, ask the remaining questions together in one short message. Offer alternatives only when they are meaningful; label any proposed timing assumptions.

| Priority | Confirm before encoding | When no question is needed |
|---|---|---|
| 1. Time reference | What is 1T? Where is time zero? Which event/edge anchors the drawing? Clarify the reference clock if several rates are named, or the exact physical unit when ns/ps values must be converted. | A single clock with a cycle-only request can be the 1T reference; a conceptual example can start at 0T. Do not assume an unknown MHz value. |
| 2. Sampling and order | Which clock and which edge launches or samples each important transfer? Ask rising/falling/both only when the distinction affects the requested diagram. Confirm who drives the bus if turnarounds depend on it. | Use edge/order explicitly given or already visible in the editable project. If the request is just to draw clocks, no need to invent a sample event. |
| 3. Values and boundaries | Confirm the meaningful lane names, data order, active level, delay/phase direction and amount, or whether an interval is Unknown, Hi-Z, or held when those change the interpretation. For setup/hold, distinguish exact spec values from an illustration. | Cosmetic labels may use simple names such as CK and DQ. A user asking for a toy example authorizes illustrative timings; state them. Leave unspecified occupancy blank unless the user actually means X, Hi-Z, or hold. |
| 4. Deliverable | Ask only if the requested format is ambiguous in a way that matters to downstream work. | Default: PNG for sharing and editable project JSON for revision. SVG instead of PNG when a vector figure is requested; both only if requested. Existing files are never overwritten by default. |

Proceed without asking when the request is complete. For an illustrative diagram, choose reasonable timings once and disclose them as illustrative; do not pass them off as a protocol requirement. For a spec-faithful diagram, stop before exporting if missing facts would materially change the waveform. Never infer precise timings from a screenshot without a labeled axis or trustworthy source.

## 3. Lock the timing model and generate one request

1. Write a compact working timing table: reference 1T; window 0..END; named events; one row per signal with chronological intervals `[start,end)`, kind/value, and launch/sample references. Identify intentional blanks, X, Hi-Z, and holds separately. Any requested annotation refers back to these same events.
2. Use one shared T axis. Rate never rescales that axis. Use named marks for repeated events and relative expressions such as `"READ+1/8T"`. Endpoints that include the delay must use `phase:0`; use a nonzero phase only when expressing the whole block's delay separately. Label if values are illustrative.
3. Map the table to a strict UTF‑8 JSON request with exactly `protocol`, optional `name`, `end`, optional `marks`, and `ops`. On a new project, include `end` and create rows before blocks, then arrows. Do not add semantic explanation fields to the request. When editing, pass the original via `--project` and write a new file.
4. Before writing the request, verify the final (phase-adjusted) positions: every block inside the window, no overlap between waveform blocks on the same row, shared events aligned across rows, every expected transition accounted for. Ensure edge arrows are not confused with explicit timing annotations. For short intervals, reserve annotation space above/below the relevant lane and keep labels short; never move a timestamp to make room. See [defaults and examples](references/one-pass.md) for the exact mappings and two runnable examples.

## 4. Validate and render once per requested format

Run these commands in a writable output folder with unique filenames. Substitute the platform runner above, use a process argument array when available, and quote paths in shells.

```sh
scratchdrom-cli apply --request edits.json --dry-run
scratchdrom-cli apply --request edits.json --out diagram.json
scratchdrom-cli export --project diagram.json --out diagram.png
```

If the user requests only the edit request, return the validated request JSON and stop without exporting. Otherwise, do not export an image before validation passes. For edits, add `--project input.json` to both apply commands. For SVG change the export extension to `.svg`. Run one export per requested format, not one export per guess. On error, correct the specific request or filesystem error reported by the tool; if the correction would change the agreed timing, ask rather than guessing. If an exported waveform contradicts the validated request, report the discrepancy rather than re-designing the timing to make the picture look right.

Trust success only when the exit status and JSON `ok` agree and the returned `path` exists with the expected format and nonzero `bytes`. Return the verified absolute path(s), including the editable JSON. Image inspection, when available, is a final verification step only; it is not required for text-only agents. State only assumptions a reader could otherwise mistake for user-provided facts.
