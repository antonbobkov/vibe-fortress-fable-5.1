# T-1728 — The hover line names no building: a trap is "Silt floor"

**Closed:** 2026-12-26.

**Source:** [play-test 50](../../../reports/audits/2026-12-26-playtest-50.md), finding 2 · **Kind:** fault · **Severity:** medium: in ASCII the hover line is how one learns the map · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

With the pointer on a weapon trap the last row says "Silt floor", on a door "Peat floor", on the hearth "Rhyolite floor". Creatures, goods, carvings and nests are named, and "Trap: armed" is there after a click.

In graphics mode the picture says what it is. In ASCII a trap is one of four `^`, a hearth looks like a carved floor, and a coffin like a bar of metal. I clicked my way through my own hall.

## Cause

`tileContents` in `src/ui/panels/look.ts` (near line 243) puts together creatures, items, carvings, nests and dams. Buildings are not in it. `docs/02-systems/24-ui-and-input.md` § Inspection, "Hover", does not ask for them either.

## How to reproduce

`h1-siege-eve` in `out/t-playtest-50-saves/`: pointer on (43,51,z27), (46,51,z27) and (42,51,z24).

## What to do

The building's name first, then what lies there: "Weapon trap #1, armed", "Door #2, locked", "Hearth #1", "Carpenter's workshop #1 · 3 more here". The ground is left out under a building. Both modes.

## Done when

Every building on the map can be named by pointing at it, and the spec says so.
