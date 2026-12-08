# T-940 — Items, piles, corpses and containers on the graphical map

**Closed:** 2026-12-08, in 8c55b290.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-935 · **Status:** open

Phase 3. Owns `layers/items.ts`; parallel with the other layer tasks.

## Why

What lies on the floor, by 23 step 5's choice of the top item ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › Items).

## What to do

- `layers/items.ts`: the scene's top item by `item:<id>` and its chain, its material tint or its row's own colour, the pile for a stack of more than one, the small heap behind it for several items, a corpse as its species' fallen frame, a skeleton by body plan, a body part, a rotten tint with flies, a container's picture for what it holds.
- The generic heap (`item:generic`) and the generic pile (`pile:generic`) in `render/sprites/art/items-base.ts`; the category pictures (`item-cat:`) are the item art batches'.

## Files

Owns: `src/render/iso/layers/items.ts`, `src/render/sprites/art/items-base.ts`.

## Spec

Written: 23 › Items.

## Tests

Unit: a corpse beats a sword on the same tile (the scene's rule, drawn); a stack draws its pile; a named-colour row (soap) is drawn in its colour and a granite block in granite's. Golden `iso-stockpiles` (the reference fortress's stockpiles).

## Gates

lint, typecheck, docs:check; the unit test and the golden; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **Scope.** The orchestrator narrowed the task to `layers/items.ts` and its tests. `render/sprites/art/items-base.ts`, which this file also owns, is written too: it is a new file no other task touches (the painter loads every art module itself), and without it a stack of a row with no pile of its own (soap, draughts, gems: 48 of the 82 stackable rows) and the heap of a tile with several items would have nothing to draw. It defines only `item:generic` and `pile:generic`.
- **Items are moving pictures.** An item is lifted, dropped, stored or taken out with no event that names its tile (13 notifies its own listeners, not the event bus), so a cached static layer would keep drawing a hauled item until something else marked its chunk. The layer draws in the moving pass only, every frame, after the level's cached layers; its static pass draws nothing and it registers no dirty rule. Consequences: an item on a building's tile (a workshop's products, a table's mug) is drawn over the building's picture, as the glyph map draws step 5 over step 4; the solid blocks, buildings and trees in front of an item's tile cover it as they cover a creature. Measured below; caching them is [T-1005](../../work/T-1005-iso-items-cached.md).
- **What is on top** is the scene's (`SceneLayers.items`, step 5: corpses first, then value, ties to the lowest id); the layer draws its record and nothing else decides.
- **The picture** is `item:<id>` through its chain (row, category, `item:generic`, glyph), at facing 0 at every turn (an item has no facing), on its tile's top centre, lit by the tile's light steps. A row that names a colour (`fg` not `material`) draws in it, else the material's colour tints the greys.
- **Piles.** A stack (the top item's units above 1, of a row whose `stack` is above 1) draws `pile:<id>` when that has art (the 28 goods piles), else the row sprite's `pile` state when it has one (the six gear stackables), else `pile:generic`. The pile is tinted by the row's colour where it names one, else the material's, passed explicitly, since a `pile:` key carries no row colour yet (T-984 gives it one and the chain).
- **Containers.** A row of category `container/…` with a `containerClass` (barrel, bag, basket, bin, bucket, pot) draws its `full` state while 13's container record holds anything, else `idle` (open and empty). The contents are not on the tile (13 unplaces what it puts in a container), so a stored barrel is one item and has no heap. A top item that lies in a container (none can today; the scene says so) is drawn as its container.
- **The heap.** More than one item on the tile adds `item:generic` in `gray`, 5 px right and 4 px up of the top item (behind it on the screen), drawn first.
- **The dead.** A corpse with its `Corpse` record is its species' `creature:<id>` in `lying` (its own colours, as the creatures layer draws one) over a blood stain (`fx:blood/<n>` by the tile hash); a dead dwarf (`dwarfName` set) is drawn as the creatures layer draws a fallen one: body, clothes, the worn gear of `wornItems` in their materials' colours, beard and hair, helm, held gear, all `lying`, its looks from `appearanceOf(name)`. A skeleton (the `skeleton` row with its `Corpse` record) is `skeleton:<body plan>` (T-955's bones). Without a `Corpse` record, either is its row's own picture in its row's colour. A body part (`refuse/part`; no row is one yet) is its row's picture forced to `corpse_red`. A rotten item is the `rotten` row's picture in `rot_green`, whose two frames of flies run on the animation clock (the first frame with Reduced motion).
- **A charge** packed on a face stays the buildings layer's.
- **The generic pictures.** `item:generic` is three small lumps and `pile:generic` a mound of five, squashed domes shaded in five material greys from the upper left, with the item art's outline; 34 px frames as the item batches'.
- **The golden** is `iso/items-stockpile` (`test/golden/iso/items-stockpile.test.ts`), not an `iso-*.json` of the shared loop, which has no way to set things down: the reference fortress's stockpile at (41…45, 75…79) at turns 0 and 1, and a showcase set down on the played fixture's surface at (61, 68, 27): a sword alone and under a wolf's corpse, a wolf skeleton, a dead dwarf in an iron helm, a rotten heap; piles of granite blocks, arrows, soap and cut emeralds beside one soap; barrels empty and full, a full bag and bin, and a tile of three things with the heap; turns 0 and 1, zoom 3.
- **Spec edits made at merge** by the orchestrator (the run edited no shared spec; 23 now says):
  - › Draw order, second bullet: "Static pictures (terrain, buildings, trees, saplings and shrubs, ground overlays) are drawn first for the level, and the moving ones (items, crops, creatures, projectiles, effects, animated fluids and fires) after them in the same order; a moving picture is then covered again by …". Add: "Items are moving pictures because they are lifted and dropped with no event: an item on a building's tile is drawn over the building."
  - › Items, first bullet, after "A stackable item of more than one unit is drawn as its pile": "(its row's pile picture, else its sprite's pile state, else the generic pile, in the item's colour)"; after "several items on a tile add a small heap behind the top one": "(the generic heap in `gray`)".
  - › Items, second bullet: "A corpse is its species' fallen picture over a blood stain (a dwarf's in its looks and the gear it wore), a skeleton its body plan's bones, a body part a small red lump; a rotten item is tinted `rot_green` with flies, which move on the animation clock. Items inside a building's container show as the container."
  - › Performance, first bullet: the static pictures of a chunk's layer no longer include items.
- **Cost, measured** (the frame's draw list built 60 times, the median of the last 40, Node, this machine): the reference fortress at 1920 × 1080, zoom 3, centred on (48, 77, 27), items on most of its tiles: 17 to 21 ms with the layer, 5.5 to 6 ms on its base. The played fixture at its wagon: 2.3 ms against 1.8 to 2.0. The profile puts most of the difference in the scene's step 5 per tile (`itemsIn`), the rest in the extra moving ops and their occluders; the layer itself caches each row's look and each still frame per atlas. Caching items in the static layers needs a render-dirty signal from 13: [T-1005](../../work/T-1005-iso-items-cached.md).
- **Goldens moved by the layer:** `iso-surface`, `iso/creatures-raid` and `iso/buildings` now show the items lying in their views (re-recorded with `npm run golden:update`); `iso-halls`, `iso/plants-woods` and the `gui-*` goldens did not move; nothing under `test/golden/render/` moved.
- **What the screenshots showed** (`scratchpad/gfx/t940/`): the played fixture after 20,000 ticks: its stockpile by the wagon with full bags of cloth, empty barrels, folded empty bags and logs; the workshops with their goods (a log pile across the carpenter's floor, blocks, a stone block on the mason's); the wild animals killed by the wagon lying on their blood, and a hillfolk's body in the field. The reference fortress's stockpile at turns 0 and 1, every tile holding a barrel, a block, stones or a log with the heap behind. The showcase at zoom 4. Nothing turned with the camera; the stacked items read as piles.
- **Gates run.** lint, typecheck, content:check, strings:check, interface:check, docs:check; `npx vitest run test/unit/render test/golden/iso` (289 passed); CI `ci.yml` run 48104684007 on `t940-iso-items` green: checks, four unit shards (every golden, `test/golden/render/` unchanged), e2e 50 passed. Nothing under `src/core`, `src/systems` or `src/content` changes.
