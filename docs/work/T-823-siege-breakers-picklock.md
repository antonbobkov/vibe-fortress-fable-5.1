# T-823 — Siege breakers P2: the picklock

**Source:** [Siege Breakers design](../../reports/designs/2026-11-28-siege-breakers.html), signed off by the owner on 2026-11-28 · **Size:** M · **Needs:** — · **Status:** open

## Why

Locking the doors is the only safe answer at perils 3 and 4 (design § 1). The picklock is the first breaker a fortress meets.

## What to do

- A `gloam_picklock` (small, weak, flees early) opens a locked door or hatch, slowly and quietly: half a day for wood or bone, a day for stone. The lock is picked, not broken, so it can be locked again. Metal doors, raised drawbridges and floodgates cannot be picked (owner's answer: hatches yes, metal no).
- Heard by a dwarf or dog within 8 tiles; the alert and danger lines (design § 2). It may pick the wrong door on its way (fun outcome).
- Counters to prove in arenas: a metal door, an airlock, a cage trap, a chained war dog, a candle at the gate.
- The script answers it (a metal gate door, or a dog).
- If T-822 has not merged when you start, keep the shared pieces (the loiter-clock hold, the panel's makeup row) small; whichever lands second merges onto the first.

## How to work it

- The design is [Siege Breakers](../../reports/designs/2026-11-28-siege-breakers.html), revision 3, signed off by the owner on 2026-11-28: "treat it as guidelines, not a strict spec (change things as it makes sense during implementation)". Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (18 threats, 19 defence, 14 doors, `creatures.md`, `threat-schedules.md`, strings) as usual.
- Keep each role a content row with a first year per peril and a renown floor, so it can be turned off alone (design § 4). Pacing rows for this phase's role go in now; the schedule preview row comes in T-827.
- The three-year script must answer the breaker as a player would (design § 6), or the sweep measures neglect, not the rule.
- Measure as T-819 says: a sweep paired with a base sweep at the same commit (`npm run sweep:compare`), the defence check and the instrument. Breakers add danger by design. A cost of 2 noises or more needs the owner's decision, so report the figures, the largest movers traced, and what the script does against the role.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).
