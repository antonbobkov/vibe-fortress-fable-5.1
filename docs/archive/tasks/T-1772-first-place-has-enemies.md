# T-1772 — The place the game offers first is one where no enemy ever comes

**Closed:** 2026-12-26.

**Source:** [play-test 56](../../../reports/audits/2026-12-26-playtest-56.md), finding 1 · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I pressed Enter on the place under the cursor: a forest by the sea, peril 0, "No goblin raid, ambush, siege or great beast comes here, however rich the hall." In two years: two thieves, both gone empty-handed, and boars. Whoever takes what is offered never meets sieges, ambushes, great beasts or the ghosts that follow them. Play-test 48 found the quiet region empty for half of its weeks.

## Cause

`startCursor` in `src/ui/screens/world_map.ts` weighs biome (`START_SITE_EASY_BIOMES`), frost, essentials and distance. It never looks at `peril`.

## What to do

1. Among the places of the easiest biome within reach, the cursor prefers peril 1 or 2 to 0, and 0 to 3 or 4. With none of peril 1 or 2 in reach it chooses as today.
2. The tutorial keeps its quiet place.
3. With the cursor on a place of peril 0, the page adds one line beside its note: "A quiet land. [n] goes to one that goblins visit." The key goes to the nearest easy place of peril 1 or 2; with a filter set it stays the filter's next match.
4. `01-world-generation.md`, World map screen, says the new order.

## Done when

On twenty seeds of the standard world the first cursor stands on peril 1 or 2 wherever an easy place of that peril lies in reach, and never on one that freezes on the first night or lacks an essential.

## Decision

The kind of land still goes first (temperate grassland and forest), and among such places peril 1 or 2 before 0, and 0 before 3 or 4. The tutorial is not touched: it brings its own site. The line on a quiet place is "[n] goes to a place that goblins visit."; the note above it says already that the land is quiet. On thirty standard worlds the cursor stands on peril 1 on twenty-six and 2 on four, a little farther from the centre (3 regions on the median world, 10 at most).
