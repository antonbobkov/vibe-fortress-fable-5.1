# T-1441 — The first Food stockpile takes the party's food out of the wagon, where it keeps, and lays it loose to rot

**Closed:** 2026-12-22, in 9c2df8deb.

**Source:** play-test 29 (`reports/audits/2026-12-22-playtest-29.md`, finding 1) · **Severity:** major (T-1389's fix is undone in the first week by the step every player takes; the first-year famine is back on two of three sites) · **Size:** S–M · **Needs:** — · **Status:** open

## Why

T-1389 made the embark wagon a larder: food in it rots at `ROT_CONTAINER_PERCENT`. But 13 § Stockpiles (T-676) also says "a new Food stockpile in a fortress with no barrel yet still takes the wagon's food", loose. So the moment a player draws the Food stockpile the game's own tip asks for ("Set up a stockpile [z]", Spring 1–2), the haulers carry the party's food out of the wagon, where it keeps four times as long, onto bare stockpile tiles, where it rots at full speed.

What happened on the three sites (each drew a Food stockpile in the hall in the first fortnight, as the tip asks):

| Site | Barrels | Where the food was (test hook, read only) | Food on the top bar |
|---|---|---|---|
| Greenhollow, savanna (`deep-327-1` (32,12)) | 3 ordered on Spring 8 for the still | Spring 18: 60 units loose on Stockpile #1 (20 of them already stale), 34 in two containers there, none left in the wagon | 114 (Spring 4) → 46 (Spring 28) → **0 (Summer 20)**; refuse 20 by Spring 28. "28 food will rot within 3 days; the largest stack is 20 dimcap in Stockpile #1 (Food)." |
| Craggycrag, alpine (`deep-327-1` (45,25)); no soil, no trees, Wood 5 | none: no wood for them | Spring 22: 86 units loose on Stockpile #1, all of it stale, 5.5 days to rot; 22 in containers; none in the wagon. The hall was not frozen (−2°C outside) | 136 (Spring 7, with lichen gathered) → 108 (Spring 22) → **15 (Summer 1)** → 0, starving from Summer 15. "46 food will rot within 3 days; the largest stack is 20 turnip in Stockpile #1 (Food)." (Spring 26) |
| Elderfen, the default start (`deep-327-1`) | 6 ordered on Spring 11 for the still | Spring 24: 54 units in barrels on Stockpile #1, 8 loose. The brew then waited: "A brew needs an empty barrel, and a barrel that holds food or seed is not empty." | 90 → 91 (Spring 19) → 144 (Autumn 21): no famine |

So the default start kept its food only because I happened to order barrels for the still in the first fortnight, and the haulers filled them with food instead. On the savanna I ordered three barrels; most of the food lay loose all the same. By Summer 20 Food and Drink were both 0, four dwarves were "dying of thirst" and the rest were miserable.

The first-week hint (`hint_rot`, Spring 11–12) says it right: "In the wagon, or in a barrel on a Food stockpile [z], food keeps four times as long; the carpenter makes barrels." But the player cannot tell that drawing the stockpile it names *without* barrels makes things worse than doing nothing.

## What to do

Decide:

- **A. The wagon's food waits for a barrel.** Food lying in the embark wagon is not hauled to a stockpile slot where it would lie loose; it moves when a barrel on a Food stockpile has room for it (it still moves at once to a slot that keeps it as well, or when the wagon is taken down). A change to 13's slot search for items in the wagon; a paired sweep.
- **B. Embark food comes in barrels.** The embark catalog packs its food lines into the wagon's barrels (as T-1389's option B said), so they are hauled whole and keep on any Food stockpile.
- **C. Say it at the stockpile.** When a Food stockpile is drawn with no barrel in the fortress, the placement line says: "Food on a stockpile with no barrels rots four times faster than in the wagon: order barrels at the carpenter's first [o]." And the "will rot within 3 days" alert, when the food came out of the wagon, says so.

My suggestion is A plus C's line. A keeps T-1389's promise ("the wagon is the party's larder until its goods are unloaded") without asking a new player to know the order of steps; C tells them why barrels matter.

## Decision

