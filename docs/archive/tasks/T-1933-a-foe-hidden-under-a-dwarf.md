# T-1933 — With Reduced motion a foe on a dwarf's tile is never seen

**Closed:** 2027-01-01.

**Source:** [play-test 74](../../../reports/audits/2027-01-01-playtest-74.md) · **Kind:** small fault of the ASCII map · **Severity:** low · **Size:** S · **Needs:** the owner's word, as it changes the look · **Status:** done

## What happened

Creatures on one tile take turns, one a second. With Reduced motion only the topmost is drawn, and a dwarf stands above a foe (23 § Compositor, step 6). In the ambush of Autumn 3 a goblin stood in the gate under a fleeing dwarf, and the map showed no goblin there.

## Proposal

With Reduced motion the topmost is a foe at large, if one is on the tile; else as now. Without Reduced motion nothing changes.

## Done when

A test draws a dwarf and a raider on one tile with Reduced motion and finds the raider's sign; 23 says so.

## What was done (1 January 2027)

With Reduced motion a foe in no cage that the map shows is drawn above whoever else is on its tile (23 § Compositor, step 6). Without Reduced motion nothing changes. Graphics mode draws everybody on a tile side by side, and is left as it was. Seen in the browser at 1920 × 1080 in both modes. Test: `test/unit/render/creatures.test.ts`, which fails without the change.
