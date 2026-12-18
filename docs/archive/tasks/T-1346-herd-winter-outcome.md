# T-1346 — The herd still starves in its first winter when nobody moves it; measure whether a cave pasture saves it

**Closed:** 2026-12-17, in a838dfb38.

**Source:** the T-1336 food probe (`test/perf/t1336_food_probe.test.ts`), left from T-1336 and T-1340 · **Size:** S · **Needs:** — · **Status:** open

## Why

The food probe plays the three-year script on `three-years-p0-3` with two goats and two sheep on an outdoor pasture of 300 tiles. The script never acts on the herd lines. On the base the herd lost 4 to starvation in its first winter and 2 lived on. With the herd changes (young on their mother's pasture, 64 grass a grazer, the winter note and the bare-pasture alert), the herd grew to 6, got the winter note on Autumn 9 and 32 days of "will be bare" alerts, and all of it starved that winter: 8 starved deaths, none left.

The warning is there, but the game has not shown that acting on it saves the herd. Before the change, young that were on no pasture could graze anywhere, and some lived through the winter. Now the young stay on the outdoor pasture with their mother, which has no regrowth in winter.

## What to do

- Give the probe a response, `PROBE_WINTER=cave`: on the winter note, dig a cave pasture of moss of the size the panel asks for and move the herd there. Run it on three seeds, with no response and with it.
- If the herd dies even with the response, fix what stops it (moss supply, the trip, the cap), or make the note say what is needed.
- Decide whether young born in late autumn should follow the mother onto an outdoor pasture, or graze freely, as before.

## Spec

- `docs/02-systems/08-animals-and-domestication.md` § Grazing, § Player-facing behavior.

## Tests

- A probe row per seed: the herd by season with and without the response.

## Decision

2026-12-17, by the orchestrator: a hungry grazer on a bare pasture breaks out. When a grazer is hungry and its pasture has no grass left (winter or overgrazed), it leaves the pasture to graze where an unassigned grazer would, and goes back when its pasture regrows or the player moves it. The log says so once per pasture per season: "The goats broke out of Pasture #1 to find grass." Newborns still join their mother's pasture (T-1340). Re-run the food probe (seed three-years-p0-3) and report the herd by season against the base 50151287700, then note the break-out in docs/fun-features.md (keep).
