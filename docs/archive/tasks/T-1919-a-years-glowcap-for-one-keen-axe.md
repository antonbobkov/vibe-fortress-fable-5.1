# T-1919 — A year and a half of glowcap for one keen axe

**Closed:** 2026-12-31.

**Source:** [play-test 72](../../../reports/audits/2026-12-31-playtest-72.md), finding 3 · **Kind:** balance and words · **Severity:** medium · **Size:** S · **Needs:** the owner's word for the numbers · **Status:** done (1 to 3; 4 is the owner's)

## What was seen

Stormcrown built its runeforge in Spring of Year 5 and had its first set weapon in Winter of Year 6: a keen steel axe, +10% damage. In between:

| What | Rune vials | When |
|---|---|---|
| Weapon settings worked out | about 30 | Spring, Y5 to Summer 15, Y6 |
| Rune-wear | 20 | to Summer 23, Y6 |
| Armor settings | about 30 | to Winter 9, Y6 |
| One keen axe | 4 | Winter 9, Y6 |
| One hollowbane axe | 8 | end of Winter, Y6 |

Three plots of glowcap, 17 tiles with their lamps, fed all of it. The chain itself is a pleasure: each step is named where the player stands (lamp, plot, laboratory, forge). What spoils it:

- **The apprentices eat the vials.** Two of them at two sessions a day eat four glowcaps, and they come first. There is no way to say "20 for the forge". In the first winter the two emptied the store, and four vials were left for the study.
- **The studies take from one another and from the orders.** Three were ordered at once, and each held back its 3 vials; then a finished recipe waited half a year because the next study took each new vial.
- Nobody knows beforehand that it is a year. The order says "takes about 30 rune vials", not how many glowcaps or harvests that is.

Against that, the third deepsilver axe was made by then, each valued at nearly four keen ones, for the price of one dwarf and two visits of the Deep.

## Proposal

1. **A floor for the sanctum**, in its panel: "Leave [-] 20 [+] glowcap for the laboratory." The apprentices wait when the store is at the floor.
2. **An order for a thing comes before a study** when both wait for the same vials at one runeforge.
3. **The study's order says the size of it:** "about 30 rune vials: 60 glowcap, some three harvests of a plot of 9."
4. For the owner: half the vials of a study, so that a hall with one good plot has its first set weapon within a year. Weapon settings 150 points to 100 would do it.

## Check

`out/t-playtest-72-saves/stormcrown-y5-summer6.deepholm` and the Autumn saves (the first glowcaps go to the apprentices). `test/scenarios/pp_runecraft.scenario.ts` for 2 and 4.

## What was done

1. The sanctum's panel has "Leave [-] 20 [+] glowcap for the laboratory", five at a press, 0 to 200, 0 at first. At that stock the apprentices wait, and the panel says so.
2. An order for a thing that takes rune vials comes before a study at the same workshop, when it runs or wants for nothing but the vials. The study says "vials go to Keen weapon first". An order that lacks something else, or is less urgent than the study, holds nothing back.
3. The study says "Takes about 30 rune vials: 60 glowcap, about 3 harvests of a plot of 9. 2 vials in stock." By the rules: 2 glowcap a vial, 2 or 3 a tile and harvest.

Proposal 4, cheaper studies, is not touched. By the same count the two big studies and rune-wear are 80 vials, 160 glowcap, seven harvests of a plot of 9. Not played over a year: how much sooner the first set weapon comes now.
