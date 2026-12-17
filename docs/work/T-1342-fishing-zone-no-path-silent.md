# T-1342 — A brook-side fishing zone never fished, and only the Jobs panel said why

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
