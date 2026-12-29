# T-1836 — Soldiers and goblins crowd on one tile of the stair

**Source:** the soldiers' comparison of 2026-12-27 (the ten five-year halls of the week's sweep) · **Kind:** balance · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Of some 30 soldiers who died over ten five-year halls, 12 to 17 died in goblin ambushes on the gatehouse stair. In hall p1-1 (day 513) five soldiers stood at the stair's foot, went up, and fought nine goblins from one tile of the stair for 600 ticks; all five died. In p1-4 (day 214) five met six goblins the same way and two died.

## Cause

- A soldier with a kill order, a target or a post beyond a stair walks up it, whoever comes down. Both sides then stand on one tile: more than two on a tile are slowed (22 § Crowding), all alike, and four of each side strike (16, The front of a tile). The better fighters and the landing's room count for nothing.
- The front of a tile (T-1630) is not the cause; see Checked.

## Decision

- Soldiers of a squad on `pursue` who are on their way over a stair that foes are on stop at its end on their own side, spread round it, and fight there what steps off it (16 § Squads, The end of a stair; `combat/stair-end.ts`).
- A kill order and a post stand: the squad only waits with them, `STAIR_WAIT_TICKS` at most with nobody coming off the stair. In the halls the soldiers go up because of a kill order, so a rule that left such an order out would mend nothing.
- They go up at once for one of the hall who is fought up there, unless the foes on the stair are plainly too many.
- An open doorway counts as a place beside the stair: the four tiles round the halls' gatehouse stair are all doorways.
- Foes have no such rule. A squad on `hold` goes nowhere anyway, and our own raids abroad keep their own conduct.
- Left out: a wounded soldier does not step back for a fresh one. The squad's rules on the wounded stand as they are.

## Checked

RESULTS
