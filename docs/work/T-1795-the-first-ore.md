# T-1795 — A new hall digs for ore all year and finds none

**Source:** play-tests [42](../../reports/audits/2026-12-25-playtest-42.md), [48](../../reports/audits/2026-12-25-playtest-48.md) and [57](../../reports/audits/2026-12-26-playtest-57.md) · **Severity:** high: without metal most of the game stays shut · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Four first years, four halls without ore. Play-test 42: "I dug blind and found none all year." Play-test 48: some 60 tiles of tunnel in one hall and 40 in the other, none. Play-test 57: some 250 tiles in the place the game offers first, none; all its metal came from a raid. "A beginner may take that for his own mistake."

The hint (`hint_ore`, T-1642 item 2) says which of the rocks seen so far may hold iron and copper. It does not say where to dig, and nothing in the rock does.

## What to do (own pick)

1. **Measure first.** On thirty standard worlds, at the place offered first and at three others: how far from the wagon the nearest iron, copper and tin ore lies, on which level, how big the veins are, and how many tiles of tunnel a plain search takes (a straight corridor on one level; two levels; a stair down with a look at each).
2. **The rock says that ore is near.** A miner who digs within some tiles of a vein notices it: a stain, a green crust, a heavy stone. One line that names the ore and the side it lies on, better the nearer it is and the better the miner; once for each vein. So a search is a trail and not a lottery. The tile is marked, so that the player finds it again.
3. **A plain place to begin:** what the hint and the tutorial's end say of the first search: how deep, how long a tunnel.
4. Worlds do not change (no world hash moves). If the measure says that some places have no ore within reach at all, say so on the world map's page instead ("Ores").

## Done when

A beginner who digs a corridor of 60 tiles on a level of the right rock has a line about ore in nine of ten halls, and the ore itself with 30 more.
