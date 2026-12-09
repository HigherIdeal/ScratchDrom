---
name: scratchdrom
description: Create or edit timing diagrams with the local ScratchDrom CLI. Use for exact clock/divider/phase and bus timing, differential CK, X and Hi-Z, setup/hold, and editable JSON plus PNG, SVG, or Visio output.
---

# ScratchDrom: decide timing, then export once

**Fast path:** with a known compatible CLI, a new diagram, and all required timing facts, write one request, run `apply --out`, then run one `export` per requested format. Do not probe tools, sketch throwaway images, or ask for cosmetic choices on this path.

## 1. Resolve only material facts

Use the user's description, labeled reference, and editable project first. Before writing a spec-faithful request, ask at most one grouped question covering **only** the unresolved items that would change the result:

| Priority | Confirm when missing and material | Safe default or stop rule |
|---|---|---|
| Time base | Which clock defines 1T? Where is 0T? What unit converts a physical delay? | One named clock can define 1T in a cycle-only diagram. Do not invent MHz, ns, or unlabeled intervals from a reference image. |
| Launch and capture | Which clock and edge (rising, falling, or both) drive or sample the named event? | No sampling edge is needed to draw clocks alone. A drawn edge arrow is not a sample instruction. |
| Data and state | Values/order, meaningful boundaries, active level, signed timing relationship, bus owner when needed, and X vs Z vs hold. | Blank means not drawn. X is Unknown; Z is Hi-Z; hold extends the previous value. Do not equate them. |
| Output | Ask only if downstream use is genuinely ambiguous. | Editable JSON + PNG; SVG replaces PNG for a requested vector image; VSDX for editable Visio shapes. Existing files are not overwritten. |

If the user asked for an **illustration**, choose any missing illustrative timings once, disclose them, and proceed. If they asked for a **faithful reconstruction**, do not resolve an unknown timing by guessing. An unlabeled screenshot establishes topology and ordering, not precise measurements.

## 2. Compile one request from a timing table

1. Fix a shared T axis and the window, then list absolute events and each row's chronological half-open intervals `[start,end)`. Put annotations on the **same** marked events as the waveform. Never shift time merely to fit a label.
2. Check same-row waveform overlap, required state coverage, and phase-adjusted start/end bounds before writing. Prefer named marks for repeated events. A delay encoded into endpoints must not also be encoded as `phase`. The frequency multiplier never changes base 1T.
3. Write strict UTF-8 JSON with only `protocol:1`, optional `name`, `end` (required for a new diagram), optional `marks`, and `ops`. Create rows before their blocks. Preserve untouched rows, stable IDs, and styles during edits. For operations and verified options, open only the relevant section of [the reference](references/one-pass.md).
4. No need to look up `schema` for known baseline operations on a known compatible release. If the installed version is unknown or the request uses a newer/different operation, call `schema` once for that installation; its JSON `data` wins over examples. For edits, read the incoming native project once (prefer `inspect --project` when its normalized state is not already available). Do not read back a newly compiled request. The [rapid fixture](references/rapid-example.json) is already complete; use it as a structural template, not an electrical specification.

## 3. Run the minimal export pipeline

Linux: `./scratchdrom-cli`. Windows: use the unpacked `scratchdrom-cli.cmd` in a Windows shell, or pass `--cli` first to `ScratchDrom.exe`. Use an argument array if available, unique filenames, and separately captured stdout and stderr. Keep the input and compilation local; the CLI does not need an API key or an external service.

```sh
scratchdrom-cli apply --request request.json --out result.json
scratchdrom-cli export --project result.json --out result.png
```

- `apply --out` validates the whole request before it atomically publishes the project. **Do not run a redundant `--dry-run` first.** For request-only/check-only work, use `apply --request request.json --dry-run` instead and stop. Add `--project source.json` to `apply` for existing projects; write the result to a new path.
- Only export after successful apply. For two requested formats, export each once from the same JSON. For an editable project only, stop after apply. No image generation or image reading is needed to infer the timing.
- Check CLI exit status and JSON `ok`; check each returned absolute `path` exists. For exports, check positive `bytes` and expected format. Report editable JSON and requested output paths, plus material assumptions. Optional final visual inspection is read-only. If the renderer contradicts validated input, report the mismatch. Correct only a specific validation or filesystem error; never silently change electrical intent.
