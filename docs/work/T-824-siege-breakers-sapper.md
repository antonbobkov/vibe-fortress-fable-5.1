# T-824 — Siege breakers P3: the breach framework and the sapper

**Source:** [Siege Breakers design](../../reports/designs/2026-11-28-siege-breakers.html), signed off by the owner on 2026-11-28 · **Size:** L · **Needs:** T-822 · **Status:** open

## Why

Diggers are the answer to a gate the ram and the picklock cannot reach (design § 3). The framework built here carries the rockgnaw (T-825) too.

## What to do

- The breach framework: a digger plans its route once (cheapest by dig time from the loiter tile toward the hearth), keeps it unless blocked, and digs through 03's terrain API. Never constructions, never deepsilver, never into a fluid it has seen. Owner's answer: built walls and floors stop diggers.
- Breakthrough sends the party back to `approach` through the tunnel (18's rule that only a broken door does changes).
- Sounding: any dwarf within 12 tiles hears digging, a miner within 24. The alert with direction, "near" and "close"; the map's dotted tunnel line; the panel's "Tunnel:" line.
- The `gloam_sapper`: soil only, about two hours a tile, may dig one level down under a moat cut only into soil.
- The script: gate in rock or a moat to rock, and a squad at a heard tunnel's mouth.
- Arenas: a sapper against a soil gate and a rock gate, with and without a squad at the mouth.

## How to work it

- The design is [Siege Breakers](../../reports/designs/2026-11-28-siege-breakers.html), revision 3, signed off by the owner on 2026-11-28: "treat it as guidelines, not a strict spec (change things as it makes sense during implementation)". Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (18 threats, 19 defence, 14 doors, `creatures.md`, `threat-schedules.md`, strings) as usual.
- Keep each role a content row with a first year per peril and a renown floor, so it can be turned off alone (design § 4). Pacing rows for this phase's role go in now; the schedule preview row comes in T-827.
- The three-year script must answer the breaker as a player would (design § 6), or the sweep measures neglect, not the rule.
- Measure as T-819 says: a sweep paired with a base sweep at the same commit (`npm run sweep:compare`), the defence check and the instrument. Breakers add danger by design. A cost of 2 noises or more needs the owner's decision, so report the figures, the largest movers traced, and what the script does against the role.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).
