# T-1357 — Decide: dwarves die of thirst 12 levels above the cavern lake they dug to

**Closed:** 2026-12-18, in fc6b4a65c.

**Source:** play-test 26 (`reports/audits/2026-12-18-playtest-26.md`, finding 2) · **Size:** M · **Needs:** a decision · **Status:** done

## Why

Every dry site's summary says "No water on the surface: drink what you bring or brew; dig down to a cavern lake." In three of my four fortresses (seed `deep-8980-1`) that was the only water, and doing what it says was not enough:

- **Desert** (Crackmoor, surface z28–29). The drink ran out on Spring 27. I dug a stair from the hall (z24) down to the lake's floor (z17). Through Summer and again in Winter most of the fortress was "dying of thirst" while standing idle round the wagon at z29 (`desert-thirst-at-wagon.webp`), 12 levels above the lake. A meeting area drawn in the hall at z24 brought the idle within 8 levels, and they drank.
- **Alpine** (Cloudspur, surface z34). The lake is at z17–19. A stair ran from the hall at z33 to the lake by early Summer. From Summer 1 to 6 nearly every dwarf stood at z33–34 and the log said "8 dwarves are dying of thirst". Left alone, six were dead by Summer 19 (five of them "starved", `T-1358-thirst-death-says-starved.md`). From the Summer 1 autosave I drew a meeting area at z24 instead, and within a day dwarves were walking down to drink at z18; that fortress lived on into Winter.
- **Wetland** (Mirereach, surface z27–28): no surface water either. Drink was 0 by Spring 27; the stair to the lake at z17 was done in Summer, but the fortress fell to an ambush before I could tell whether they used it.

10 § Eating and drinking: water is "the nearest reachable water tile … within `DRINK_SEARCH_RADIUS` tiles horizontally of the dwarf and 8 levels up or down". A cavern lake is at z17–19 on these 48-level maps, 9 to 17 levels below a surface idle spot. So the water the summary sends a player to is out of the search from where the dwarves spend their idle time, and nothing says so. "Jofrid Brinehammer is dying of thirst" gives no reason, and the lake is reachable on foot.

Reaching the lake had its own snag in the desert. My first stair, from the hall at z24 down to z20, broke into cavern one's air at z22, and its lower levels were never dug. The stair ended over the void with no way down, so I dug a second one through rock to the lake's floor.

## Options

1. **A critical thirst looks for any reachable water**, with no level limit: the walk decides. Keep the 8 levels for a want-level thirst, so a dwarf at work doesn't walk 17 levels for a sip.
2. **Say it.** When a dwarf is dying of thirst and reachable water lies beyond the search, the alert names it: "Water lies 12 levels down at the cavern lake: a meeting area or the hearth hall near it brings the idle within reach, or build a well." The site summary's line could add the same.
3. **Leave it**: a fortress should bring the water up (a well over a channel), and the 8 levels are a design limit.

My pick is 1, with 2's text on the site summary: the summary tells the player to dig to the lake, so a dwarf should drink from it when it matters.

## Spec

- `docs/02-systems/10-dwarves.md` § Eating and drinking (`DRINK_SEARCH_RADIUS`, the 8 levels).
- `docs/02-systems/02-embark-and-loadout.md` (the site summary's water line).
- `docs/02-systems/24-ui-and-input.md` § Alerts (dying of thirst).

## Tests

- A unit test: a dwarf at a critical thirst 12 levels above reachable water walks to it and drinks.
- A UI test of the chosen alert or summary text.

## Decision

2026-12-18, by the orchestrator: yes. A thirsty dwarf with no drink within the 8-level search walks to any water it can reach, however deep, before it is too late; the search widens only when the near one finds nothing, so ordinary forts are unchanged. A stair that ends over open air is flagged on the status row when designated.

## Progress

- Done as decided. `water()` takes a level reach (`DRINK_SEARCH_LEVELS`, 8); when no barrel, well, near water or loose alcohol is found, the search runs again over every level of the map before the cactus. The stairs tool flags a batch whose lowest down stair stands over discovered open air with no stairs below it: a status-row notice and a log note at that stair (`ui.status.stairs_over_air`).
- Tests: `test/unit/dwarves/t1357-deep-water.test.ts` (12 levels down: the near search misses, the wide one finds the bank; a dwarf at critical thirst walks down and drinks), `test/unit/ui/t1357-stair-over-air.test.ts`.
- Desert year probe (`test/perf/t1357_desert_year_probe.test.ts`: Crackmoor, default embark, a still with a brew order, every wild plant gathered, a stair through rock from z28 to the lake's level at z17): before (run 50289495823) all seven founders died on days 48 to 52, logged "starved", no water drunk; after (run 50289499428) all seven died on days 48 to 53 of hunger (cause `starvation`, not `thirst`), having walked 11 levels down to drink the lake 7 times on days 50 to 53, after the last barrel ran dry on day 49. The probe's player sows nothing, so food runs out first; the thirst fix shows, the outcome needs a farm.
