# T-1154 — A full stockpile's freed tile sends every good without a home back through hauling at once

**Closed:** 2026-12-12, in cfe48938.

**Source:** T-1153's measurement (the reference fortress at 4×, `test/perf/reference_ticks.test.ts` on GitHub's runners) · **Size:** M · **Needs:** — · **Status:** open

## Why

After T-1153 the reference fortress's average tick is 3.8–4.2 ms on GitHub's runners (6.8 before) and the worst tick of each hour 16 ms on average (107 before), but one tick still takes 90–130 ms locally (the runners run these ticks about twice as fast), against the 20 ms worst tick of performance-budget.md. It came four times in 600 ticks (7.5 s at 4×) some 2,400 ticks after the load, past the 2,000 that `reference_ticks.test.ts` times: all ten of the fortress's stockpiles are full and about 23,600 goods have no home (`noHome`). When a full stockpile gets a free tile (a meal eaten from it), 13 § Stockpiles returns every good without a home to the "wants hauling" set (`noHomeReturns`, D-072), and the next items tick looks at each of the 24,500 again; nearly all go back to `noHome`. Each look is about 4 µs locally (`wantsHauling`, `bestFor`, `clearAside`), and T-1153 made what it could of them cheaper without changing what they decide.

## What to do

Decide the rule, then run the paired sweep:

- **Return only the goods the freed stockpile takes** (its filter, `accepts`). The others cannot use the tile. The catch: today any stockpile's freed tile also looks again, by the way, at goods whose home came back some other way, with no notice of its own. The case that matters is drink waiting for room in a barrel (`mayLieLoose` is false for drink, so it waits in `noHome` when every barrel is full); as T-1153 read the code, a barrel emptied by drinking gives no notice that returns it. Narrowing needs such a notice first (a container's room grown, `slotsGained`), or drink can wait much longer than now.
- Or **spread the returned goods over the items ticks** (a number looked at a tick, the rest kept for the next ticks, in id order). That changes when a good finds its home, not whether it does.

Either changes world hashes: run the paired sweep (agent-workflow.md § Verifying).

Also over 20 ms on a runner (46 ms), once a day: the tick of the new day, where 18 threats' renown reads 13's `portableWealth` over all 25,000 items (about 23 ms locally), the connectivity pass relabels (about 33 ms locally) and a caravan arrives. Those are other systems' daily work; look at them in the same pass if this task's fix leaves them the worst tick.

## Tests

`reference_ticks.test.ts`'s worst tick within 20 ms on a runner; a unit test where one stockpile's freed tile returns the goods the rule names and no others, and one where brew waiting for barrel room finds it when a barrel is emptied.

## Decision

The goods go back spread over the items ticks: `NO_HOME_RETURNS_PER_TICK` (1000) an items tick, in id order, round `noHome` from where the last return stopped (13 § The "wants hauling" set). Returning only the goods the freed stockpile takes was not chosen: it bounds nothing when the freed stockpile is the one most homeless goods want (a stone stockpile with 20,000 stones waiting), and it needs new notices for every home that now comes back unannounced (a barrel's room after drinking, a loose stack's room after a meal, a hospital chest's) or those goods wait longer. Spreading bounds every tick whatever is freed, changes when a good finds its home by at most a few items ticks and never whether, and needs no new notice; with fewer than a thousand goods without a home it decides as before. The brew-for-barrel-room test is moot: that path is unchanged.
