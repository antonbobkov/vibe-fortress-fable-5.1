# T-1790 — A field waits for dung that nobody can reach

**Closed:** 2026-12-26.

**Source:** [play-test 57](../../../reports/audits/2026-12-26-playtest-57.md), finding 2 · **Kind:** bug · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I looked into Cavern 1 through a hole at its corner and never opened it. Bats foul its floor. In autumn I laid out two cave farms and turned on Fertilize: "on (157 in stock)". Both stayed empty for about a month. The panel of one plot said nothing at all, and neither did the log. In Jobs [j] I found "Plant x30 waiting: 1 fertilizer, out of reach - none in stock can be reached". I turned Fertilize off, and both fields were sown within two days. Meanwhile the drink of 16 dwarves had run out, on Winter 28.

The same dung heads the list of stuck jobs all year: "Haul guano x122", "Set aside x114, no path", 268 blocked. The real ones are below them.

## Cause

07 § Fertilizer: a plot "plants without one when none is: the job does not wait". `PlantsProducer.fertilizer()` in `src/systems/plants/producer.ts` counts `items.countAvailable({ tag: 'fertilizer' })`, which does not ask whether anybody can walk there. `cancelStale` takes the second input back only while that count is 0. So with unreachable dung the job is made with it, blocked, and never made again without. The panel's "in stock" (`src/ui/panels/zones.ts`) counts the same way.

## What to do

1. A `plant` job blocked for its fertilizer is made again without it, whatever the count says. The next scan gives no fertilizer to that plot until some can be reached.
2. The plot's panel counts what can be reached: "on (0 within reach, 157 beyond it)".
3. No haul job for a thing that nobody can walk to. If that costs too much, Jobs [j] gathers them in one row at the end: "122 things lie where nobody can go".
4. An empty plot whose jobs have waited three days says why, once a season, as "short of seeds" does.

## Tests

- Dung in a sealed room, a plot with Fertilize on, seeds at hand: the plot is sown within a day.
- Dung within reach: the plot takes it, as now.

## Decision

All four, and the third in the sim itself, since it was cheap.

- **Fertilizer is counted by where one can walk.** The plot's scan asks for the units in the walkers' area of the tile (13 `countReachable`). What there is goes first to the jobs that want some and hold none, in their order, and a job left without is made again without it in the same scan. So a plot of 30 with 4 dung sows 26 without at once; before, all but 4 waited till the count fell to 0.
- **A thing no dwarf can walk to makes no haul job.** It stays in the wants set and gets its job in the tick after a way opens. A stockpile haul whose way is cut is let go within the hour. What the player marked to be dumped keeps its job: he asked for it, and Jobs says why it waits.
- **Jobs counts them at the end of its summary**, "122 things lie where nobody can go", and not in a row of the list: there is nothing to choose in such a row.
- **An empty plot says why it waits** after three days, in its panel while it lasts and once a season in the log, whatever the reason is (no farmer, no way, no seeds in reach). Presentation only.
