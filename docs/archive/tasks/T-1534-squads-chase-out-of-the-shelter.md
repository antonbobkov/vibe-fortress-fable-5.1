# T-1534 — Under Hearth, squads on "pursue" still walk out one by one to meet a horde

**Closed:** 2026-12-23, in 3da7b8b2c.

**Source:** play-test 34, 2026-12-23 · **Size:** S · **Needs:** the pick in "What to do" · **Status:** done · **Severity:** moderate

## What was seen

One save, Whitefield, peril 4, Autumn 20 of Year 1: 18 dwarves, 5 of them soldiers. "A horde of Gloam raiders has been seen at the northern edge. They will come tomorrow." It was 25 strong. The front door is on Lock on alert. Four ways to play the same days, from the warning to the raid's end:

| Orders | Dead of 18 | Soldiers dead of 5 |
|---|---|---|
| Calm, nothing done | 17 by the second afternoon of the raid | 5 |
| Hearth on the warning | 4 | 3 |
| Hearth, both squads given a station inside the door | 3 | 2 |
| Hearth, stations, and the stance on hold | 1 | 1 |

The soldiers went out after five bandits who came first, 20 to 40 tiles from the door, and met the horde alone. A new squad is on `pursue`, and a station does not keep such a soldier near it. The Military panel says "Stance [i] pursue: chase foes" in its last row; nothing joins it to the alert.

## What to do

Pick one:

- **A. Say it.** Under Hearth, with a squad on `pursue`, the Military panel's alert line adds "The Hearthguard still chases foes outside: [i] holds them at their post." No change to the simulation. Recommended first.
- **B. Rule it.** Under Hearth a `pursue` soldier with a station takes no quarry more than so many tiles from it. Fewer deaths, and a sweep.

Spec: [16](../../02-systems/16-combat.md) § Squads (stance, station) and `ui-screens/panels.md` § Military.

## Decision

A: the Military panel says it, under the alert's own line and in the alert colour, and names every squad on `pursue`. The raid's warning has no line for the military, so it is said only there.
