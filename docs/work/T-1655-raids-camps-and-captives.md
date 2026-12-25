# T-1655 — Wave 2: bandit and goblin camps, the taken, and the goblins' answer

**Source:** [the dwarf raids, detailed](../../reports/designs/2026-12-24-dwarf-raids-detailed.html) · **Severity:** feature · **Size:** L · **Needs:** T-1654 · **Status:** open

## What to do

§ 4.2 camp, § 5.8, § 5.11.

## Done when

As the page's wave 2 (a) to (d) and (f) to (i).

## Progress

The fight half is built; the rest of the task is open.

- The shapes (`src/core/pocket.ts`), the camp's ground (`src/systems/sorties/ground-camp.ts`), who stands where and what lies there (`src/systems/sorties/camp.ts`), what the people do (`src/app/pocket-garrison.ts`), and the party's side (`src/app/pocket-party.ts`, `src/app/pocket.ts`).
- Rules in [27](../02-systems/27-sorties.md) § The fight. Tests in `test/unit/sorties/t1655-camp-fight.test.ts`.
- Measured with `test/perf/t1655_camp_odds.test.ts` on GitHub (`suite=cases`).
- `PLACE_WAVE_BUILT` is still 1: no hall hears of a camp yet.

## For whoever sends a party to a camp

`campFight({ kind, holders, way, goods, seed, peril, wary, kin }, registry)` gives the `ground`, `holders`, `morale` and `captives` of a `PocketInput`. `seed` is the place's, as for a cave; `peril` the region's; `wary` whether they expect the hall; `kin` the hall's own dwarves held there, each `{ species: 'dwarf', who }`. The hour is `hourOfFight`, as for a cave.

The result says who is `taken` (his row as he is then, and the cage), and who is `freed`: strangers without `who`, the hall's own with it. What the taken had on is in `things`, at the cage. `takings` of arms have a `quality` where it is not common, and a wand its `stone`. `remains` of a `stolen` row counts ☼.

## Changed from the design

- The people keep to their posts for good, whether their captain lives or not.
- Those who fight hand to hand come to the gap at the alarm; the design has everybody stay where he was.
- Nobody strikes the fallen, and they are bound and dragged off during the fight. The design takes those who lie there at the end, but a fallen dwarf bleeds out in 50 to 100 ticks and nobody was left to take.
- The party turns round if the holders break while it is leaving.
- Bandits start with a morale of 80, not 60: at 60 the first death sent all of them running, and four green dwarves in leather took a camp of ten almost unhurt.
- A sneak lets a captive out only if its order names `captive`.
- One in four on watch at night is asleep.
- A hurt dwarf carries half a load, not nothing, in a cave as well.

## Worth a look

- Iron and steel are nearly free against bandits at any strength; the goblins are where it costs.
- Seven or twelve green dwarves in metal win oftener by stealth than by storm against thirteen goblins or more, though they are nearly always found out. Why was not looked into.
- A goblin camp of eight brings a trained party of seven with two mules some 1450 ☼; a cave brought 130 to 170.
- The cave's tables in 27 were measured before a hurt dwarf carried half a load.

## Still open

- Standing with the Hillfolk, the goblins' answer, what becomes of the taken (ransom, walking in, lost), the grudge book, the screens.
- The hold, whose ground is still the spike's `stockade` (T-1658).
