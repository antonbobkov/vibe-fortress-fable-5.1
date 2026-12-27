# T-1808 — A camp below

**Source:** [play-test 59](../../reports/audits/2026-12-27-playtest-59.md), finding 3 · **Kind:** idea · **Severity:** high · **Size:** M · **Needs:** nothing for 1; the owner's pick for 2 and 3 · **Status:** open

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

## How to reproduce

`d01-sp24` (the camp stands at (13..19,41..47,z4)), `d15` (the soldier at the face: set The Iron Shields to Off) in the main checkout's `out/t-playtest-59-saves/`.
