# T-1278 — The T-929 display-key test fails under heavy CPU load

**Closed:** 2026-12-16, in 43e513d94.

**Source:** the orchestrator's gate runs (`test/unit/ui/t929-display-setting.test.ts`, "in the fortress: the status row says so…", fails under load and passes alone) · **Size:** S · **Needs:** — · **Status:** open

## Why

`toggleDisplay` put up the "Display: graphics." notice first and switched the mode after. The notice lasts `STATUS_HINT_SECONDS` (4) of wall time from when it is set (`host.now()`, `Date.now()`), and the frame that shows it is drawn at the end of the switch. Switching to graphics builds the art, which under heavy load takes more than four seconds, so the frame came after the notice had run out and the test's `toContain('Display: graphics.')` failed. A probe that moved the clock on by five seconds inside the switch failed the same two assertions (the graphics and the glyphs notice) and nothing else; the map text, the world hash and the camera did not depend on the clock. The game had the same fault: on a slow machine the player saw the notice for less than its time, or not at all.

## Decision

- **The game:** switch first, then the notice, then the frame: the notice's seconds count from when the new mode can draw it (24 § Graphical interface › Switching). The first switch to graphics in a session loads graphics mode's code first (`graphics-slot.ts`); the notice shows while it loads and is put up again when the switch is made. In a real browser at 1920 × 1080 the load took 4–9 s under load and the notice had run out in glyphs before the map turned (seen before this change too); now it shows on the graphics frame for its four seconds.
- **The test:** the clock stands still (`Date.now` spied) except during the switch, which takes ten seconds of it. Every assertion is kept; the test now also checks the notice survives a slow switch, and reads no wall time, so a loaded machine draws what an idle one does.

## Spec

- 24 § Graphical interface › Switching: the status row's notice and when its seconds start.

## Tests

- `t929-display-setting.test.ts`, the fortress case: as above. It fails against the old `toggleDisplay` (checked) and passes with the fix.

## Progress

- Done on branch `t-pt18-notes`.
