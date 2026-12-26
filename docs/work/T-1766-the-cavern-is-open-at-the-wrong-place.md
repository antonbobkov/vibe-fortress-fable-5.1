# T-1766 — "Cavern 1 is open" is said of a hole in the roof, and stays after it is shut

**Source:** [play-test 53](../../reports/audits/2026-12-26-playtest-53.md), finding 6 · **Kind:** fault · **Severity:** medium · **Size:** S · **Needs:** nothing; near T-1760, item 7 · **Status:** open

## What was seen

- **Summer 2, Year 2.** My guard room met a natural chimney of the cavern, three levels above its floor. "Cavern 1 is open at (27,42,z20). What lives there can walk in", and the hint to hang a door. Nothing can walk up a chimney. Threats, at the same moment: "none can reach the halls".
- **Summer 19.** I cut the real way in, at the level of the floor, (21,42,z17). **Not one line.** The one warning was spent.
- **Autumn 8, Year 3.** Both ways walled up and floored over. Threats still says "1: open at (27,42,z20)". Help says "A wall closes the way again", and nothing ever tells that it has.

## Cause

- `checkBreach()` (`src/systems/terrain/api.ts:548`) asks `walksInto()`, which is content with a single step onto any tile of the cavern: here a ledge of the chimney. The cavern then counts as open and is not watched (`cavernWatch`), so `CavernOpened` can never come.
- `cavernOpen()` (`api.ts:672`) means "no longer watched" and cannot turn back. Threats prints the first tile the UI ever saw (`UiState.breaches`; `src/ui/panels/threats.ts:518`).
- T-1600 decided that a way walled up again is not told. I would change that for the panel, not for the log.

## What to do (own pick)

- Open means: from the hall a walker comes to the cavern's **ground**, as `cavernEntered()` already tests it once an hour. A ledge that leads nowhere is "seen".
- Threats asks the same question now and not once: "1: open at (21,42,z17)", or "1: shut. 13 monsters below". The panel then answers the one thing that he who has built a wall wants to know.

## How to reproduce

`A02-before-breakin` (one dig from the real way in), `A21-sealed`, all in `out/t-playtest-53-saves/`.

## Done when

The line comes at the real door on `A02`, and Threats says shut on `A21`.
