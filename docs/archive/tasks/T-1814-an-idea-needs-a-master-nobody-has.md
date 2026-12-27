# T-1814 — An idea needs a master that a played hall never has

**Closed:** 2026-12-27.

**Source:** [the unmeasured](../../../reports/audits/2026-12-27-the-unmeasured.md), row 4 · **Kind:** balance · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Inspiration comes to a dwarf of level 12 in a making skill. The script's halls have one: 18 of 28 by Year 3 or 4, and then an idea or so a year. The halls of the play-tests do not. Of 18 saved halls of Years 1 to 9, two had a master, both from before the save. The best maker of the others had level 5 to 7, also in the hall of 105 dwarves in its ninth year, whose fighters stand at 20 in seven skills.

So a player who does not set one dwarf to one bench for two years never sees a rule that has a page of the wiki, a panel and six sources of design.

## Cause

In a played hall every dwarf has every labor, so the work of a bench goes round the hall, and nobody grows. The script makes trade crafts by the hundred with one crafter.

## Ideas

1. The player is told of it: a hint in Year 2 or 3, "nobody here masters a craft: give the forge to one dwarf", with the key.
2. A bench keeps its hand: of two dwarves as near, the one with the higher level takes the job. This helps quality too. Look first at 11 § Assignment, which may weigh it already.
3. The level goes down to 10 or 9. Alone it does not reach a hall whose best has 6.

**My pick: 2, then 1.**

## Done when

In saved halls of the play-tests played on for two years, or in the next play-test that is told nothing of it, somebody has an idea by the end of Year 4.

## What was built

**A bench keeps its hand** (11 § Assignment): an open bench job is kept for the best hand who could come, 200 ticks, or 600 and through his night when a `maintain` order still has half its stock; then 100 for the second hand; then for anybody. The Workshop panel says "any, Njal E. first".

**Ideas from level 7, from Year 3 on** (10 § Inspiration), not within two seasons of the hall's last; masters of 12 as before. The rule alone does not reach 12. A played hall does not work enough for it: all the hall's work in its best making skill comes to some 2000 to 4000 experience by Year 3, and level 12 asks for 5160. Of 26 runs of the play-tests in Year 3, a hand with 70 to 75% of the hall's work, as measured below, would stand at 7 or more in 14 to 19, at 8 or more in 9; the nine had a skilled newcomer. So 8 or 9 would not do.

**A hint in the autumn of Year 2** (`hint_master`), in a hall of 12 or more with nobody at level 5.

### Before and after

Six halls of the script, five years (`measure.yml` 52105406365), means:

| | Year 1 | Year 2 | Year 3 | Year 4 | Year 5 |
|---|---|---|---|---|---|
| Share of a craft's work done by its first hand | 57 to 65% | 38 to 54% | 33 to 49% | 32 to 52% | 33 to 56% |
| Bench jobs a year | 502 to 441 | 1058 to 932 | 1367 to 1225 | 1295 to 1272 | 1341 to 1280 |
| All jobs, a dwarf a day | 3.3 to 3.3 | 2.3 to 2.5 | 2.4 to 2.3 | 2.5 to 2.2 | 2.9 to 2.6 |
| How long a bench job waits, ticks | 627 to 829 | 324 to 492 | 244 to 369 | 199 to 325 | 175 to 300 |
| Fine work or better | 10 to 9% | 11 to 21% | 17 to 36% | 19 to 48% | 22 to 62% |
| Masterworks | 0 | 0 | 34 to 17 | 115 to 125 | 148 to 342 |
| Wealth, thousands | 19 to 15 | 59 to 70 | 93 to 121 | 123 to 180 | 180 to 333 |
| Renown | 10 to 9 | 52 to 45 | 106 to 109 | 204 to 192 | 350 to 387 |

- In the first four seasons, with seven to twenty dwarves, a dwarf does as many jobs a day as before (4.9, 3.4, 2.5, 2.2 before; 4.8, 3.6, 2.6, 2.2 now). One of the six halls lost two of its seven to a raid in its first summer; the mean of Year 1 has that in it.
- The masterworks are the cook's: his level at the end of Year 5 is 18 to 20 where it was 9 to 14. In the script one dwarf has always done the trade crafts, so its crafter reached 20 before too.
- Saved halls (52109455784): the first hand's share goes from 9 to 20% to 58 to 98%. Bench jobs 559 to 437, 563 to 549, 560 to 534 a year in one hall, 611 to 565, 666 to 571, 530 to 465 in the largest, 231 to 238, 233 to 242, 244 to 233 in a third. The dead are as many (215 and 219 in 14 pairs; a fifteenth pair lost its whole hall in one of the two).
- Wealth nearly doubles by Year 5, for a master's meal is worth much. Renown, and with it the raids, grows by a tenth: as many came: 336 raiders in Year 5 before, 306 now, in 29 and 28 parties. The six halls lost 29 dwarves in five years before, 25 now.

### Ideas

The same six halls of the script (52112920825): the first idea comes on day 227 to 233 (Year 3) in five and day 398 (Year 4) in one; 33 ideas in the eighteen hall-years from Year 3 on, 1.8 a year, at most 3; eight great works made. Without the hall's rest there were 39, up to 5 in a year (52109455784). Under the rule for masters of 12 five halls had a first idea on day 255 to 315 and one had none, for the script has one crafter; the change is for the halls that have none.

The best hands at the end of Year 5: smith 5 to 8 in the halls that forged that year (up to 10 before it), mason 7 to 10, brewer 7 to 8.

**What this does not show.** Eight runs of four saved halls, two years on with nobody at the keys, had two ideas, both a leatherworker's in one hall: nobody orders a chair or an axe there, so no maker grows. That a hall with a player in it has its first idea in Year 3 or 4 is reckoned from the experience in the saves (above), and the next play-test has to show it.

### Gates

CI 52116868508: checks, unit 2 to 4 and e2e (70 passed) green; unit 1 with two failures of 2432, both in the scenarios' own luck, mended after it and run here alone. *homestead_year* wanted three milk at once from a cow that gives one in four days, while loose milk keeps for five: two are laid in. *pp_runecraft* stationed its caster on the first tile north of the wagon, behind a workshop, where he saw no raider: the tile with the best view is taken. On ten further seeds its raid got its emberbolt with the rule and without it alike.
