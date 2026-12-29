# T-1840 — A raid that never leaves

**Source:** [play-test 61](../../reports/audits/2026-12-27-playtest-61.md), finding 1 · **Kind:** bug · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Thirteen were ordered to the iron boar's lair, two days away, on Summer 15 of Year 5. The page gave 12 won of 17. Six days later they had not left, and I called it off. How many stood there when I looked: 4, 6, 10, 9, 5 and 6 of 13. Those who had come went home again: "gone for a drink", "at a meal", "asleep". One marched with an infected wound.

A replay from the same save with one squad and a medic, seven in all, did no better: 2 of 7 after two days, 3 of 7 after three.

T-1680 mended the same thing for a hall of about twenty and is closed. Its second point, "whoever has come to the edge stays there while the rest come", does not hold here.

## Cause

`gather()` in `src/systems/sorties/road.ts`: the party moves on only when all of it stands within two tiles of its place at one look, first at the depot and then again at the edge of the map. `MUSTER_NEEDS` and `WANT` let a dwarf who has come go away again for a drink, a meal or a bed. The larger the party and the longer the way to the edge, the less likely that one moment is. I did not compare with an older build.

## Ideas

1. Who has come once has come. The party leaves when each of them has reported and stands within some twenty tiles, or is on the way back from a meal.
2. The party eats and drinks from what it carries. The page already sets aside 17 food and 26 drink for it. One who waits sits down there and sleeps there.
3. The wounded are not called. The page says so before the order is given.
4. The question says how many have reported in all, and not only how many stand there now.

**My pick:** 1, 2 and 3.

## Done when

- From the save below, both squads leave within three days without a question, at each of six starting hours.
- The same for one squad.
- A test holds a party of thirteen.

## How to reproduce

`s25-su15-y5-before-the-boar` in the main checkout's `out/t-playtest-61-saves/`: [r], the iron boar's lair, tick both squads, [Enter], and let the days run. `s26-su18-y5-muster` is the third day.
