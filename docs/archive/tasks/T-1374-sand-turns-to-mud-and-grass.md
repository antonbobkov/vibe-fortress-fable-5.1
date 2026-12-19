# T-1374 — Decide: the new sand doesn't last. One storm leaves the desert mud for good, and grass grows over the island's beach within a season

**Closed:** 2026-12-18, in 742c6c638.

**Source:** play-test 27 (`reports/audits/2026-12-19-playtest-27.md`, finding 5) · **Severity:** major for the look (it undoes T-1361 and T-1362 in play), none for play · **Size:** S · **Needs:** owner's pick · **Status:** open

## Why

T-1361 made the desert sand and T-1362 gave the coast a sandy shore. Both look right on arrival (`desert-arrive.webp`, `island-shore-spring.webp`). Neither lasts.

- **Desert** (seed `deep-8980-1`, Crackmoor at 29,7):
  - Day 1 of Spring: the ground is the tan sand of the mock-ups.
  - Storms came on Spring 15 and 26 and Summer 25, and snow fell in winter. After that the surface drew dark brown: at night in Autumn, and at noon on Day 6 of Spring, Year 2 (`desert-y2-surface.webp`).
  - The hover still says ".Sand floor". I read the flags on the island, where the same brown sand tiles hold `Mud` (bit 4); the desert most likely the same.
  - 06 § Weather sets `mud` on outdoor soil floors from the second hour of rain, and melting snow does the same. 04 § Mud: "Mud persists until a construction is placed on the tile … or the tile is dug." So the first storm turns a desert to mud for the rest of the game, and the renderer draws mud over sand (`terrain.ts`: ash over snow over mud over grass).
- **Island** (Deephollow at 8,18):
  - Day 1 of Spring: a wide tan beach between the forest and the sea.
  - Summer 6, after one storm: most of the beach is grass ("Sand floor, grass"), and the rest is mud-brown (`Mud` again). The sandy shore is gone (`island-shore-summer.webp`).
  - Grass spreads onto any bare soil floor, and sand is soil.

The hover names grass but not mud, so a player can't tell why the sand changed colour.

## Options

- **A. Sand drains (my pick).** Rain and snowmelt set no `mud` on sand, and grass doesn't spread onto sand. A desert stays sand and a beach stays a beach. A flood still muds sand (04's rule, water standing on the tile). It is a content flag (`drains: true` on sand) read by 06's mud rule and 07's grass spread.
- **B. Rain mud dries.** Mud set by rain or snowmelt clears after `MUD_DRY_DAYS` dry days outdoors. Flood mud (04) stays. Every soil dries, so a forest's paths come back too. Grass would still cover the beach unless sand is also excluded from grass.
- **C. Keep as is**, and only make the hover say "mud" ("Sand floor, mud").

Whichever is picked, the hover should name mud as it names grass.

## Spec

- `docs/02-systems/06-weather-and-seasons.md` (§ rain sets `mud`; § snow melt).
- `docs/02-systems/04-fluids.md` (§ Mud persists).
- `docs/02-systems/07-plants-and-farming.md` (grass spread).
- `docs/02-systems/23-rendering.md` (§ Outdoor surface).

## Tests

- For A: a unit test that rain on a sand floor sets `wet` and not `mud`, and that grass doesn't spread onto sand.
- A UI test: the hover over a muddy floor says "mud".

## Decision

2026-12-18, by the orchestrator: sand drains. Rain and snowmelt on sand leave no lasting mud (it dries within a day), and grass does not spread onto sand (beach or desert). Mud stays as it is on soil.

## Progress

- 2026-12-18 (branch `t-sand-herd`): done as decided, by a `drains` tag on sand (`materials.md` § Soil). Rain and snowmelt set no `mud` on a soil that drains (06; only the hours of `wet`), grass does not spread onto it (07's `bareSoil` keeps none, and drops any an older save holds); a flood still muds it (04). The hover names mud ("Sand floor, mud"). Shots (seed `deep-8980-1`, default embark, Spring with storms on days 10 and 20, noon of Spring 28): before, the desert's 8066 sand tiles all mud and 477 of the island's 4666 grass; after, none. Tests: `test/unit/weather/t1374-sand-drains.test.ts`. Pictures: `out/t-sand-herd-shots/{desert,island}-{before,after}-graphics.png` (1920 × 1080, zoom 2). Paired sweep 50413556533: pass, 0 of 80 timelines moved (the sweep's sites are inland fixtures). CI 50413553616 green.