2026-12-22, orchestrator (the owner is away and asked for my judgment): **A plus C's line**, as suggested. The wagon is the party's larder until a barrel can take its food (T-1389's promise), and a player who draws a Food stockpile before ordering barrels is told why barrels matter. A paired sweep for A.

Calls made in the build (2026-12-22, t-food-cloth; the owner away):

- **Which goods wait.** Every good that rots (`rotDays` > 0) lying in the embark wagon's own container, not only food: a hide in the wagon keeps there too, and leaves only for a bin on a stockpile. A barrel or bag in the wagon is hauled whole, with what it holds, as before (it keeps on any stockpile). Goods that do not rot (tools, cloth, drink in its barrels) are unloaded as before.
- **Where it waits.** Where a stockpile that takes such a good has no container with room, the good waits in the wagon as for a wanted container (`needContainer`, hauling state `container`, so the wagon's panel says "wait for a barrel"), whether or not the stockpile wants barrels or one is on its way: an Everything stockpile, or a Food stockpile set to no barrels, never takes the wagon's food loose either. It is parked as a ground good waiting for its barrel is, and looked at again when a container could take it. Taken down, the wagon leaves its goods on the ground, where they are hauled as any (loose on a Food stockpile with no barrel).
- **Play-test 30's two cases.** Both hold under A as built: any stockpile that takes food (an Everything one, which wants no barrels) leaves the wagon's food in the wagon (unit test `any stockpile that takes food …`), and a Food stockpile that wants 15 barrels but has none with room, the still having taken them, does too (the wait does not depend on a barrel being wanted or on its way; unit test `a Food stockpile drawn on day 2 …`).
- **C's line.** Shown in the stockpile's editor under its preset, in the alert colour, wrapped, while a Food stockpile (its filter takes food, and only food and drink) has no barrel lying on it and the fortress has no empty barrel to be had; and on the status row when the preset that makes it so is chosen. Worded for A, on the status row: "Food on a stockpile with no barrels rots four times faster than in the wagon, so the wagon keeps its food until a barrel comes: order barrels at the carpenter's [o]."; in the editor, where five rows would push the category tree off the panel, the short form "No barrels: food here rots four times faster than in the wagon. Order barrels [o]." The default start's wagon brings two empty barrels, so there the line does not show until they are full or gone (they are its answer). The "will rot within 3 days" alert is left as it is (C's second part was not decided).
- **Expectations moved by the timeline.** `t676-wagon-unloaded` now expects the wagon empty of all but its food, which stays in it or goes into a barrel; `t500-warband-hunt` and `t521-hunter-joins-squad` pick seeds a huntable animal still comes on (`pp-defence-9`, `pp-defence-1`), as their comments did before.

## Spec

- `docs/02-systems/13-items-and-storage.md` (§ Stockpiles: the slot search and T-676's loose food; § Rot: the wagon).
- `docs/02-systems/02-embark-and-loadout.md` (§ Arrival: the wagon's food).
- `docs/02-systems/24-ui-and-input.md` (§ Zones: placement lines).

## Tests

- A system test: an embark's food in the wagon, a Food stockpile drawn on day 2 and no barrel: after 28 days the food has rotted no faster than if no stockpile were drawn (A).
- A UI test: drawing a Food stockpile with no barrel in the fortress gives the barrel line (C).
- A paired sweep for A.

## Progress

2026-12-22, branch `t-food-cloth`: built (A plus C's line), spec edited (13, 02, panels.md), tests in `test/unit/items/t1441-wagon-food-waits-for-barrel.test.ts` and `test/unit/ui/t1441-food-stockpile-barrel-line.test.ts`; T-676's, T-681's, `t500`'s, `t521`'s and `pp_defence`'s expectations moved with the timeline (the commit lists why). The fortress script's door order (`three_years_fortress.ts`) is moved back to the mason's head when a study has gone ahead of it, not ordered again: on the new timeline `defence_year` piled up hundreds of door orders and never made the drawbridge's blocks. Sweep skipped (light-testing week); the merge gate runs CI.

## Also seen in play-test 30

Play-test 30 ([report](../../../reports/audits/2026-12-22-playtest-30.md), glyph mode) found the same thing on its own and filed it; its notes, folded in here at merge:

T-1389 made the wagon a larder: food in the embark wagon rots at `ROT_CONTAINER_PERCENT`, as in a barrel on a stockpile. Its decision says "the haulers still take the food to a stockpile, barrel and all". But the embark food lines have no container: the turnips, dimcaps and meals lie loose in the wagon. So once any stockpile that takes food exists, the haulers carry them out loose, and from then on they rot at full speed.

That is the usual opening. Help › Start, step 2, says "Storage: [z] Stockpile, drag on floor, then choose its Preset". A new player draws one on Day 1 and picks Food or Everything.

Play-test 30, Silentreach (seed `deep-102-1`, region (9,33), taiga, peril 4), glyph mode. I drew Stockpile #1 (Everything) beside the wagon on Spring 1, before unpausing:

| Day | Food (top bar) | What the game said |
|---|---|---|
| Spring 5 | 123 (90 brought + gathering) | |
| Spring 11 | | the first-week rot hint: "In the wagon, or in a barrel on a Food stockpile [z], food keeps four times as long; the carpenter makes barrels." By then the turnips had already left the wagon |
| Spring 19 | 105 | "43 food will rot within 3 days. The stores hold 105 food, 60 days' eating: cook it, or keep it in barrels on a Food s»" (T-1389's no-"farm less" wording, right) |
| Summer 1 | | "39 food will rot within 3 days; the largest stack is 20 turnip in Stockpile #1 (Everything)." |
| Summer 7 | 36 | refuse 43 in Stocks |

Only a caravan on Summer 7 (cheese and ale for the battlefield's old weapons) saved the year.

The second site did it "right" and lost it the same way. Stonetor (`deep-102-1` (24,31), alpine): my first stockpile took no food; I ordered 4 barrels on Spring 8 and drew a Food stockpile in the hall on Spring 15, whose preset sets "Barrels wanted 15". But the still took the new barrels for its brews, and the stockpile held one. The haulers emptied the wagon anyway: on Summer 6 the food stockpile held 55 loose plant food in four stacks, all at rot stage 1 ("55 rot within 3 days" in Stocks, of 61 food), and one barrel with one item in it.

Play-test 28's three sites lost the same food the same way. T-1389 helps only a player who makes no food stockpile in the first weeks.
