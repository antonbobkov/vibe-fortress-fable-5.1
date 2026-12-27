# T-1808 — A camp below

**Source:** [play-test 59](../../reports/audits/2026-12-27-playtest-59.md), finding 3 · **Kind:** idea · **Severity:** high · **Size:** M · **Needs:** the owner's pick for 2 · **Status:** open: 1 and 3 are built, 2 waits for the owner

## What was seen

A tunnel off cavern 3, 28 levels under the hearth, grew by one tile a day, with 40 dwarves idle and a digger's two hours of work in each tile. I followed the miners hour by hour: 17 hours down, one or two tiles, then 14 hours up to drink. The next tile was meanwhile given to somebody idle in the hall, who set out at the same hour.

I built a camp at the cavern's mouth: a stockpile of food and drink, three beds, then a table and two chairs. It was full in two days. With four miners who did nothing else it gave a tile and a half a day: they drank and slept below, and climbed home for company and for a comfortable seat. 31 tiles took from the middle of Spring to Autumn 14.

Then a trick: a soldier who may also mine, stationed at the face, and the squad set to Off when he stood there. **He dug nine tiles in eight hours.** Nothing in the game hints at it.

## Cause

Jobs go to idle dwarves, and idle dwarves are in the hearth hall. The next tile of a gallery is offered when the last is done, and whoever just dug it is by then thirsty or going home. Drink and beds nearby are found by themselves; company, comfort and joy are looked for at home.

## Ideas

1. **He who digs a tile digs the next.** The miner at the face is asked first for the tile behind the one he cut, and stays while his wants allow. This alone would have saved most of the walks.
2. **A camp.** A zone to be laid down below, like the hearth hall: who works within some tiles of it spends his idle hours, his meals and his company there, and does not climb home for them. It wants a barrel, beds, seats and a light. It costs what a camp should: they are alone down there when something comes out of the dark.
3. **The game says it.** On a tile that has waited for days: "Seventeen hours from the hall. A barrel, beds and a table near it would keep them below."

**My pick: 1 and 3 now, 2 as the one that makes the deep a place to live and to lose.**

## Decision

**Ideas 1 and 3 are built; idea 2, the camp as a zone, waits for the owner's pick.** This task stays open for it.

Idea 1 is 11 § Assignment, *The tile behind*. A tunnel of one tile's width, designated on the saves of play-test 59 and left alone:

| Tunnel | Before | After |
|---|---|---|
| near the hearth, z32 (`d13`), 20 tiles | 8 in 4 days, 3 diggers | 20 in 3 days, 1 digger |
| near the hearth, z32 (`b33-wi1y5`), 20 tiles | 13 in 4 days | 15 in 4 days |
| z4, beside the camp of `d01`, 15 tiles | 5 in 8 days | 15 in 6.8 days |
| z4, 17 tiles from the camp (`d13`), 15 tiles | 6 in 8 days | 15 in 4.2 days |
| z10, no camp (`d13`), 15 tiles | 3 in 8 days | 6 in 8 days |

The highest thirst of any digger was 77 before and 77 after (critical is 85), and near the hall it fell. With only the first offer and no rule for the far face it was 9 tiles in 8 days at z4: at the fourth tile he went home for a chair.

A tunnel at z10 of `d10-winter` stayed at 0 tiles before and after: that save stands under the Hearth alert, so everybody is indoors, and the tile spoke of a barrel and beds. Since branch t-loose-ends it says that its diggers are in shelter. At Calm it is dug, a tile in six days: 18 hours of walk, no camp, and a foe that turned one digger back.

Who climbs home for company after all: the Miserable. Let nobody go, and `d01` digs its 15 in 3.5 days, and lonely; let the Unhappy go too, and it is 5 in 8 days as before, for its miners are Unhappy to begin with.

Idea 3 is `panels.md` § Jobs, *Far to dig*.

With this a camp of a barrel, beds and a table works without a zone. What idea 2 would add is company and idle hours below, and the danger of being alone there.

## How to reproduce

`d01-sp24` (the camp stands at (13..19,41..47,z4)), `d15` (the soldier at the face: set The Iron Shields to Off) in the main checkout's `out/t-playtest-59-saves/`.
