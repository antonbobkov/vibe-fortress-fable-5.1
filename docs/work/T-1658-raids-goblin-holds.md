# T-1658 — Wave 4: goblin holds

**Source:** [the dwarf raids, detailed](../../reports/designs/2026-12-24-dwarf-raids-detailed.html) · **Severity:** feature · **Size:** L · **Needs:** T-1655 · **Status:** open

## What to do

§ 12 wave 4.

## Done when

As the page says.

## Progress

All of it is built. `PLACE_WAVE_BUILT` is still 1: no hall hears of a hold until it is 4.

- **The hold**: a wall 30 × 26 with a walk for archers and one ironwood gate, a yard, a hall with a cellar under it, huts, cages, a trollkin pen, a small door in the north. Ground `src/systems/sorties/ground-hold.ts`, who and what is there `hold.ts`, the conduct of the fight for its wall `src/app/pocket-hold.ts`, the dress of a tale `src/app/tale-hold-place.ts`.
- **Three ways in**: a keg or a burst rune at the gate, axes at the gate, ropes over the wall by night. What goes along is taken from the stock as they set out, and the send screen says what it is.
- **The tale** has twenty beats of its own (`src/systems/sorties/tale-hold.ts`, words in [tales.md](../03-content/tales.md)) and up to twelve lines. Its picture is seen from over the walk while anybody is up there.
- **The captain's artifact**, the hall's own where goblins have one, and what the goblins do afterwards: the rule of camps, and a hold taken is back in three years, stronger, awake and with new goods. Renown once, and the milestone "A goblin hold was taken."
- Rules in [27](../02-systems/27-sorties.md) § The fight, *The hold*; § The order; § Strength; § What each people does back. Tests in `test/unit/sorties/t1658-holds.test.ts`. Measured with `test/perf/t1658_hold_odds.test.ts` on GitHub (`suite=cases`).
- **The send screen** names of more than ten kinds of goods that may come home the nine dearest: a hold's two dozen ran over the window's edge.
- **Found on the way:** the far map hung the game when the chosen place was too far for a raid (`travelCosts` without a limit never ended). It ends now.

## Changed from the design

- A storm without a keg is not refused: they hew at the gate with their axes, under the archers. It is the worst way in and still a way. Only a sneak without two ropes is refused.
- The goblins at home have arms a grade below a raider's; their captains have not. In a raider's arms they beat two squads in steel seven times of eight.
- By night two stand before the hall. Without them four dwarves in leather could empty the cellar almost for nothing.
- The goblins wait seven tiles behind their gate, and a third of the blades keeps the hall. In a line at the gate half of them fell to the keg, and the rest ran at once.
- The cellar holds gold and stolen goods besides the design's list, which came to some 1,400 ☼ against the 4,000 to 9,000 of its own table.
- A hold is given more time than other places (3,600 ticks for 2,400), and its fight is worked out three ticks at a time.
- A hold that fills again has goods again, drawn anew. The design is silent.
- Two squads are twelve fighters, with two hands and four animals: the most an order takes.

## Still open

- `PLACE_WAVE_BUILT` to 4.
