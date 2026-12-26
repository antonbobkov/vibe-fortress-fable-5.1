# T-1716 — Soldiers go on a break and to bed while raiders are on the map

**Closed:** 2026-12-26.

**Source:** [play-test 49](../../../reports/audits/2026-12-26-playtest-49.md), finding 3 · **Kind:** fault · **Severity:** high: it is the difference between ten dead and none · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Three squads on Active, 15 to 18 soldiers, and an ambush of eight in front of the door.

- **Autumn 2, Year 4** (older build e47b2873e): the first of ours died at 09:00, the first goblin 28 hours later. Ten dead, the Thane among them.
- **Winter 9, Year 3, replayed** on the newer build ab2a5c2aa, which has T-1696: "3 going to help Unn S.", then "3 too few to go to Unn S." The panel shows why: five to nine of the 15 are "on a break", "drinking", "going to bed" or "asleep". Unn died at the same hour as before. The first goblin fell six hours later.
- **With a kill order for every goblin, given at once**, the same soldiers killed eight of eight twice (Winter 21, Year 4; Winter 26, Year 5), the second time without a loss. In a siege, stations and the Hearth alert held against more than 80.

So the soldiers are good enough, and only the kill orders call them from their beds. A player who knows only "Active" loses.

## Cause

The panel's states come from `src/ui/panels/military.ts` (near line 211): any need, comfort and joy too, reads as "on a break". The needs of an Active soldier are not held back while a raid is on the map, and `src/systems/combat/to-comrade.ts` counts only those who are free, then finds "too few". I did not follow which needs are let through.

## How to reproduce

`b12-wi7` in `out/t-playtest-49-saves/`: set the three squads to Active, alert Watch, and step to Winter 9.

## What to do

While raiders who have shown themselves are on the map, a soldier on Active takes no break for comfort, joy or company, and does not go to bed unless he is worn out. Hunger and thirst go on as they do. One who is asleep is woken by the banner's alarm. If that is too much, let the banner say it: "6 of 15 are resting: [S-k] calls them all."

## Done when

In the save above at least eight of the fifteen reach Unn or the raiders within two hours.

## Built

The rule is 16 § Squads, *Up for a raid* (`src/systems/combat/raid-watch.ts`, read by `src/systems/dwarves/brain.ts`).

- The cause: a squad on Active with no station, patrol or order let every want through, and the bed too, unless a foe stood in the soldier's own sight.
- While raiders who have shown themselves are on the map, a soldier on Active takes no break, and sleeps only at the critical mark (90). Hunger, thirst and wounds go on. So it is for every squad under Watch, as with *going to help*.
- The alarm fetches them from bed, bench and talk; not from a meal.
- It ends when the raiders are gone or senseless. After six hours without a blow, or a day after the alarm, they rest by turns, half of the fit on duty. A new party, or a blow after a quiet time, is a new alarm.
- Thieves never count, seen or not. Nor do wild animals, or a beast that nobody fights.
- In save `b12-wi7` the ambush of Winter 9: 11 to 15 of the 15 soldiers on duty from the first hour, before 6 to 10.

### Measured

Run 51948684579 (`test/perf/t1716_up_probe.test.ts`): 12 seeds of the three-year script at five shifts each, 60 halls, their first year with the rule off and on, squads on Active in danger. The error is by seed, since the five shifts of a seed are kin.

| 60 halls | off | on | a hall |
| --- | --- | --- | --- |
| dwarves dead | 454 | 445 | -0.15 ± 0.23 |
| of them by a foe | 393 | 391 | -0.03 ± 0.24 |
| soldiers dead | 271 | 288 | +0.28 ± 0.24 |
| of them by a foe | 231 | 252 | +0.35 ± 0.23 |
| others dead | 183 | 157 | -0.43 ± 0.22 |
| raiders killed | 110 | 145 | +0.58 ± 0.15 |
| soldiers' mood in danger | 57.4 | 54.0 | |
| tired in danger | 2.0% | 6.0% | |

At peril 2 (30 halls): dwarves dead 114 and 107, soldiers 72 and 90, others 42 and 17. At peril 3: 340 and 338, 199 and 198, 141 and 140. The split into soldiers and others was looked at after the totals.

**It saves no lives.** What is sure is that a third more raiders fall. At peril 2 it looks as if soldiers die in the place of others, which is not proven.

Save `b12-wi7` at ten shifts of up to 270 ticks, five days each, off and on: raiders showed themselves in five of the ten. The first of ours, one in each, dies at the same tick with the rule and without. Dwarves dead 5 and 5, soldiers dead 0 and 0, raiders killed 2 and 8, soldiers wounded at the end 4 and 23. So the soldiers now fight, and the one caught outside is dead before they come. The guess above, "the difference between ten dead and none", does not hold for this rule.

Kept: it does no harm that shows in the deaths, and the hall in the save fights back. If the wounds are thought too dear, take out the commit e0da534ae.
