# T-1295 — No hint or help says how fortifications give cover

**Closed:** 2026-12-16, in 740230814.

**Source:** play-test 20 (`reports/audits/2026-12-16-playtest-20.md`, finding 2) · **Size:** S · **Needs:** — · **Status:** open

## Why

19 § Fortifications and ranged defense says "The hint system mentions both": firing through fortifications, and the overlook. It also says cover depends on where the fortification stands:

- A creature behind a fortification is hit at a quarter of the chance.
- A raider standing beside a fortification shoots back through it at the open odds (§ The kill corridor).
- A gallery is safe only when its fortifications "stand back across a ditch" from the way the raiders walk.

The game says none of this:

- There is no hint row about fortifications in `src/content/hints.json`, and no string anywhere in `src/ui/strings.ts` except the legend word.
- The build list shows "Fortification · 1 block or bar" with no help line (`reports/audits/2026-12-16-playtest-20/fortification-no-help.webp`).
- The Look panel for a built fortification says nothing about cover.

At Goldstair I built what a player would read as a gallery: fortifications right beside the corridor to the gate, with the crossbowman behind them. The three Gloam archers stood next to the slits and shot him at open odds. Then they shot on through the gallery into the hall (finding 1). The good hints of the year say what to build ("Dig a hall into rock, put a door on it… Lock on alert", "A drawbridge over a channel is the surest gate"), but none of them say this.

## What to do

- Add a hint, shown when the first fortification is placed or built: "Fortifications shield the one behind them, but a raider standing right beside one shoots back as well as through it. Dig a ditch, or a gap of open floor, between the slits and the raiders' path. Fire down from one level above to be safest."
- Add a help line under Fortification in the build list and in Look: "Cover: shots in are 1 in 4, unless the shooter stands beside it."
- Optional: when a fortification is placed beside a tile a walker reaches from the map edge, the placement line warns: "A raider can stand beside this slit."

## Spec

- `docs/02-systems/24-ui-and-input.md` § Hints: the fortification hint, its trigger and its text.
- `docs/04-implementation/ui-screens/panels.md` § Build: the fortification's help line.

## Tests

- A unit test: placing the first fortification fires the hint once.
- A strings check: the new keys exist.
