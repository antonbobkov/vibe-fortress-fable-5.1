# T-923 — The three-year script's fortress digs with two or three picks among dozens of miners

**Closed:** 2026-12-07, in 95320d89.

**Source:** [T-911's work file](T-911-digs-open-for-months.md), the `T911_DIGS` traces of `three-years-p4-2` at peril 4 (runs 47716151754 on master `44102889`, 47726466027 and 47799849942 on T-911's change, 47854742986 on T-911's change rebased onto master `15636ac4`) · **Size:** M · **Needs:** — · **Status:** open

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

## What the trace found

The six-year probe's `T911` line now also carries the forge (`forge923`): its orders with their runnability and a maintain order's stock, its job, the free iron bars, the picks free, `ironHeld`, the strong squad's paused orders and `steelOwed`, and since the last line what the forge made and skipped. Run 47982812138, `three-years-p4-2` at peril 4, days 200 to 700, at `28878992` (master `cb5c15f7` with the trace).

- **The forge made no pick in 470 days.** The fortress had its founders' 2 picks from day 200 to day 670, while the miners grew from 9 to 41. On no line was a pick free for long.
- **The pick order stood last.** From day 250 the strong squad's rule ran with `steelOwed` true to the end, and the twelve maintain orders it pauses were off the forge. The forge's list was the kit's once orders (iron bolts and crossbows, steel mail, helms, shields and swords), each put first as it was added, and the standing `forge_pick` order (keep 2 free) last. A workshop works its first runnable order (12 § Operation).
- **The iron went to the kit.** Iron bars were free on some lines (11 on day 300, 10 on day 600), and the pick order was runnable then, but the kit orders above it took them: bolts, crossbows, mail shirts, greaves and helms. From day 350 to day 480 no iron bar was free at all (the smelter's steel takes the iron).
- **Not `keepIronForSteel`.** It returns early under the strong squad's rule, and `ironHeld` stayed empty.
- **The squad.** On this timeline the two pick holders were mostly outside the squads (the strong squad's rule takes the mining labor off its soldiers). On T-911's timeline they were founders in the militia, which keeps its picks through duty and drill (11 § Assignment). Either way the miners outside the squads had no pick.

## Decisions made in the work

- **A script change, no rule change.** `keepPicks` in `three_years_economy.ts`, called daily from `checkEconomy` after `raiseWaitingDigs`.
  - The player keeps one pick for every `MINERS_PER_PICK` (6, *unmeasured*) dwarves with the mining labor outside the squads, at least `PICKS_KEPT` (2), and never more than those miners.
  - A pick a squad member carries does not count: a soldier keeps its tool through its duty (11 § Assignment).
  - Short of that, a once `forge_pick` order for the shortfall (iron) stands first at the forge. A kit order put first since is put behind it again at the next day's look. It is not added again while it stands.
  - Not while the first squad is being armed (`armingSquad`): that kit comes first.
- **The mining labor stays on every immigrant.** A miner without a pick leaves digs to the holders and does nothing else differently; the picks were the limit.
- **The picks come before the kit.** A pick is two iron bars; six more picks for forty miners cost twelve bars against the kit's steel. The deep drifts are the ore that steel is smelted from.
- **No fun feature.**

## Measurements

At `24b9f30c` (branch `t923-picks`) against `28878992` (master `cb5c15f7` with the trace).

- **Six-year probe, `three-years-p4-2` at peril 4, breakers on** (deaths / living at each year's end):

  | Run | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 |
  |---|---|---|---|---|---|---|
  | Base `28878992` (47982812138) | 1 / 17 | 1 / 21 | 3 / 37 | 5 / 67 | 10 / 74 | 21 / 68 |
  | Change `24b9f30c` (47990140172) | 1 / 17 | 1 / 21 | 4 / 46 | 13 / 72 | 13 / 71 | 7 / 76 |

  - Both turn back every siege. Base: the Year 4 siege of 34 and the Year 6 siege of 40 (21 dead in Year 6). Change: the Year 4 siege of 35 and a Year 5 siege of 40. Deaths 41 to 39 over six years, living at the end 68 to 76. One timeline, not a verdict.
- **The picks** (`T911` lines every ten days, days 210 to 700):
  - Base: 2 picks on every line, 0 forged, among 9 to 41 miners.
  - Change: 4 picks by day 200, 5 by day 440, 7 by day 500 and 8 from day 530 (7 forged in all), a mean of 6.9 from day 400, among 9 to 45 miners. The pick order waited first at the forge for iron on most lines from day 350, the kit behind it.
  - Digs done 1,352 to 1,449; the open digs summed over the lines 708 to 495; the oldest open dig (days 210 to 700) at most 173 days to 153.
  - On this base the deep faces did not wait as on T-911's timeline (up to 522 days): from day 310 the oldest open dig was at most 132 days old on the base and 109 on the change, and the `tool` verdict (every miner in reach without a pick) was rare on both (3 and 16 dig-lines).
- **CI** (run 47990143566 at `24b9f30c`): pass. Unit 5,565 in four shards; e2e: 47 passed.
- **Local**: lint, typecheck, content, strings, interface and docs checks pass. vitest `t923-picks-for-miners` passes, and fails without the change (`keepPicks` a no-op): 2 of its 3 tests.
- **Sweep, defence and instrument**: batched on master (testing-strategy.md § Judging a change by its paired seed-shifts, Batched judging).
