# T-822 — Siege breakers P1: the purposeful ram

**Source:** [Siege Breakers design](../../reports/designs/2026-11-28-siege-breakers.html), signed off by the owner on 2026-11-28 · **Size:** M · **Needs:** — · **Status:** open

## Why

Siege trollkin find a door only by chance, and a siege at a locked gate waits five days and leaves (design § 1). P1 is the smallest step that ends "the siege that only waits".

## What to do

- Two of a siege's trollkin carry a ram (role `ram`) and walk on purpose to the door `nearestReachable` searched through, then work it.
- Break time by material: wood about half a day (today's `DOOR_BREAK_TICKS`), stone a day, metal two days; built walls two to three days. Natural rock and a raised drawbridge hold. Kill one of the crew and the ram drops.
- Owner's answers: the ram breaks constructed walls too; the hint becomes "…; bridges and rock hold". Breaker work that is making progress holds the loiter clock, for at most 3 more days.
- Warning and Threats-panel lines (design § 2), and `DoorBroken` raised to danger.
- The script: a metal gate door and a second line locked on alert inside.
- Arenas: the ram against wooden, stone and metal doors and a block wall, 24 trials per variant.

## How to work it

- The design is [Siege Breakers](../../reports/designs/2026-11-28-siege-breakers.html), revision 3, signed off by the owner on 2026-11-28: "treat it as guidelines, not a strict spec (change things as it makes sense during implementation)". Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (18 threats, 19 defence, 14 doors, `creatures.md`, `threat-schedules.md`, strings) as usual.
- Keep each role a content row with a first year per peril and a renown floor, so it can be turned off alone (design § 4). Pacing rows for this phase's role go in now; the schedule preview row comes in T-827.
- The three-year script must answer the breaker as a player would (design § 6), or the sweep measures neglect, not the rule.
- Measure as T-819 says: a sweep paired with a base sweep at the same commit (`npm run sweep:compare`), the defence check and the instrument. Breakers add danger by design. A cost of 2 noises or more needs the owner's decision, so report the figures, the largest movers traced, and what the script does against the role.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).
