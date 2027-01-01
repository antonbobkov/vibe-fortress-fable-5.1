# T-1911 — A raid abroad costs nothing and buys a season of peace

**Closed:** 2026-12-31.

**Source:** [play-test 71](../../../reports/audits/2026-12-31-playtest-71.md), finding 4 · **Kind:** balance · **Severity:** medium · **Size:** M · **Needs:** a measurement, then the owner's word · **Status:** done

Five raids in Years 3 and 4, five won, nobody dead. At Frost's Jaw seven beat 31 goblins with three trollkin, a hexer and two captains behind a wall. At home ten goblins in an ambush killed one of us, and a horde of 34 killed two of the same steel-clad soldiers. The raids on goblin camps also bought peace each time ("No goblin raid will come here before Day 11 of Winter"), so from Summer of Year 3 on I could choose when to be raided.

It is the best goal these two years have, and the page is the best teacher of fighting in the game. So it should stay worth doing. But "45 won, 0 lost" is not a decision.

**To measure first:** the raid's own reckoning against the same two parties set on the map at a wall: how many come home of each, 40 tries a case, for 6, 9 and 12 of ours in iron and in steel.

**To choose from after that:** leave it; let the wall and the trollkin count for more; or let the peace wear out sooner for a hall that raids every season (it already does for one people: "used to it by now").

**Check:** `out/t-playtest-71-saves`, winter 11 of Year 3 and summer 8 of Year 4.

## Progress

2026-12-31, measured: [raids weighed](../../../reports/audits/2026-12-31-raids-weighed.md), section 1 and its tables. Nothing in the game changed.

- **The fight.** The same party against the same goblins, abroad and before a wall at home, 40 fights a case (`test/perf/raid_weighed_arena.test.ts`, run 53047024858). Abroad is won less often everywhere. Where both are sure of winning, a camp costs as much as at home and a hold a quarter of it (0.4 against 1.7), because it fights in parts.
- **The page** promised 48 of 48 and no dead for the play-test's own soldiers at three of its five places, and none died. These places lie in regions of peril 2 or hold one beast; the soldiers have skills of 10 to 13 and steel.
- **The peace** saves 0.3 to 0.5 raids a year, 0.7 at the most: 0.1 to 0.2 dead.

**For the owner** (numbers in the report): 1. leave it (my pick); 2. arms by the hall's peril where that is higher than the place's; 3. a quarter more goblins; 4. a peace of one season. Choice 2 is the only one that bites; for camps only, after a sweep with halls that raid.
