# T-826 — Siege breakers P5: the Gloam powder crew

**Source:** [Siege Breakers design](../../reports/designs/2026-11-28-siege-breakers.html), signed off by the owner on 2026-11-28 · **Size:** L · **Needs:** T-825, T-829 · **Status:** open

## Why

The owner's second request: "Gloam would come and start constructing/wiring a charge. When done it takes out 3x3x3 area (or larger). Occasionally can detonate early for a weaker explosion and take out some gloams."

## What to do

- The companion design, [Deep Powder and Sealed Vaults](../../reports/designs/2026-11-28-deep-powder-and-vaults.html), was signed off on 2026-11-28. Its P1 ([T-829](../archive/tasks/T-829-powder-blast-core.md)) builds the blast core that this phase uses; build on it, do not build a second blast.
- Then: the crew (blaster and porter with a keg), choosing the face, packing, the fuse, the blast, misfires, drowned kegs, the keg as loot, the lines and the panel (design § 2a). Owner's answers: no cutting a lit fuse in v1; charges 3×3×3 and 5×5×3.
- The script posts archers on the gate's fortifications once a crew is announced.
- Arenas: an announced crew against archers on a fortification, against a moat, against a wet face.

## How to work it

- The design is [Siege Breakers](../../reports/designs/2026-11-28-siege-breakers.html), revision 3, signed off by the owner on 2026-11-28: "treat it as guidelines, not a strict spec (change things as it makes sense during implementation)". Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (18 threats, 19 defence, 14 doors, `creatures.md`, `threat-schedules.md`, strings) as usual.
- Keep each role a content row with a first year per peril and a renown floor, so it can be turned off alone (design § 4). Pacing rows for this phase's role go in now; the schedule preview row comes in T-827.
- The three-year script must answer the breaker as a player would (design § 6), or the sweep measures neglect, not the rule.
- Measure as T-819 says: a sweep paired with a base sweep at the same commit (`npm run sweep:compare`), the defence check and the instrument. Breakers add danger by design. A cost of 2 noises or more needs the owner's decision, so report the figures, the largest movers traced, and what the script does against the role.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).
