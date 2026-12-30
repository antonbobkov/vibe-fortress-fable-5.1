# Faults in the rest of the code: trade, animals, magic, farms, water and moods

**Date:** 2026-12-29 · **Branch:** t-hunt-rest · **Base:** t-batch-next 59a3f3b99 · **Read:** what the three other hunts of the day (the [halls](2026-12-29-faults-halls.md), the [fights](2026-12-29-faults-fights.md), the [look](2026-12-29-faults-look.md)) did not read closely.

## What was found and mended

Each has a test that fails without the mend. **Brought in** is by `git blame`: "older" is before 12-21. None of the six comes from the week of light testing.

| # | What a player saw | How bad | Mended | Brought in |
|---|---|---|---|---|
| 1 | A gate locked while a caravan was on its way to the depot: its goods lay in the depot and its merchants stood outside the wall, no trade opened for the whole visit, and nothing was said | medium | It waits outside, and the log and the Civilizations panel say that it is shut out; when the way is opened it comes in ([test](../../test/unit/trade/shut-out.test.ts)) | older (2026-11-10) |
| 2 | Milking, shearing, slaughter and training were tied for good to the first workshop of their kind. With that one walled off, or taken apart and built elsewhere, the animal was never served again | medium | It is led to one it can walk to, and the job follows to a new one ([test](../../test/unit/animals/led-to-a-workshop.test.ts)) | older (2026-09-22) |
| 3 | Water that froze and was then roofed over stayed ice for good, summer and all. Play-test 54 had such a tile for more than a year | small | It thaws with the rest, in old saves too ([test](../../test/unit/fluids/freeze.test.ts)) | older (2026-09-19) |
| 4 | A cat marked for the butcher could still become a dwarf's pet as the season turned, and was slaughtered all the same, to its owner's grief | small | It adopts nobody ([test](../../test/unit/animals/a-marked-cat.test.ts)) | older (2026-09-22) |
| 5 | A hungry wolf that saw a hen across a chasm stood and stared. Struck again and again, it never bit back, for a hunting animal keeps its quarry | small | It hunts only what it can walk to ([test](../../test/unit/animals/quarry-across-a-gap.test.ts)) | older (2026-09-25; the rule of keeping the quarry 2026-11-09) |
| 6 | A cavern's shrubs stand on grass. A cave ox that ate there never used the grass up, so one tile fed the herd for good; and the shrub was never ripe, for its ripening began anew at each bite. In play-test 59 two oxen did this to one cavewheat patch 34 times in four days | small | The grass is eaten once, and the shrub ripens ([test](../../test/unit/animals/grass-under-a-shrub.test.ts)) | older (2026-11-14) |

## Found and filed

Both change what every hall does, so they want a measurement before they are mended.

- [T-1867-cut-off-work-stays-open](../../docs/archive/tasks/T-1867-cut-off-work-stays-open.md): work whose way is cut off after it was ordered stays "open" for good, up to 550 days in play-test 63, and is never listed as stuck.
- [T-1868-animals-gone-on-the-spot](../../docs/archive/tasks/T-1868-animals-gone-on-the-spot.md): a frightened animal near the map's edge, with no way to it, is gone where it stands: 11 of 16 that left in six saves.

## What changes a whole hall

Nothing here was measured over years: the measuring places were taken.

- **6 may touch every hall**, for every map looked at has 370 to 590 such cavern shrubs, and cave oxen graze there. It wants a look in the long halls: tame grazers kept in a cavern have less to eat than before, since the grass under a shrub does not grow again while the shrub stands.
- **1** touches a hall that shuts its way while a caravan is on the road; **2** one with two workshops of a kind, or one that was moved; **3** one with ice under a roof; **4** one with a cat marked as a season turns; **5** one where a predator sees prey it cannot come to.

## How it was looked for

- Reading, each rule in `docs/` beside its code, in the order of what would hurt a player most: trade, animals, water and ice, magic, moods, farms, weather, those abroad.
- The saves of the play-tests, read only: 398 scanned for jobs open for months, things left in odd places and lists that only grow; 26 to 28 of them asked about shrubs, and about wild animals against their caps; 15 played four days while everything that happened again and again to one thing was counted (this found 6).
- Eight old halls (Years 4 to 11) played two days beside a load of themselves: every one came out the same, and no new breach of the invariants came up.

## Read and found sound

- **Trade:** the road, the depot, prices, what a caravan brings, requests and misread orders, old saves with guests.
- **Magic:** all twelve files: runes, casting, draughts, enchanting, summons, the raised.
- **Farms and plants; weather; fishing and butchery.**
- **Water and lava:** flow, falls, freezing, outbreaks; fire, melting and smoke.
- **Moods:** thoughts, sulks, standing, inspiration, the Thane's wishes, midwinter and the harvest evening.
- **Animals:** taming, herds, passage, hives, products, foraging, nests, fliers, dams, vermin, sentries, the wild brain.
- **Arrivals, those abroad, rot, compost and cellars.** A bird's hoard in its tree is not brought down by today's mend for things caught over a tree.

## Suspected and dropped

- Caged wild animals count toward the cap of their kind: in 28 saves never more than one was caged, and no cap was near full for it.
- An old wide hall leaves wild animals no edge to come by: the fewest edge tiles left were 121.
- Part of a stack of food is fresh again when it is taken from the stack. True, but in three days each of three halls it was 63 units, 46 of them single meals taken to be eaten.
- Raiders camped in the open at -36 °C take a light frost wound every few hours: as documented.
- Also: goods of a lost caravan left in the depot; a dam's young while she is abroad; mud that never dries; immigrant children's parents.

## Seen, and not proven

- An inspired work begun by a dwarf who then goes abroad or is maimed keeps its bench.
- An `attune` or `give_draught` job may wait for a dwarf who is abroad.
- A raid that never ends would hold a caravan on the road with it.
- `calmDue` of magic is not saved.
- A lake frozen through comes back at the thaw with all its fish.
- Taking the slaughter mark off an animal does not give it its pasture back.
- A dwarf's list of ties keeps dead pets and spouses.

## Not reached

- Bestiary, the pale hart and lost nerve in `animals/`; `lingering`, `mourning` and `activities` in `dwarves/` (the halls' hunt read the first two); the first builds of `items/` beside rot, breakage and cellars; about a quarter of `thoughts.ts`.
- **No paired measurement of whole halls**, as said above.
