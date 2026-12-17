# T-1335 — A pasture's "Feeds N" runs out within a season, and breeding grows the herd past it

**Closed:** 2026-12-17, in 41b390da2.

**Source:** play-test 24 (`reports/audits/2026-12-17-playtest-24.md`, finding 1) · **Size:** M · **Needs:** a measured grazing run on Actions · **Status:** open

## Why

The pasture panel reads "Feeds 4 grazers / 205 grass; 48 a grazer". I read "feeds 4" as "4 animals can live here", which is how 08 § Pastures describes it: a growing-season allowance that "includes a reserve for regrowth". On a temperate forest site (Brambleford, world `deep-pt24-1`), every pasture I made was eaten bare well inside one growing season while holding no more grazers than it claimed. Nothing in the panel changed until the grass was gone.

| Pasture | Size | Panel at start | Grazers | Grass afterwards |
|---|---|---|---|---|
| #1 | 222 tiles | Feeds 4, 205 grass | 4–5 | 3 grass by Summer 23, Year 1 (about 51 days) |
| #2 | 303 tiles | Feeds 5, 255 grass | 4–5 | 121 after about 30 days; 2 by winter |
| #3 | 307 tiles | Feeds 5, 267 grass | 2–5 | 2 after about 45 days |
| #4 | 529 tiles | Feeds 9, 472 grass (Spring 18, Year 3) | 9–11 | "Feeds 0 of 9 grazers" by Autumn 13 (about 50 days) |

Pastures #1–#3 regrew to 150–266 grass over an autumn once empty, so the grass does come back, but not while the grazers it claims to feed are on it.

Breeding makes it worse. The default breeding cap is 18 (`BREEDING_CAP_DEFAULT`), twice what pasture #4 claimed to feed. Two goats and two sheep at embark became 11 tame grazers by Autumn Year 3. Nothing compares the cap with the pastures, so a herd outgrows its land on the default settings.

The grazed ground reads well in graphics: the eaten pasture turns olive and brown against the green (`pasture-grazed-summer.webp`). The number beside it is what misleads.

## What to do

- **Measure first.** On Actions, run a temperate pasture of 240 grass with 5 grazers from Spring 1 to Autumn 28. Log grass per day and grazer condition. Confirm whether `GRASS_PER_GRAZER` 48 holds 5 grazers through the growing seasons on a forest site, where trees and shrubs cover some tiles and regrowth comes only from cardinal grass neighbours (07 § Grass).
- Then either raise `GRASS_PER_GRAZER` so "Feeds N" holds N for a full growing season, or change the line so it says what it means. For example: "Feeds 4 grazers now; 205 grass, regrows 12% a day beside grass". A line that says how many days the grass lasts at the current herd would also do.
- **Breeding.** When the tame grazers of a species reach the total "Feeds" of the pastures, the Animals panel line under the breeding cap says so in orange: "Breeding cap 18: pastures feed 9". Optionally, the default cap follows the pastures.

## Spec

- `docs/02-systems/08-animals-and-domestication.md` § Pastures (capacity), § Breeding (cap), and the `GRASS_PER_GRAZER` row of the constants table (marked as a growing-season allowance).
- `docs/02-systems/07-plants-and-farming.md` § Grass (regrowth).
- `docs/04-implementation/ui-screens/panels.md` (the pasture and animals panel lines).

## Tests

- A scenario test: a pasture at its stated capacity keeps its grazers' condition under "starving" from Spring 1 to Autumn 28.
- A UI test of the breeding-cap note.

## Done

Measured on loam pastures of goats from Spring 1 to Autumn 28 (a grazed tile regrows only beside grass, so the herd eats a bare patch that regrows at its edge):

| Pasture | Goats | Grass a goat | Result |
|---|---|---|---|
| 96 | 2 | 48 | held, at least 40 grass |
| 96 | 3 | 32 | bare, starving from day 28 |
| 256 (16 × 16) | 4 | 64 | held, at least 127 |
| 256 (32 × 8) | 4 | 64 | held, at least 143 |
| 480 | 7 | 69 | held, at least 143 |
| 480 | 8 | 60 | bare, starving from day 60 |

`GRASS_PER_GRAZER` is 64 (was 48): 48 holds a small pasture and fails a large one. A seed whose weather started a grass fire burnt a 256 pasture to ash in spring and starved its four goats: the allowance is no promise against fire, as the spec says.

- The pasture panel: "Grass for 12 days at 5 grazers" (alert colour under 7 days), or "Grass holds at 3 grazers".
- The breeding cap line in the alert colour when the tame grazers are as many as the pastures feed: "Breeding cap 12: pastures feed 9".
