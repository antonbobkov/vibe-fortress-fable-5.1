# T-848 — A dwarf who likes a relic's kind is glad of it

**Closed:** 2026-12-01, in 4647ec06, 8896f909.

**Source:** [T-832](T-832-vault-kinds.md); design [Deep Powder and Sealed Vaults](../../../reports/designs/2026-11-28-deep-powder-and-vaults.html) § 5 · **Size:** M · **Needs:** — · **Status:** open

## Why

The design's king's tomb holds "a named relic … and a dwarf who likes its kind is glad". Dwarves have no likes in this game: 15 lists "values and preferences (a dwarf who loves oak)" as an extension point, and nothing else reads one. T-832 built the tomb, its named relic (`Item.name`) and its guardian, and left the gladness out.

## What to do

- Decide whether dwarves get likes (an item type or a material, drawn at birth from the dwarf's stream so no other draw moves), and if so a thought when a liked thing of masterwork quality comes into the fortress: the relic first.
- If likes are too much for one relic, a smaller rule: a fortress thought, "The old king's {relic} is ours now", for every dwarf when a tomb's relic is first stored in the fortress.
- Measure with a paired sweep and the instrument: a new draw at birth moves every timeline unless it is on its own stream.

## Decisions made in the work

- **Dwarves get likes** (the orchestrator's decision, 2026-12-01): one or two each, a material or an item type, drawn when the dwarf arrives (with the embark party or its wave of migrants) on a stream of its own, `10.likes`, so no other draw moves. Kept on `Personality.likes` (row indices of a new `likes` table in `personality-and-thoughts.md` § Likes, saved as ids). No new needs, no dislikes, no effect on work choice. A dwarf of an older save has none; one who arrives after the load draws them.
- **The likes table**: 12 materials (oak, yew, birch, gold, silver, copper, iron, steel, deepsilver, granite, marble, obsidian) and 12 item types (great axe, axe, warhammer, maul, short sword, pike, crossbow, crown, mug, figurine, ring, statue), equal weights; every relic kind and metal is in it. Two likes with `LIKES_TWO_PERMILLE` (500, 10's table).
- **Coming into the fortress** is made there (`MasterworkCreated` of an item) or first stored (a `haul_to_stockpile` job completed with the item in a stockpile). The item is remembered (`MoraleState.welcomed`), so nobody is glad of it twice; an item gone is forgotten at the next day.
- **Two thoughts, not one**: `glad_of_relic` (+6, 168 h, announced, naming the relic: "The old king's Grimsong is ours now. Just what I like.") and `glad_of_masterwork` (+3, 72 h, cap 2, not announced: "A masterwork oak mug is ours. Just what I like."). A relic is matched by its name (`Item.name`) whatever its quality. `ThoughtGained` carries the thought's `detail` so the log line names the relic.
- **The panel line**: `Likes oak and great axes` under `Personality`; the longest pair, `Likes deepsilver and short swords`, is 33 cells, inside the sidebar's 34.
- **The timeline outside the likes is unchanged**: with the likes, the `10.likes` stream and `welcomed` taken out of the hash, `deepholm` on flat-test hashes exactly as before T-848 at 1,000 and 5,000 ticks (unit test). The world-hashes golden moves only because the dwarves now carry likes and the stream is saved.
- **A second use** (a dwarf glad of its liked material's furniture in its own room) is a follow-up: [T-862](../../work/T-862-liked-furniture.md).
