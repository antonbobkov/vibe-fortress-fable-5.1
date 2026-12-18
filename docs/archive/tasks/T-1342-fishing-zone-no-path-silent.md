# T-1342 — A brook-side fishing zone never fished, and only the Jobs panel said why

**Closed:** 2026-12-17, in 41b390da2.

**Source:** play-test 24 (`reports/audits/2026-12-17-playtest-24.md`, finding 8) · **Size:** S · **Needs:** a check of the zone's tiles · **Status:** open

## Why

In Spring, Year 1 at Brambleford I drew Fishing #1, 9 tiles on the banks of the site's brook (74..80, 27..33, z27; `fishing-zone.webp`). The zone tool took it. The site panel at embark had named the brook as surface water.

Three years later:

- The Stocks search for "fish" found nothing, and no fishing line ever appeared in the log.
- The Jobs panel in Autumn, Year 3 listed "Fish · no path", beside "Hunt cave crab · no path".
- The zone's panel showed only "Fishing #1 · 9 tiles" with `[x]` and `[e]`. It had none of the body, pool or catch rate that 09 § Player-facing lists for the `zone › fishing` inspector section.
- No alert said the zone could not be reached or had no fishable water.

I don't know which of these it was:

- the tiles are reachable but the water beside them is not a fishable body;
- the tiles cannot be reached;
- both.

The brook runs in a cut a level below its banks in places (`fishing-zone.webp`), the case T-191 dealt with. Either way, a player sees a zone that silently does nothing.

## What to do

- Reproduce from the site (world `deep-pt24-1`, Brambleford, region as in the report). Load at Spring 1, draw the same zone and read `foraging` for its body.
- **If the zone has no fishable body:** the zone tool says so when the zone is drawn ("Fishing: none of the 9 tiles face deep, open water"), like the other zones' per-reason counts.
- **If it has a body but no path:** a standing alert, as dig does ("Fishing #1: no dwarf can reach it").
- **In either case:** the zone panel shows the body, pool and catch line, or "no fishable water".

## Spec

- `docs/02-systems/09-hunting-gathering-fishing.md` § Fishing, § Player-facing (`zone › fishing`).
- `docs/02-systems/14-buildings-and-rooms.md` § zone qualification.

## Tests

- A UI test: a fishing zone with no body shows "no fishable water" in its panel.
- A unit test of the zone tool's refusal count.

## Finding

The zone tool already refuses a rectangle with no bank ("Fishing: none of the 9 tiles qualify (…)"), so a zone it takes has a bank facing deep water. The play-test's "Fish · no path" was the other case: a bank no fisher could reach. Done:

- The zone panel: "Fishes a river of 40 tiles: 62 of 80 fish", "A try lands a fish 35% of the time, +3% a fishing level"; "No fishable water: no tile of it faces deep, open water" when its water has gone; "No dwarf can reach it: open a way to its banks" while its `fish` job is blocked for want of a path.
- A standing alert, once a day while it lasts: "Fishing #1: no dwarf can reach it."
- The refusal's rule now reads "a bank facing deep, open water".
- I did not reproduce the Brambleford site itself.
