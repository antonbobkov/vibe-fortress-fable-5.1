# T-NEW — Food and drink stockpiles want a barrel a tile by default

**Source:** the owner, 2026-12-16 ("By default food/drink stockpiles should want barrels equal to number of tiles") · **Size:** S · **Status:** done

## Change

- `src/systems/items/stockpiles.ts`: `defaultBarrels(filter, tiles)`. A filter whose categories are all under food or drink wants a barrel a tile; any other wants none. `syncTiles` (zone created or resized) moves a count equal to the old default to the new one.
- `src/systems/items/stockpile-commands.ts`: `SetStockpileFilter` does the same when the filter changes.
- Goods that may lie loose wait for a wanted barrel only while one is on its way (`waitsInVain`, in `findSlot` and in hauling's `slotFor`). Without this, a new Food stockpile in a fortress with no barrel left the wagon's food in the wagon: the pile wanted barrels nobody could bring, and the food waited for them for ever (T-676's loose hauls were gone). Drink, which never lies loose, still waits for a barrel, and goods for a wanted bag or bin wait as before.
- 13 § Stockpiles (Barrels by default) and 14 § Zones (the Food stockpile line).

## Presets checked

- **Food, Drink:** a barrel a tile. A mix of food and drink nodes counts too.
- **Everything:** none. It holds every other good, and a barrel on each tile would leave no room for them.
- **Farm goods, Seeds:** none; nothing in them goes in a barrel.
- The food tree also holds goods that go in bags or bins (flour, salt, tallow, beeswax). With every tile wanting a barrel they find no tile there, and need their own stockpile or fewer barrels.

## Tests

- `test/unit/items/owner-barrels-default.test.ts`:
  - the presets and a mixed filter;
  - the count follows a resize (12 → 20 → 4 tiles);
  - a player-set 5 stays through a resize and a filter change;
  - with no barrel in the fortress a Food stockpile still takes loose food, and drink still waits.
- Expectations changed:
  - `zones`, `t553-making-do-kiln`, `t361-full-barrel`, `t677-stockpile-clears-foreign`: set `barrel 0` after their food or drink filter, to keep the case they test.
  - `t332-panels-fortress-core`: the Food pile shows 20 barrels wanted, and the embark's empty barrel is hauled first while the wagon's food waits for it.
  - `u07-zones`: `Space` ticks Food, giving 2 barrels, so `-` stands in for `+`.
  - `it_containers` (acceptance, a drink stockpile with 0 barrels wanted): sets barrels to 0 after the Drink filter, which now wants 16.
- World hashes in `test/golden` are unchanged: none of their scenarios sets a food or drink filter.

## Screenshots

`out/t-owner-1216-shots/barrels-food-before.png` and `barrels-food-after.png`: play-test 12's save, its 42-tile stockpile switched to the Food preset, glyph mode at 1920 × 1080. Barrels wanted 0 before, 42 after.

## Sweep

Paired sweep, base on master d4f8545c1 (49960080800) against this branch (see the hand-back for the run id and the result). The master base 49894442562 at 0635610e6 was not reused: master has merged sim changes since (T-1267/1271/1272 hunting and tundra, T-1268/1269/1262, T-1264).

## Decision

- **Resize:** the count follows the default while it equals the default for the old filter and tiles. Any other count is the player's and stays. Nothing records whether the player touched it, so a player who set exactly the default is followed too. That costs nothing, and no save field is needed.
- **Everything** is left out: barrels on every tile would crowd out all its other goods.
- **No barrel yet:** loose food is not held back waiting for barrels the fortress does not have. Food hauled loose before the barrels come stays loose (13's existing rule), and the barrels fill tiles as food is eaten.
- Bags and bins keep no default; flour and salt need a stockpile of their own (noted in 13).
