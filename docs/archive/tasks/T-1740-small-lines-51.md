# T-1740 — Small lines from play-test 51

**Closed:** 2026-12-26.

**Source:** [play-test 51](../../../reports/audits/2026-12-26-playtest-51.md), finding 8 · **Kind:** faults and wishes, small · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

1. **The Thane has three wishes.** Twelve in three years: deepfire five times, the hearth hall four times, fine meals three times. The first two of a kind please. Do not ask for the same thing again within two years while there is anything else.
2. **"The Hillfolk mind each mound that is opened"** stands on the send screen without a number. It cost 60: six mounds at once, from −3 to −63, and below −49 their caravans stop. Say so: "10 for each mound; under −49 their caravans stay away".
3. **An order for deepfire.** "0 of 10 deepfire in stock. Made at a still." Looking for "deepfire" in the orders finds "No recipe matches". The recipe is "Distil spirits".
4. **A tunnel that runs into a lake** fills to the top without a line in the log. Save `c02-su8y6-flood`.
5. **"Weapon of embers" takes the poorest weapon there is.** Six rune vials went into a poor iron axe, with steel in the store. Take the best that is free, or ask.
6. **Two coffins walled in by other coffins**, at (72,62,z32), are in the alerts and in Jobs for three years. Item 15 of T-1722 again.
7. **"The Thane has taken Bedroom #1, all 8 beds of it."** The room was a dormitory. A Thane could take the room with the fewest beds first.
8. **After a stockpile of bodies is full** the preset "Corpses" is the thirteenth of the list. It could be offered where the bodies are counted.
9. **An old arm for 11,024 ☼ lay on the ground at the depot for a week**, because it is "borne only by order". The line at the sale, "Frosteye … is ours, bought at the depot", could end: "Somebody must be told to bear it: [s] [2]".

## Done when

Each is mended or struck from this list with a reason.

## Decision

1. Mended. What the Thane wished for within two years, met or missed, comes last. The wishes of an older save are not known, so there it begins with the next.
2. Mended: "The Hillfolk mind each mound that is opened: 10 standing for each (-3 now), and at -50 their caravans stop."
3. Mended. Three letters or more find a recipe by the material it makes its thing of.
4. Mended: "Hakon Pinepick has dug into deep water at (41,30,z9), and it is running in." An alert, once a day, only under a roof: a ditch led to a brook is meant.
5. Mended. A stone goes into the piece of the most worth that is free and that the order allows. Whoever wants a certain one still names its material and type.
6. Mended in the alert: it names the coffin that stands in the way, (73,61,z32) in this hall, and says so once in a season. The burial stays in Jobs as blocked while the two are the only free coffins, for that is what it is.
7. Mended for all dwarves: the room with the fewest beds goes first.
8. Left to T-1742, which has the bodies in the yard.
9. Mended: "Frosteye … is ours, bought at the depot. No one takes it up unasked: tell somebody to bear it, [s] [2]."
