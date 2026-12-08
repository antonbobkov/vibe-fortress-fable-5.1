# T-923 — The three-year script's fortress digs with two or three picks among dozens of miners

**Source:** [T-911's work file](../archive/tasks/T-911-digs-open-for-months.md), the `T911_DIGS` traces of `three-years-p4-2` at peril 4 (runs 47716151754 on master `44102889`, 47726466027 and 47799849942 on T-911's change, 47854742986 on T-911's change rebased onto master `15636ac4`) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-911 traced the open dig jobs of `three-years-p4-2` every ten days from day 200 to day 700. In every line, the picks were the miners' limit:

- **On master** (`44102889`), up to day 250 the fortress had two picks, both held by founders in the squad. Of the nine dwarves with the mining labor, seven had no pick and left every dig to the two holders (11 § Assignment: a worker without the tool leaves the job to another with the labor who carries one). The picks grew to four by day 370 and seven by day 410.
- **On T-911's change**, from day 290 to day 700 there were 14 to 44 dwarves with the mining labor and two or three picks, all held. On day 560, 35 of 38 miners left every open dig to the three holders.
- **On T-911's change rebased onto master `15636ac4`**, every open dig from day 200 stood raised to `ROUTINE - 1`, but the far faces of the deep drifts still waited up to 522 days from their designation: from day 350 to day 560, 45 to 48 of the 47 to 50 miners in their region left them for want of a pick, and the fortress's two picks were mostly held by squad members at their duty or needs.
- The forge's `forge_pick` order keeps two picks *free* (`maintain 2`, held while a pick is free, `three_years_economy.ts`). With no pick free for months on the change's timeline, the order should have been making picks; the trace did not look at the forge.

So the digging of a fortress of forty goes at the pace of two or three dwarves, who also farm, craft and haul.

## What to do

- Trace the forge's `forge_pick` order on `three-years-p4-2` (its state, the iron it waits on, `ironHeld`) while no pick is free.
- Then have the script keep picks for its miners as a player would: picks enough for the miners it means to dig (or the mining labor only on as many dwarves as there are picks), not every dwarf on the labor with three picks among them.
- Measure with a paired sweep and the six-year probe of `three-years-p4-2`.
