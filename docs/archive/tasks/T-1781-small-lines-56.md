# T-1781 — Nine small lines from two ordinary years

**Closed:** 2026-12-26.

**Source:** [play-test 56](../../../reports/audits/2026-12-26-playtest-56.md), finding 10 · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen, and the pick

Saves are in `out/t-playtest-56-saves/`, outside the repository.

## What to do

1. **"Raiders are at the gate."** after a single thief who left with nothing, in a land where no raid can come. It made Lida miserable for two days. The thought is `raid_arrived`, for every `RaidArrived` (`src/content/thoughts.json`); a thief's party sends one too. Not for a thief.
2. **Studies take the dearest bar.** Eight bought bronze bars went into trials while seven of lead lay beside them ("A trial uses 1 bar"). A trial takes the cheapest that fits, and the page names it: "uses 1 lead bar".
3. **`[p]` on an order counts away from the front:** 5, 6, 7, 8, 9 and then 1. Let it go 5, 4, 3, 2, 1 and then 9, or write "9 (last)".
4. **"Saw another valley. Ours is better."**, a pleasure of +4, for those who carried Embla Deepdelve home. Not when somebody of the party died.
5. **"Thora carries no ammunition … none in a stockpile"** while the top bar says Ammo 221. Those are arrows and she shoots bolts. Name what is missing: "no bolts".
6. **"31 dwarves (1 children)"** in Units: "1 child".
7. **The log has no place in "All panels".** `[a]` opens it; only the keys page says so.
8. **A pasture says "Grass for 101 days"** in late summer, and on Winter 2 it was bare and three animals starved. The words "none regrows in winter" exist (`ui.zone.pasture.lasts_winter`); say them from the middle of summer on, with the days to winter if they are fewer.
9. **A bought animal starves in its crate at the depot** two days after the trade. The alert is good. Better: hands with animal care let it out by themselves when a pasture has room.

## Done when

Each line reads as above, and each has a test where one like it has.
