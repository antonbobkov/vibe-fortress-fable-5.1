# T-1565 — Goblins, and the quiet hall: the rename, and no armed party at peril 0

**Closed:** 2026-12-24.

**Source:** owner, 2026-12-24: implement [more monsters, detailed](../../../reports/designs/2026-12-24-more-monsters-detailed.html) · **Size:** M · **Needs:** nothing · **Status:** open

Part of [T-1564](../../work/T-1564-more-monsters.md); the design page holds the detail, and its section numbers are used here.

## What to do

Wave 0. The rename by § 9: display text only, ids keep `gloam`, with a content check that no display string says Gloam. The quiet hall by §§ 4.5 and 7: a region of peril 0 never steps up, and no raid, ambush, siege, bandit party or artifact captain comes there; the lone thief stays. The count of peril-0 regions over twenty world seeds, by biome.

## Done when

No string a player reads says Gloam; a peril-0 schedule holds thieves and nothing else at any renown; the count is in this file.

## Regions of peril 0 (measured)

World generation only, twenty standard worlds, seeds `peril-count-1` … `peril-count-20`; ocean and glacier left out, since no one embarks there. **6,983 of 29,611 regions (24%)** are at peril 0: 349 a world on average, 189 in the poorest and 508 in the richest. None of the twenty worlds has a `serene_vale` (it needs a river too, and only 33 temperate regions of peril 0 have one).

| Biome | Peril 0 | Regions | Share |
|---|---|---|---|
| Alpine | 1,612 | 6,361 | 25% |
| Taiga | 1,214 | 5,469 | 22% |
| Temperate forest | 1,086 | 3,582 | 30% |
| Cold steppe | 963 | 3,922 | 25% |
| Tundra | 853 | 3,943 | 22% |
| Temperate hills | 668 | 1,916 | 35% |
| Temperate grassland | 424 | 1,255 | 34% |
| Savanna | 118 | 371 | 32% |
| Mountain | 26 | 71 | 37% |
| Desert | 13 | 42 | 31% |
| Tropical forest | 6 | 29 | 21% |
| Wetland | 0 | 2,572 | 0% |
| Dark forest | 0 | 73 | 0% |
| Badlands | 0 | 5 | 0% |

So about one site in four is a quiet hall, and one in three of the easy starts. World generation is not retuned.

## Decision

Built as the design says, with these departures:

- A party in a line is lower case everywhere, "Active: goblin raid, 7 of 10", beside "bandit raid" and "thief".
- The Threats panel's thieves row stays "Thieves from Spring, Y2" at peril 0 too: it says when, which "one, now and then" does not.
- The Great beasts' lines at peril 0 wait for the beasts (T-1569). The world map's note under Peril and the Threats panel's line are plain text; T-1567's mock-ups may still move them.
- An inspired work may still be a Goblin-killer at peril 0: the thieves there are goblins. Nothing lists milestones not yet reached, so "not in this region" has no place to stand.
- An artifact taken from a captain is worded by its road and not by the words in the item, so an old save reads "a goblin captain".
- Opening a barrow at peril 0 no longer warns that the Hillfolk's bandits come: none do.
- An old save of a peril 0 hall drops its step, its bandits' dates and a party warned of but not yet come. A party already on the map finishes its visit.
