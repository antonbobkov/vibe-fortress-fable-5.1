# T-825 — Siege breakers P4: the rockgnaw and its driver

**Source:** [Siege Breakers design](../../reports/designs/2026-11-28-siege-breakers.html), signed off by the owner on 2026-11-28 · **Size:** L · **Needs:** T-824 · **Status:** open

## Why

The most powerful breaker. The owner chose a beast the Gloam drive over a Gloam with a pick: it "adds a lot of character. The beast can also occasionally escape and attack gloams."

## What to do

- A `rockgnaw` (new beast row, its own glyph) gnaws through natural rock, soil and ore on the T-824 framework, 3 to 6 hours a tile by hardness, driven by a `gloam_driver` who walks behind it. One a year at most. Gravel in its tunnel.
- It slips its chain: a small chance each day of work (about 1 in 6), and at once when its driver is killed, downed or flees. A loose rockgnaw attacks the nearest creature (usually a Gloam) for a few hours, then burrows away and leaves the map. Chained, it comes out first at a breakthrough and the party follows.
- The fun outcomes: striking water or magma, opening a sealed cavern, the driver stopping to deface an engraving, "The rockgnaw has slipped its chain and turned on the Gloam!", its hide and teeth as loot.
- The script: a squad posted at a heard tunnel, an archer for the driver, a second line inside.
- Arenas: a heard tunnel with and without a squad, and with the driver shot. T-802's six-year probe at perils 2 and 4.

## How to work it

- The design is [Siege Breakers](../../reports/designs/2026-11-28-siege-breakers.html), revision 3, signed off by the owner on 2026-11-28: "treat it as guidelines, not a strict spec (change things as it makes sense during implementation)". Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (18 threats, 19 defence, 14 doors, `creatures.md`, `threat-schedules.md`, strings) as usual.
- Keep each role a content row with a first year per peril and a renown floor, so it can be turned off alone (design § 4). Pacing rows for this phase's role go in now; the schedule preview row comes in T-827.
- The three-year script must answer the breaker as a player would (design § 6), or the sweep measures neglect, not the rule.
- Measure as T-819 says: a sweep paired with a base sweep at the same commit (`npm run sweep:compare`), the defence check and the instrument. Breakers add danger by design. A cost of 2 noises or more needs the owner's decision, so report the figures, the largest movers traced, and what the script does against the role.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).
