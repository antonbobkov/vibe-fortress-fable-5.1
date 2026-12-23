# T-1486 — Unquiet dead C1: the revenant of the Old Battlefield

**Closed:** 2026-12-23, in 262bf00ff.

**Source:** [the unquiet dead, detailed](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#part-c1) · **Size:** M · **Needs:** T-1482, T-1485 · **Status:** open

## What to do

- Part C1, the rest.

The decisions that bind every part are in [T-1480](../../work/T-1480-the-unquiet-dead.md).

## Spec

The documents the design's section 8 names for this part ([by document](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#edits)). They are edited in place as plain specification.

## Done when

- Part C1's acceptance rows.

## Decision

- The rules are 18 § The revenant. He is his own small file (`threats/revenant.ts`) and no row of the risings table: he comes one night a year, by name, on one tile.
- He walks alone, as the restless dead do, and not as a party of one (the design's table says `party`: no); a party's morale, goal and end mean nothing for one man.
- He walks to the nearest dwarf himself (`prowl`): a target handed to him at his rising is let go at once by 16 when it is beyond `PERCEPTION_RADIUS` (14), and he would stand on his grave until dawn.
- The restless dead have that same fault: those that rise with nobody within 14 tiles stand there all night. It is written down in 18 and left alone, since mending it makes every Old Battlefield autumn harder: it wants a measurement (T-1495).
- `Item.name` is the bare name; the UI words "the skull of".
- His events carry `tile` and, where the skull is meant, `itemId`, so [Enter] goes to the place and [v] opens the skull. The design had a `skullTile`.
- His name is drawn from the men's list, since every line says "he".
- The word `own colour` on the two dead kinds' rows, and a colour in the `named` cell, rather than own colours for every foe: the Gloam and the Hollow-born stay red. The restless dead now draw in `undead_gray` on the glyph map, not red. In graphics both keep the foe's red ring.
- The "will rise next autumn" of his fall is left out when his skull is buried or gone by then.
- The Threats panel also says "tonight" through the autumn until he has risen.
- A sold skull is told when the caravan leaves (`CaravanDeparted`), which names whose it was; until then he still rises.
- Old kings' relic thoughts are for masterworks with a name only, so neither his skull nor his fine axe is taken for a king's.
- A species that leaves no corpse is not huntable by default (09): his row would have been on the hunters' list as the restless dead's is, for nothing, and moved every world's hash.
- 15 has no thought at his rising: he is one of the dead of that night, who have none.

The restless dead's three faults (T-1482's list):

- One caged at dawn falls on the cage's tile, bones and weapon, and the cage is free (`cageTile`, `freeCage` in `threats/risings.ts`).
- The dawn lays every `dawnbound` creature to rest in any season, so autumn's last night's dead fall at winter's first sunrise.
- A mindless creature never flees, with a party or without. Two rules sent it off: 18's flight to the edge (`ai.ts` § 3b) and 16's own blood rule in the combat loop, which drops the target.

`th_restless_columns`, md5 of its 53 hashes: `31cdb3110d3b0bff74bb8e0051523b55` at T-1482; `618605588f12a2219ce34ad0db0ad48f` with the wake (T-1484), from the 35th on; `56f7106d2f7c35bfd93e21ebac1a046f` now, from the 37th on (02:00 of the first night): the wounded dead of the first night no longer run for the edge, and at the dawn the caged one's bones and sword lie by a free cage. Without the trait's nights nothing moves: the 36 before are the same.

Sweep: skipped (light-testing week).
