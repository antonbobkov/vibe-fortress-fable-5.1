# T-1128 — Longer stretches of work between sleeps and meals

**Closed:** 2026-12-12, in 8e3d27e4.

**Source:** the owner's play-test (2026-12-12): "Sleeping feels too frequent - can we adjust? It's okay if it's less realistic. There should be longer periods of work between sleep/food." Measured in [the pacing measurement](../../../reports/audits/2026-12-12-sleep-food-pacing.md) · **Size:** M · **Needs:** none · **Status:** open

## Why

In the three-year fortress's first year a dwarf went about 15 hours between two sleeps, with 7 of them at work, about 55 hours between meals and 36 between drinks. Sleep errands took 27% of a dwarf's time, eating and drinking 20 to 25%, work 33 to 39%. A dwarf seen on the map was off to bed again soon after it got up.

## Decisions

- **An owner-approved trade-off: realism for play.** The owner accepts a less realistic day for longer stretches of work. Dwarves sleep about every day and a third, eat about every four days and drink about every two and a half; each errand is as long as before or longer. Logged in [fun-features.md](../../fun-features.md) as "Long days at the bench".
- **Rates (10 § Needs).** Hunger rises 0.5 an hour (was 1), thirst 0.8 (was 1.6), rest 2 awake (was 5) and falls 10 an hour on the sleep errand on a bed of 100 (was 15). Want and critical thresholds, reliefs, `STARVE_DAYS`, `DEHYDRATE_DAYS` and `SLEEP_HOURS` are unchanged. A dwarf wants its bed after 30 hours awake (was 12), a meal after 100 (was 50), a drink after 63 (was 31). The sleeping rate is slowed less than the waking one, so a sleep from the want threshold lasts six hours (was four): fewer, longer nights.
- **The bedtime (10 § Sleeping).** `sleepStartHour` sends a dwarf to bed only with rest above `SLEEP_NEED_MIN` (40; was a bare 20 in the brain), twenty hours awake; otherwise it works on to its want threshold. Without this the bedtime alone would put every dwarf to bed each day after eight hours awake.
- **Consumption halves.** One unit is eaten or drunk per errand, so twice as long between them is half the food and drink: 0.24 food and 0.38 drink per dwarf-day by the rates (was 0.48 and 0.77). The presets and content are not changed; the balance model, the embark rules of thumb and the farm and still sizes say the new figures. A fortress is easier to feed; that is part of the trade-off.
- **The sulk clip keeps its smashed piece.** With dwarves elsewhere at the day's turn, the four nearest the played-halls hall no longer held one who breaks something; the `sulk` scene now puts the nearest such dwarf in the fourth place when none of the four would (`tooling.md` § the clip recorder's scenes).
- **Starvation, thirst and exhaustion stay.** With no drink thirst reaches 100 in about five days and damage follows `DEHYDRATE_DAYS` later; with no food hunger reaches 100 in about eight days and `STARVE_DAYS` later; a dwarf kept from sleep reaches its critical rest after 45 hours and passes out after 50. With no bed it sleeps on the floor as before.

## Spec

10 § Needs (the table), § Sleeping (the bedtime, the sleeping rate), § Tuning constants (`SLEEP_HOURS`, `SLEEP_NEED_MIN`); `creature-brains.md` (the sleep schedule); `balance.md` § Needs and consumption, § Food chain, § Drink chain; `embark-catalog.md` (Balanced, Rules of thumb); `balance-status.md` (time shares, sleep, food and drink rows); `acceptance-tests.md` (`dw_needs` over six days); `tooling.md` (the `sulk` scene); `fun-features.md`.

## Tests

`test/unit/dwarves/sleep-food-pacing.test.ts` (the hours to each want threshold, a six-hour sleep, the bedtime below and above `SLEEP_NEED_MIN`, thirst still kills with nothing to drink); `test/unit/dwarves/needs.test.ts`, `t551-making-do-beds.test.ts` and `t848-dwarf-likes.test.ts` (its hashes without likes) updated to the new rates; the `dw_needs` and `t195_train_needs` scenarios count meals and drinks at the new rates; `t745-shut-in-thirst`, `t521-hunter-joins-squad` and `t803-stone-advice-dug-fortress` made independent of the timeline the rates moved. `test/perf/pacing_probe.test.ts` measures the stretches and shares (`PACE_PROBE=1`, run on GitHub through `measure.yml`'s perf suite).

## Gates

lint, typecheck, docs, strings, interface, content; unit render, ui, golden; CI with e2e. World hashes and the graphics dwarf-view goldens move (needs shown); render goldens unchanged.

## Closed (2026-12-12, branch t-sleep-food-pacing)

Done as decided above. Before and after on the three-year fortress, days 28 to 112 (probe runs 48993284643 and 48993294144): between sleeps 15–16 → 31–34 hours (work in it 7–8 → 19–20), between meals 53–58 → 102–109, between drinks 35–36 → 66; sleep 26–27% → 17% of the day, eating and drinking 19–25% → 10–11%, work 33–39% → 43–45%. CI run 48998672618 green (e2e: 59 passed). The paired twenty-seed sweep was not run on the branch: it is the orchestrator's (master after merge, or a batch).
