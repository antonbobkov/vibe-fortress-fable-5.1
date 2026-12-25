# T-1597 — One archer takes every arrow, and the squad counts as armed

**Closed:** 2026-12-24.

**Source:** [play-test 39](../../../reports/audits/2026-12-24-playtest-39.md), finding 2 · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I bought six bows and 50 arrows, and made a squad of four. Military said "Armed 4 of 4". I sent them to kill four wolves. One of them had all 50 arrows, the other three had none. The three beat the wolves with their bows ("Vigga hits a wolf: 6 blunt"), and Gloin was bitten to death in four hours. The first I knew of it was the word "blunt" in the log.

Later one archer who had 17 arrows took the next 20 as well.

## Why

- `combat/equipment.ts`, the ammunition claim: a soldier wants `SOLDIER_AMMO` (25) and claims whole stacks until it has them. A caravan's arrows come as one stack of 50. The same file's `claimVials` and `claimDraughts` split a stack that is too large, and the comment there calls that "the ammunition logic".
- `armedLines` in `ui/panels/military.ts` counts a launcher in hand as armed, whether there is anything to shoot or not.

## How to reproduce

Load `A12-wolves` in `out/t-playtest-39-saves/` (Winter 20) and look at the four archers: Ragnvald carries 50 arrows, the others none. Military says "Armed 4 of 4". `A13-gloin-dead` is the end of it.

## What to do

- Split a stack that is larger than what the soldier lacks, as for vials.
- When there is less than enough for all, share it: each archer of the squad some, before one has 25.
- Military says who has nothing to shoot ("no arrows: Vigga, Gloin, Magnhild"), in the alert colour, and where arrows are made. Also in the kill order's line.
- See at the same time whether an archer who brings a crossbow and bolts should be handed a bow for which there are no arrows. Revna was.

## Done when

Four archers and one stack of 50 arrows go out with 12 or 13 each, and a squad with bows and no arrows does not read as armed. Tests for both.

## Decision

- The squad shares, not the single archer: free arrows go one at a time to whoever has least, up to 25 each, and stacks are split. One who holds nearly all hands on, so older saves are put right too. Hands-on stops at half an even share, so nothing goes back and forth.
- An archer who has nothing left looks each hour, besides the usual looks.
- A launcher with something to shoot comes before one without, past the squad's chosen class. So Revna keeps her crossbow and 17 bolts until there are arrows.
- Nothing to shoot is not armed. A kill order leaves such an archer at home when it calls the squad from work; a squad already on duty goes whole, and the panel names them.
- Hauling: the hand-over is a claim, as all of a soldier's kit is, so nobody walks for it. Like arrows are joined; arrows of different woods and bones stay apart.

Replay of `A12-wolves`: 50, 0, 0, 0 arrows before; 13, 13, 12, 12 after. Raid arena (`t842_army_arena`, 12 iron soldiers and 4 marksdwarves): with 40 bolts each at the slits every outcome is the same as before (6 raids each at two sizes). With one stack of 50 for the four, 16 raids each: soldiers lost in the raid of 27 went from 7.7 to 6.8, within the noise; in the raid of 22 from 1.0 to 1.4, with more blows taken in 14 of 16. The old code gives that same 1.4 when each of the four is handed a quarter of the bolts, so it comes of four armed marksdwarves standing where they have no shot, not of the sharing. Why that costs the soldiers was not looked into.
