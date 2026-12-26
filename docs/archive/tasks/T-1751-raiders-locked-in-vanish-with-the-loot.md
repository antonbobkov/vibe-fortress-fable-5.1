# T-1751 — Raiders who are locked in stand still for two days and vanish with the loot

**Closed:** 2026-12-26.

**Source:** [the things and monsters review](../../../reports/audits/2026-12-26-things-and-monsters-review.md) · **Kind:** idea · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

A party that has turned home and has no way to any edge of the map stands where it is. After `RETREAT_GIVE_UP_DAYS` (2) every member awake is taken off the map, and what they carry is gone with them (18 § Party AI, Retreat). A siege of the five years' halls did this from inside a closed room: 29 raiders, 34 things.

That one came over a wall by a ladder and is mended: they go back over the wall. It is left for whoever came in by a door that was shut behind him: a lock picked and turned again, a gate dropped by a lever, a tunnel walled up. A player who has caught a raiding party on purpose sees them go through the wall with his goods.

## What to do (own pick)

1. Turned home and shut in, the breakers work at the way out as they worked at the way in: trollkin at the nearest locked door, the picklock at its lock, the ram at the gate.
2. With no breaker left, they are cornered: they fight whoever comes, and after the two days they give up. They lay down what they carry and leave without it, or wait to be let out for a ransom.

The second is the better story: a trap that catches a whole siege is worth an evening's work.

## Done when

No raider leaves the map with loot from a place that has no way out.

## What was done (2026-12-26)

18 § Party AI, Shut in (`src/systems/threats/shut-in.ts`). Shut in by what the hall has built, a party on its way home breaks out with what it has, or stands at bay, offers after two days without food to lay down what it took and its arms, and is let go, yields one by one, rushes the door or starves; none is removed. Where only rock or water shuts it in, the two days hold and the loot stays there.

Chosen otherwise than the task had it:

- A yes opens nothing by itself. The player opens the way, within a day, and it can be refused by leaving it shut: they do not believe a second yes.
- Raiders and hall have a truce after a yes, and one blow by a dwarf ends it.
- To open the way with no word given lets them run with the loot, as it always did.
- The last rush is for doors only. Behind a wall or a raised bridge they starve.
- They eat the hall's food if they are shut in with it, for three days at most.

- With the raids of T-1738: a party that came to call somebody out is like any other once it is on its way home and shut in; a captain who still waits for his answer does not bargain.

Played in a siege of 40 (play-test 52's `T4-day`, shut in under the Hearth alert, the outer door locked as they turned home): 26 caught between two stone doors with 87 goods, 22 left when they offered. A yes: 51 goods and 37 weapons and shields laid down, all home by the evening. A no: one a day into a cage, the rush on day 5, a stone door broken a day later. Behind an iron door all 22 starved on day 7. Going in on day 2, before hunger had weakened them, cost 28 of the hall, dwarves and beasts, for 5 goblins; on day 4, 12 for 4 (one try each).

Left out: what a sapper, a rockgnaw and a powder crew could do to get out.
