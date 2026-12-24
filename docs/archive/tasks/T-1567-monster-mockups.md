# T-1567 — More monsters: mock-ups of the look items, in both modes

**Closed:** 2026-12-24.

**Source:** owner, 2026-12-24: implement [more monsters, detailed](../../../reports/designs/2026-12-24-more-monsters-detailed.html) · **Size:** M · **Needs:** nothing · **Status:** open

Part of [T-1564](../../work/T-1564-more-monsters.md); the design page holds the detail, and its section numbers are used here.

## What to do

The items of § 11: the bestiary; the region panel; the Threats panel for a beast and for a quiet region; a size-200 creature on the map, and a flier on its perch; a hidden night visitor; the dam, the troll statue, the boulders, the nest; rats in a larder; first pictures of the hill giant, the iron boar and the hoard drake. Each with the game as it is, two to four options rendered by the real game, a pick and the reason.

## Done when

One page in `reports/designs/`, and the picks written here in enough detail to build from.

## Picks

The page: [eight look items](../../../reports/designs/2026-12-24-more-monsters-mockups.html). The sprites: [sprites.diff](../../../reports/designs/2026-12-24-more-monsters-mockups/sprites.diff), against master `e77d42051`. The mock-up code is on branch `t-monster-mockups-code`, not for master. The owner may change a pick later. No new colours. "Key", "value", "text", "dim", "alert", "good" and "bad" are the panel theme's colours; cells count from the panel's first text column.

### 1. The bestiary

**A: a third tab of the Animals panel, a line for each kind, the chosen one's story below.** It sits beside the animals it explains.

- *Place, keys:* Animals panel (`n`), third tab, `3`. Tabs take two rows: `[1] Tame (7) [2] Wild (9)`, then `[3] Bestiary` and, 14 cells in, "12 of 14 known" dim. The open tab's name in value colour. The two rows are the same on every tab.
- *The count:* Kinds seen, of the region's animals, its vermin and the kinds of each breached cavern. Great beasts are not in it.
- *Sections:* Heads in key colour. "Animals", "Temper", "Seen": aggressive first, then territorial, then the rest, each A to Z; vermin last, once seen. "Below": breached caverns only. "Great beasts", "Stays", "Came": the order of their table. No "Great beasts" section in a quiet region.
- *A row:* Picture or glyph (2 cells); name from cell 2; temper from 16; year from 28, `Y1` or `—`. Temper: aggressive in bad colour, territorial in alert, timid and neutral in text. Never seen: the whole row dim, a beast's stay stays in text. A beast's year is that of its last visit.
- *The entry, an animal:* Under the list, after a rule. "magpie · timid" value; the habit's line; dim "First seen 4 Summer, Y2. Killed 2, caged 1." (only counts above 0); "Beside a wolf: tiny, does not bite, no armour, flees at a scratch."; "Gives 6 meat, 12 hide." once known, "Gives nothing." dim. Never seen: the first two lines and "Not seen yet." dim.
- *The entry, a beast:* "hoard drake · stays 3 days" value; its aim; "Leaves if nobody fights it." good colour; after its first warning, the other ways out, and dim "Leaves, if killed: ..."; then a dim line a visit, the newest first, 3 at most: "Spring, Y5: left. It took 640☼ of silver and 3 goats."
- *Keys:* Arrows or a click choose. `Enter`, or a second click, goes to the nearest one in sight; dim when there is none. The list scrolls when it must; the entry does not.

### 2. The region panel

**C: a block "Who comes here", with a row for each great beast.** You choose the difficulty here, so it says what each is after.

