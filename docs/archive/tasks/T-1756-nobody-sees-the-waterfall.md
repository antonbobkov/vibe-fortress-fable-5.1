# T-1756 — Nobody at table sees the waterfall

**Closed:** 2026-12-26.

**Source:** [play-test 54](../../../reports/audits/2026-12-26-playtest-54.md), finding 4 · **Kind:** idea, and a small fault · **Severity:** medium: the best thing a builder can build here is worth less than nothing · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A cistern over the dining hall, a gate, a lever: the sea falls two storeys beside the tables. "A waterfall's mist fills the hall." Fourteen dwarves were in the room when I did it at noon.

- **Not one of them had a thought of it.** I read 21 of the 23 dwarves the day after.
- **The room lost by it.** The niche of the fall leaves "3 open border tiles", so the hall is "not enclosed" and does without the x1.5: Fine at 309, where it would be Grand at 463. The season after, the Thane wished for a Grand hearth hall, and did not get it.

## Cause

- `DwarfFeltMist` comes when a dwarf steps into a misty tile (`src/systems/dwarves/movement-effects.ts`), and mist lies on the 3 × 3 round the foot of the fall (04 § Mist). From a niche in the wall it reaches one row of the floor, where nobody has a chair.
- 14 § Rooms and quality knows nothing of water.

## What to do (own pick)

- A dwarf who eats, sits or idles in a dining or hearth hall while a fall runs in it, or in a niche that opens on it, has the mist's thought, by its present cooldown. A line of its own: "The sea came down the wall while I ate."
- Tiles of falling water do not count as open border.
- No standing points for the room. It should be a thing one does, not one one has.
- "A waterfall's mist fills the hall" once a day. A plate at the hall's door gave it ten times in one day (Spring 7, Year 3).

## How to reproduce

`p19-hearth-moved` in `out/t-playtest-54-saves/`: pull Lever #2, (38,54,z25), at noon.

## Done when

On this save most of those in the hall speak of it, once, and the hall counts as enclosed.

## Decision

- As proposed. "In a niche that opens on it" is read by the mist and the shaft above it, not by the water in a tile, which comes in gusts.
- Four lines for each water (sea, river, cavern): at a meal, on a seat, and two for those who stand about. The sea or the river is told by the source the water comes from.
- The hall counts as enclosed while the water falls and until the end of that day. So a Fine hall is Grand on the day of the lever, and a Thane's wish for a Grand hall can be met by pulling it. That is a trade-off to keep, not a standing bonus.
- "Fills the hall" and "fills the cavern" are each said once a day.
