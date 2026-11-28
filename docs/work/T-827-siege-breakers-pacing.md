# T-827 — Siege breakers P6: pacing, the preview row and the final measure

**Source:** [Siege Breakers design](../../reports/designs/2026-11-28-siege-breakers.html), signed off by the owner on 2026-11-28 · **Size:** M · **Needs:** T-825 · **Status:** open

## Why

The phases each add their role's rows; this pulls the calendar together and measures the whole (design § 4, § 6).

## What to do

- Check the pacing table against what landed: first years per peril, renown floors, and T-802's step to the next row above renown 60. `serene_vale` never sees breakers.
- The Threats panel's schedule preview row ("Breakers: picklocks from Spring, Y3; sappers from Y5.").
- The three-year script answers every breaker; a final sweep, defence check and instrument; the six-year probe at perils 2 and 4; entries in `docs/fun-features.md`.
- If T-826 has landed, include the powder crew; otherwise leave its rows to T-826.

## How to work it

- The design is [Siege Breakers](../../reports/designs/2026-11-28-siege-breakers.html), revision 3, signed off by the owner on 2026-11-28: "treat it as guidelines, not a strict spec (change things as it makes sense during implementation)". Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (18 threats, 19 defence, 14 doors, `creatures.md`, `threat-schedules.md`, strings) as usual.
- Keep each role a content row with a first year per peril and a renown floor, so it can be turned off alone (design § 4). Pacing rows for this phase's role go in now; the schedule preview row comes in T-827.
- The three-year script must answer the breaker as a player would (design § 6), or the sweep measures neglect, not the rule.
- Measure as T-819 says: a sweep paired with a base sweep at the same commit (`npm run sweep:compare`), the defence check and the instrument. Breakers add danger by design. A cost of 2 noises or more needs the owner's decision, so report the figures, the largest movers traced, and what the script does against the role.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).