- *Order:* As today to the trait. An empty row; "Who comes here" in key colour; its rows; an empty row; "Neighbours" in key colour; Mountainhome, Hillfolk, Wildwood as today. The rows Wildlife and the four peoples leave the top part.
- *Rows:* Label from cell 0, words from cell 20, wrapped to cell 20, in text colour: **Goblins** "61 regions (W). Raids from the second year."; **Great beasts**, alone on its row; **Dangerous animals** (aggressive, then territorial); **Other animals**; **Passing herds** "saiga, in spring and autumn", left out when there are none; **Below** "not known".
- *A beast's row:* Picture or glyph, name from cell 2, aim from cell 20, wrapped to cell 20. Hill giant: "eats the food and drink left outdoors". Iron boar: "roots up the fields". Hoard drake: "takes gold and gems left outdoors, burns buildings". Dawn troll: "breaks what is built outdoors, by night". Black hound: "comes for one dwarf, by night". Order: the table's, only those the region's peril lets in.
- *Under Peril:* Dim: "How many raiders come, how soon, and which great beasts."
- *Quiet, peril 0:* Under Peril, dim: "A quiet region: none of its dangers comes in arms." In the block, for the goblins and the beasts: "A quiet region. No raid, ambush, siege or great beast comes here, however rich the hall. A thief may."

### 3. The Threats panel

**B: what comes in yellow, what it wants in white, "leaves if nobody fights it" in green; a quiet region is one sentence.** The green line teaches the new rule.

- *Coming:* After "Active:". Alert: "Coming in 3 days: a hoard drake, from the south." Indented 2, text: its aim, the bestiary's sentence. Indented 2, good colour: "It leaves in 3 days if nobody fights it." The hound: "It wants Ketil Ironvein." and "It leaves after 3 nights."; the troll: "It leaves after 3 nights, or turns to stone at sunrise."
- *Here:* Bad colour: "Active: hoard drake, perched" (or coming, eating, taking, burning, waiting, attacking, leaving, away until dusk; a hidden one: "somewhere in the dark"). Under it, good: "It leaves in 2 days if nobody fights it." Once engaged, in text: "It was struck. It leaves in 2 days, or when it is hurt enough." A click on the row, or `End` on the map, goes to it.
- *How often:* The last row of the schedule, after Thieves: "Great beasts: about 1 in 4 years", its names dim and indented 2 under it. N as the design's formula says; 1 or less: "about 1 a year".
- *In its place:* "Great beasts from Spring, Y3" (names under it) before the first possible date; "Great beasts: none for a while. The last left in Spring, Y5."; "Great beasts: this hall is too poor to draw one. Renown 30 draws them."
- *Quiet:* After the bar, no note. Text: "A quiet region: no armed party comes here, whatever the hall is worth."; "Active: none"; "Thieves: one, now and then."; "Great beasts: none come to a quiet region." No rows for raids, sieges, breakers, ambushes or bandits.

### 4. A great beast on the map

**B: half as large again, a white letter on red; on a perch A, wings folded; from below A, a red triangle.** Found at a glance, hides little.

- *Size:* Pictures larger than the tile, feet on the tile's middle: hill giant 1.6 times his mass, iron boar 1.5, hoard drake 1.45; the ground ring 40 × 22 sprite pixels (22 × 12 today) in `hostile` `#E60000`. One tile in every rule: a click, a path and a blow count only its own.
- *Glyphs:* White letter on `hostile` `#E60000` ground, for the species of the great beasts table only, from the moment it is on the map. Wounded and unconscious as every creature.
- *Perch:* A flier at rest: the `idle` picture, wings folded. Moving: `walk`, wings beating. Breath: `attack`.
- *From below:* A great beast above the level in view, within 5 levels, over an outdoor tile: `mark:above` on the tile straight below it, over what stands there; in glyphs `▲` in `hostile` `#E60000`, the ground kept. Steady, never dimmed by night. Tooltip and Look: "hoard drake, 1 level up". The Threats row and `End` change the level.

### 5. A hidden night visitor

**A: two red eyes.** A warning that does not give it away.

