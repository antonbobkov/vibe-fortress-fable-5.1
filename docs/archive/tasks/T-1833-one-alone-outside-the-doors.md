# T-1833 — An Active squad leaves one of its own alone outside the doors

**Closed:** 2026-12-27.

**Source:** play-test 61 (`reports/audits/2026-12-27-playtest-61.md`), findings 1, 5 and 6 · **Kind:** bug · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

1. Norna stood at a post in a tunnel over a cavern. A troll came. The other five of her Active squad were "on a break", "going to bed" and "drinking"; she fought it alone for eight hours and died. A kill order did not help.
2. Twelve soldiers were called to one place, and in 24 hours never more than four stood there.
3. Nobody goes for a body beside a beast for four days, and an unburied body makes a ghost after three.
4. A dwarf who bled fled for five hours past the hospital.

## Cause

1. T-1825 ends breaks for a foe inside the doors only; a cavern and the outdoors are not inside.
2. At a calm alert nothing held a squad's members at its station: each left for company or comfort at the first want.
3. `UNBURIED_DAYS` counted the days the hall waits by its own rule.
4. A civilian fled a remembered foe that was out of sight. A soldier who bled stayed on duty before a foe who lay senseless.

## Decision

- `combat/squad-call.ts`: a foe who fights one of a squad on duty, or who comes near its station, calls the rest of that squad as a foe inside the doors does. Sleepers are woken only when those at the fight are too few for the foe, so a badger wakes nobody. Nobody is called to a foe who plainly outnumbers the squad, nor while a raid is in view.
- They go to one of their own at any distance, together, by the rule *To a comrade*.
- A squad's station is kept by two thirds of its fit members at a calm alert; the others rest by turns.
- The days the hall waits by its own rule do not count toward a ghost; the days the player asks for do.
- One who bleeds goes to be bandaged when no foe goes for him and none is in sight; a soldier also leaves a foe who lies senseless while another is at him.

## Checked

Replays from `s13-wi26-y4-troll`: before, Norna fights alone and bleeds to death. After, all five set out within the hour, two are at her side after three and a half hours, the troll dies, and Norna is bandaged and lies in the hospital.

The station by turns, from `s18-sp7-y5-cavern-ours`: two squads of six with one station in the tunnel mouth, played two days at Calm. After the first half day, 4.9 of the twelve stood within six tiles of it on average (3 to 7), against 0.8 (0 to 2) with the rule switched off. The rest were on the way, 14 levels and an hour's walk and more each way, or served needs past their hold marks.
