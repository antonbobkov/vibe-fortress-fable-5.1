# T-1358 — A dwarf who dies of thirst beside 86 food "has starved to death"

**Closed:** 2026-12-18, in fc6b4a65c.

**Source:** play-test 26 (`reports/audits/2026-12-18-playtest-26.md`, finding 3) · **Size:** S · **Needs:** — · **Status:** done

## Why

In the alpine fortress (seed `deep-8980-1`, Cloudspur at 14,40), the stocks held 86 food on Summer 1, Year 1 (39 turnips, 40 dimcaps, 7 lichen) and 0 drink; a replay from that day still had 37 food on Summer 28. For two weeks the log said "8 dwarves are dying of thirst", never "starving". Then, over Summer 16 to 18:

- "Magnhild Deepwall has starved to death."
- "Dagr Coalfist has starved to death."
- "Eira Goldfist, Thane, has starved to death."
- "Frode Ravencrown has starved to death."

10 § Eating and drinking sends both needs through one damage, `Starvation { id }` (17's `wasting`), and 17 kills by cause `starvation`, so the line is `announce.died.starvation` whichever need killed. A player reads "starved" and looks at the food. Here the food was fine and the water was the problem.

## What to do

- Carry the need into the damage (`Starvation { id, need }`, as `Starving` already carries it). Then a death from thirst is cause `thirst` and reads "{name} has died of thirst.", with its own string and a Legends cause.
- When both needs are at the maximum, name hunger, as the `Starving` alert does.

## Spec

- `docs/02-systems/10-dwarves.md` § Eating and drinking (the `Starvation` damage).
- `docs/02-systems/17-health-and-medicine.md` (the damage table, causes of death).
- `docs/02-systems/24-ui-and-input.md` § Announcements and the log (death lines).

## Tests

- A unit test: a dwarf with thirst at `NEED_MAX` for `DEHYDRATE_DAYS` and food at hand dies with cause `thirst`, and the log says "has died of thirst."
- The same with hunger still reads "has starved to death."

## Progress

- Done. `Starvation { id, need }`: the dwarves system names the need (hunger when both have run their time); 17 applies the wasting with cause `thirst` for thirst, and the death reads "{name} has died of thirst." (`announce.died.thirst`).
- Test: `test/unit/t1358-thirst-death.test.ts` (thirst with food at hand: cause `thirst` and the line; hunger still "has starved to death.").
