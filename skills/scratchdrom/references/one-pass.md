# ScratchDrom 3.2 defaults and one-pass recipes

Read the relevant rows below before compiling the request. These are **3.2.0 CLI defaults**, not requirements for a circuit. If the installed `schema` disagrees, use the installed CLI. An existing project retains its settings unless the user asks to change them.

## Baseline request and visual defaults

| Part | New item default / valid choices | When to override |
|---|---|---|
| Timeline | The agent must supply integer `end` for a new project. `END` is a built-in mark. Numbers are in base T. Labels may use marks `READ`, `READ+1/8T`, `END-0.25T`. | Decide the real window from the events. Export crops to occupied drawing bounds: `end` alone does not add empty time. Keep a reference lane spanning 0..END when the full axis must be visible. |
| Clock | `freq:1`, `duty:50`, `negative:false`, `edge:true`, `clockShape:"square"`, `slew:15`, `differential:false`, `dash:"none"`. Supported rates: 1/8, 1/4, 1/2, 1, 2, 4, 8 as numeric JSON values. New differential clocks default to t solid, c dashed, edge arrows off unless explicitly overridden. | Choose rate as a **frequency multiplier**: ÷4 is `freq:0.25`. `negative:true` changes the starting polarity, not when a data lane samples. `edge` only controls drawn clock edge markers; use an explicit timing annotation and marks for sampling instructions. Set `clockShape:"slew"` for finite transition width; `slew:15` is 0.15 base T, not 15% of each divided period, and short pulses cap the visible slope. |
| Placement and phase | `phase:0`. The effective interval is `[start + phase, end + phase)`; `phase` is a nonnegative delay in T, not degrees. Minimum block length is 1/16T. | Use `start:"READ+1/8T"` with zero phase **or** `start:"READ", phase:0.125` with a correspondingly unshifted end. Do not combine them unless two independent delays are actually intended. If given clock phase in degrees and the clock/period is unambiguous, convert using that clock's period; e.g., 90° of a ×2 clock is 0.125 base T. |
| Levels, buses, special states | `signal` defaults to string `"1"`; specify `"0"` or `"1"`. `bus` defaults to label `""`, palette index `5`, no custom fill; palette indices are 2–9. `special` defaults to `"x"`, with `zStyle:"slope"`. | Use `"x"` for Unknown and `"z"` for undriven Hi-Z. They are not interchangeable, and a blank isn't either one. For a held value, extend that block instead of drawing an invented transition. For a custom bus fill set `fill:"#RRGGBB"`; use `border:"#RRGGBB"` only if needed. Prefer showing only meaningful changes so the bus stays readable. |
| Differential | Use one clock block with `differential:true` and, if named, one row with `differentialNames:["CK_t","CK_c"]`. The second trace is complementary. | Use two independent rows for signals that merely happen to be inverse in some intervals. Set `dash:"c"` or `"none"` explicitly when the style is part of the request. |
| Arrow and measurement | `style:"straight"`, `heads:"end"`, blank `label`, `ink:"#344b66"`, `lineStyle:"solid"`, `order:"front"`, `magnet:"snap"`, `bend:-0.45`. Use `heads:"both"` and `style:"measure"` for interval markers. | Use `{block:"dq0",anchor:"right"}` for a link that moves with a block. Use `{row:"dq",time:"CAP+1/4T",offset:0.5}` for a fixed event. A block anchor's horizontal position is a rendered block anchor, not automatically a clock edge. Use the same row and offset at both ends for horizontal timing measurements. Keep exact ranges in marks/numbers even if the label is rounded. |
| Layout/annotation | New project preview uses an 11pt signal label and a 7.5pt common row gap by default. Use insert order for new lanes. `text` defaults to blank with no background fill; `pwl` defaults to levels 0→1. | Set `display.set` `fontPt` (6–24) or `gapPt` (0–36) only to solve a known layout issue. Use `row.put.gapAfterPt` (0–72) for space below a specific lane, `row.put.index` to reorder, and shared `group:{id,name}` for a simple group. Multiline labels use JSON `\n`; text/PWL `offset` changes vertical placement only. PWL is an illustration, not an analog voltage simulation. |

Use stable letters/digits/hyphen IDs that are unique across rows, blocks and arrows. Create items before referencing them. With `block.put`, updating only one endpoint retains the other; specify both when moving a fixed-length block. If a block referenced by an arrow is deleted, delete or retarget the arrow in the same request. To edit only polarity, styling, or an annotation, don't rebuild unaffected rows.

## Runnable example A: ÷2 and delayed bus

[Edit request](timing-example.json)

- User request: “Use a 6T window. Draw CK and CK÷2. Show DQ Unknown until ⅛T after READ at 2T, then D0; D1 starts ⅛T after NEXT at 4T. No edge markers.”
- No follow-up is needed. Window and both event positions are known. CK remains 1T; CK÷2 has a 2T period. D0 occupies [2.125T, 4.125T); D1 occupies [4.125T, 6T). Do not additionally set `phase:0.125`.
- If the same user instead only says “make DQ arrive later,” ask which event it follows and by how much unless an illustrative delay is expressly acceptable.

## Runnable example B: differential clock, bus turnaround and capture bounds

[Edit request](capture-example.json)

- User request: “Illustrate a 5T window with differential CK, t solid and c dashed, no clock arrows. Capture on CK's rising edge at 3T. DQ is X until 1T, then Hi-Z up to 2.75T, D0 from 2.75T through 3.25T, D1 until 4T, then Hi-Z. Draw the 0.25T setup and hold intervals, and point a dashed arrow to D1.” This is an illustration, not a device specification.
- Use one differential row with `CK_t/CK_c`; use exact marks for capture and the two bus boundaries. Use two fixed measurements on the DQ row, not clock edge markers. Also link D1 to its rendered start with a visually separate dashed arrow attached to the block; moving that block must not move the fixed setup/hold markers.
- If the user asks for a spec diagram and omits the sample edge or minimum setup/hold, ask for those facts together. Do not choose 0.25T simply because it appears in this example.

## File and failure handling

GUI Open accepts stock WaveDrom JSON or JSON5. CLI project/request readers accept strict JSON; convert JSON5 using a proper parser or open it in the GUI and resave first. Never evaluate the input as JavaScript. An edit's `--out` must end in `.json`; export supports `.png`, `.svg`, `.vsdx`, and `.wave.json`. Use the requested export format. Return native project JSON for re-editing; WaveJSON export is not a substitute when ScratchDrom-only features must be preserved.

If dry-run reports overlap or a range error, calculate the effective intervals and fix the specific transcription error. If values are inconsistent in the user's spec, ask before changing them. On file collisions, choose a new output name; use `--replace` only with explicit overwrite intent. Linux headless execution requires Xvfb/xauth and an available Chromium namespace sandbox; report setup or policy blockers instead of changing system settings.
