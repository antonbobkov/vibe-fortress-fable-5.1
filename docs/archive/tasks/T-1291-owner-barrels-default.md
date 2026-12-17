# T-1291 — Food and drink stockpiles want a barrel a tile by default

**Closed:** 2026-12-17, in aedc1818e.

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

Paired sweep of 2446a7f8 (run 49966676312) against master d4f8545c (run 49960080800), judged in run 49982730424. The master base 49894442562 at 0635610e6 was not reused: master has merged sim changes since then (T-1267/1271/1272 hunting and tundra, T-1268/1269/1262, T-1264).

- Sweep verdict: **pass**, no bound exceeded. Pooled living 1221.75 and deaths 92.25; no need deaths; 0.25 extinct.
- Paired verdict: **pass**. Deaths 118 → 92.25 (−25.75, −1.68 noises); living +2.5 (+0.06); deaths rose in 21 seed-shifts and fell in 31. Nothing reaches 1.5 noises.
- Worth a look: peril-0 living 501.75 → 494 (−7.75, ± 3.08). Peril 0 has few deaths either way, so the loss is in growth; it is not a verdict figure.
- One invariant finding failed its seed's job: `three-years-p4-5` at shift 0, a soldier on duty frozen two days at 34,16,31 with thirst 99. The base passed that seed-shift. This is the long tail of T-1151, T-1176, T-1205 and T-1224, which a moved timeline brings out. It is filed as `docs/work/T-1306-p4-5-soldier-frozen-on-duty.md` to trace.

## Decision

- **Resize:** the count follows the default while it equals the default for the old filter and tiles. Any other count is the player's and stays. Nothing records whether the player touched it, so a player who set exactly the default is followed too. That costs nothing, and no save field is needed.
- **Everything** is left out: barrels on every tile would crowd out all its other goods.
- **No barrel yet:** loose food is not held back waiting for barrels the fortress does not have. Food hauled loose before the barrels come stays loose (13's existing rule), and the barrels fill tiles as food is eaten.
- Bags and bins keep no default; flour and salt need a stockpile of their own (noted in 13).
