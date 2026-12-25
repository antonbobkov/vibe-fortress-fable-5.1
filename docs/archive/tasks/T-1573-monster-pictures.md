# T-1573 — Pictures of the new animals and great beasts in graphical mode

**Closed:** 2026-12-24.

**Source:** owner, 2026-12-24: implement [more monsters, detailed](../../../reports/designs/2026-12-24-more-monsters-detailed.html) · **Size:** M · **Needs:** T-1566, T-1567 · **Status:** done

Part of [T-1564](../../work/T-1564-more-monsters.md); the design page holds the detail, and its section numbers are used here.

## What to do

Thirty pictures (§ 11), in the manner T-1567 picks. Each creature has its fallback until then, so nothing waits for this.

## Done when

Every new creature has a picture of its own.

## Outcome

2026-12-24. Every picture is drawn, and the map shows the great beasts, the nests and the vermin by the picks of [T-1567](T-1567-monster-mockups.md), items 4 to 8, in both modes.

- **Pictures:** the 22 animals, the eight great beasts (the hill giant with his meal sitting down), `item:giant_knuckle`, and the things: `building:beaver_dam`, `building:troll_statue`, `building:troll_boulders`, `mark:nest`, `mark:eyes`, `mark:above`.
- **On the map:** the wide ring and white on red; the meal and the sleep; the red mark from below; two eyes of a hidden great beast; the nest; rats beside the goods, in `pebble_gray`; their words in the hover line and Look. 23 § Compositor and § Graphical mode, 18 § Great beasts, 08 § Habits and 24 § Input model say how.
- **The eyes** come from 18's `threats.hiddenEyes()` (`src/systems/threats/hidden-eyes.ts`): only species of the `greatBeasts` table, hidden, standing still, near. No other hidden foe shows them. No beast on the map hides yet, so nothing shows until the black hound does.

What a later task must do:

- **A creature, a building or a statue:** add its row with the same id; the atlas finds the picture by its key. A picture without a row is packed and never asked for. A row whose plan is `humanoid` but whose picture is in `creatures-monsters.ts` (`dawn_troll`, `old_root`) needs `t-951` to look for it there.
- **A great beast:** its row in `greatBeasts` gives it the ring, the letter, the mark from below and, hidden, the eyes. `Hostile.behaviorState` `eat`, `sit` and `asleep` give the poses.

Decided here:

- A nest shows from the first theft until its tree is felled. The pick had it wait until the magpie is seen to steal or a dwarf comes within 8 tiles; that needs a memory of its own in 08, and the log already tells of the theft.
- One rat stands for all of them in glyphs on a tile with goods: with turns of their own, two could miss every beat and never show.
- The eyes' blink in glyphs is one frame of the map's clock (half a second), not a fifth of a second.

Atlas: six pages, one more than before; building it takes about a sixth longer in Node, and the browser's time is not measured. Sweep: skipped (light-testing week).