- *When:* A great beast that is hidden, standing still, within 12 tiles of an outer door or of a fortress creature under the open sky. In light, or once struck, it is drawn as item 4 says.
- *How:* Graphics: `mark:eyes`. Glyphs: `:` in `red` `#FF5555`, the ground kept. Drawn after the night's dimming. No ring, no shadow. Every 4 seconds a blink of a fifth of a second; none with Reduced motion.
- *Words:* Tooltip and Look: "Two eyes in the dark." No name, no orders; not a target for a squad or a marksdwarf.
- *Threats:* "Active: black hound, somewhere in the dark" in bad colour; under it, text: "It wants Ketil Ironvein. It leaves after 2 more nights." `End` does not go to it while it is hidden.

### 6. What they leave

**Dam A, a heap of logs; statue B, the troll in mid-blow; boulders B, one stack; nest A, in the crown, bright when full.** Each says who did it.

- *Dam:* `building:beaver_dam`, one a tile, turned across the brook; its logs stand over the banks. Glyphs: `╪`, `meal_brown` `#A0703A` on `water_bg` `#0A1840`. Look: "Beavers' dam. The brook stops here. Take it apart for a log."
- *Statue:* `building:troll_statue`: the troll's own picture at its blow, greyed, no ring. Glyphs: `T` in `pebble_gray` `#9A9080` on black (alive he is white on red). Name "statue of a troll". Look: "It did not reach the hill by sunrise. A mason can break it up."
- *Boulders:* `building:troll_boulders` on the tile outside the door, tinted `pebble_gray` `#9A9080`; it blocks the tile. Glyphs: `Θ` in `pebble_gray` `#9A9080` on black. Look: "Stacked boulders. Nobody stacked them." Clearing it is a hauler's job.
- *Nest:* `mark:nest` on the tree's crown: 20 sprite pixels over the tile's middle, after the tree; `full` (bright things show) while it holds anything, else `idle`. Glyphs: in place of the tree's, `Ö` in `gold_yellow` `#FFD700` when it holds something, `nut_brown` `#8B6B3B` when empty. Shown once the magpie has been seen to steal, or a dwarf has come within 8 tiles. Tooltip: "oak, with a magpie's nest: 3 things".

### 7. Rats in a larder

**B: paler, beside the barrels; in glyphs they take turns with the goods.** Reads as a problem, goods still readable.

- *Colour:* The rat's own colour is `pebble_gray` `#9A9080`, not `dark_gray`, in both modes.
- *Graphics:* On a tile with goods the rat stands off the middle, by its id: 9 sprite pixels left and 7 down, 9 right and 7 down, or 10 down, and drawn after the goods. Its `attack` picture (head down, tail up) while it eats. On a bare floor: the middle.
- *Glyphs:* `r` takes turns with the goods under it, as the dead do with their tile; half of the rats on each beat, by id. With Reduced motion the rat is drawn and the goods are not. A rat never hides a dwarf.
- *Words:* Tooltip on such a tile: the goods first, then "3 rats". No arrival alert; the design's note for the first is enough.

### 8. Giant, boar, drake

**A: a bearded oaf with a tree for a club, a boar with iron plates, a gold drake that perches and breathes fire.** One feature each that nothing else has.

- *Sprites:* [sprites.diff](../../../reports/designs/2026-12-24-more-monsters-mockups/sprites.diff), against master `e77d42051`, holds the picks: `creature:hill_giant`, `creature:iron_boar` (tinted `slate_gray`), `creature:hoard_drake` (tinted `gold_yellow`), and everything of items 4 to 6. Drafts of the dawn troll, the black hound and the rat are in it too.
- *The giant's meal:* A new animation, `feast`, 2 pictures: while he eats or drinks and is not engaged. Any other species falls back to `eat`.
- *The drake:* `idle` perches, `walk` flies, `attack` is the breath. With what it took it flies as without; the panel says what it carries.
- *Glyphs:* `J` giant, `B` boar, `W` drake, as the design's table; on the map as item 4 says.
- *The other 27:* In the same manner: one feature that no other creature has, large ones larger than their tile. Until then the fallback draws them.
