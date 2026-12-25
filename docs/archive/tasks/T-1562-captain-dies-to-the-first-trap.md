# T-1562 — A raid's captain walks in front, dies under the first stone-fall trap, and the raid goes home

**Closed:** 2026-12-24.

**Source:** [play-test 36](../../../reports/audits/2026-12-24-playtest-36.md) · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open (decide)

## What was seen

Three raids of 17, 27 and 29 at peril 4 came at a gateway with stone-fall traps (four by the third raid). Each time the captain led, the first trap killed him, and the raid broke within the hour. 27 of the 29 fled and no dwarf was hurt. (A fourth, in Year 3, came by a tunnel with no trap in it, and it took a soldier to kill him.) It is very funny. It also makes a cliff: a few traps beat every raid, and then the first siege, with three captains among 58, went through the same open gate and killed the hall.

## What to decide

- **Keep**: a hall that builds traps should win with them, and the scene is the best joke of the fort.
- **Soften**: a captain walks third or fourth in the file, so that the first stone takes a warrior. Or a raid that has once lost a captain to a trap here sends someone ahead ("They have heard about your gateway").
- The second keeps the joke once and then answers it. That is my pick.

## How to reproduce

Any hall with stone-fall traps in its only gateway, gate open, squads behind it, at peril 3 or more.

## Decision

- The coordinator's pick: the first time stays; after it the people has heard. 18 held no memory of traps by a people to join (only morale, which a trap shakes for the party it hits), so `heardOfTraps` is the one memory.
- Killed by a trap or caged in one counts; downed by one and finished by a dwarf does not. It is for good, and told only by the parties warned of after it.
- Measured on a passage with one stone-fall trap and four dwarves behind it: the captain was first on the trap in 8 of 8 raids before, and a warrior in 8 of 8 that had heard.
- **Corrected the same day** ([what the raid changes cost](../../../reports/audits/2026-12-24-raid-cost.md)): against a raid of 24 that had heard, four traps were worth nothing. Each trap of the hall now costs such a party `MORALE_TRAP_HEARD` (11) morale, once: 91% of the arena's halls lost became 34%.
