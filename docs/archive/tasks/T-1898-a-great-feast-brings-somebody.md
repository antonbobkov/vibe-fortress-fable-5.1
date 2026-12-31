# T-1898 — After a feast to remember nobody came, and nothing said why

**Closed:** 2026-12-31.

**Source:** [play-test 69](../../../reports/audits/2026-12-31-playtest-69.md), trouble 5; the promise is T-1638's · **Kind:** proposal · **Severity:** medium · **Size:** S · **Needs:** — · **Status:** done

The feast's page says "One to remember keeps spirits up till spring, and brings more newcomers then." The hall worked ten days for one and had it. On Spring 1: "No immigrants this season: no one set out this time." T-1638 had decided that "the promise is true": the wealth no longer stands in its way, but the draw of luck still does. A wave comes on 700 of 1,000, 200 more after a great feast, and something for reputation (`src/systems/immigration/index.ts`, `FEAST_WORD_PERMILLE`), so about one great feast in ten brings nobody.

**To choose from:**

1. After a great feast the draw is not asked: a wave always comes. My pick. It touches one spring in ten of the halls that hold a great feast, so the effect on the numbers should be small; the paired sweep has to show it.
2. The rule stays and the page says "makes newcomers more likely in spring".

The same line has a second side. "No one set out this time" also came on Autumn 1, after a summer spent on the 6,000 the hall was told it needed. The goal was met, nobody came, and the line does not say that the goal was met. "The hall is wealthy enough. Nobody set out this season; they may in the next." would do.

**Check:** a unit test: a great feast and a seed whose draw fails: a wave comes in spring (or, with 2, the page's words).

**Decided:** way 1, by the orchestrator.

## What was done

- In the spring after a great feast the draw is not asked (21 § Evaluation; `FEAST_WORD_PERMILLE` is gone). What else keeps a wave away still does, the hall's spirit, its cap and what stands in the way in, and the season's line says which.
- When nothing keeps them away the Population panel says "Word of the feast: newcomers will come this spring, whatever the wealth".
- A wealth goal that was met with nobody coming: "No immigrants this season: the hall is wealthy enough (8,379 of 8,000 ☼), but no one set out. They may come another season."

**Tests:** `test/unit/immigration/t1898-a-great-feast-brings-somebody.test.ts` (each part taken out fails one); `t1584-feast-word.test.ts` now expects the sure wave.
**Seen** in the browser at 1920x1080 in graphics mode, in the hall of play-test 69: with a great feast (set by hand in its save) six came on Spring 1 of Year 3, where nobody had; without one the new line stood in the log.

## Measured

`test/perf/t1898_feast_wave.test.ts`: the scripted hall, lent the seats and meals that make every midwinter feast great, played with the rule (`sure`) and with the draw (`draw`). Intervals are the middle 95 of 100 of 10,000 draws of whole halls.

- **How many springs change** (run 52949699023, the 12 halls of the base, five years): 2 of 48 springs after a great feast. 39 brought a wave; in 9 the hall was at its cap.
- **What it does where it changes one.** Halls picked by their failed draw, each against itself. Two runs, both whole: 17 changed halls in run 52949699023 and 24 in run 52972139358, 41 together.
  - Dwarves: +10.4 a season later [+9.5, +11.2], +7.9 after two years [+5.4, +10.7].
  - Food, the least of the season for each dwarf: 20.6 units against 34.2 in the first season, −13.6 [−21.8, −8.6]; −4.5 after two years [−8.7, −0.6]. No hall had a day without food in either arm.
  - Drink for each dwarf: −3.8 in the first season [−4.8, −3.0]. Days without any: 3 against 3, in one hall and in two.
  - Deaths after that spring: 268 against 254, +0.3 a hall [−2.2, +2.2]; for 100 dwarf-years −2.1 [−6.7, +1.4]. More in 16 halls, the same in 11, fewer in 14.
- **Hard regions, asked twice.** In the first run the four changed halls of peril 3 and 4 lost 38 dwarves against 10. That split was made after seeing the data, so a second run was planned (commit 3b63188a5) of 26 fresh halls of peril 3 and 4, 24 of which changed: 217 against 224, −0.3 a hall [−4.5, +2.7]. The first run's difference did not come back. One hall weighs heavily there (`p4-57`, 19 against 56): without it, +1.3 [−0.6, +3.1]. So a small rise in deaths in hard regions is not ruled out.

**Not explained:** in `three-years-p4-80` with the rule, eight dwarves died of thirst on days 433 to 435, more than a year and a half after the wave, while the hall had drink in stock (never under 1.9 for each dwarf that season). It did not happen with the draw. The cause was not looked for.
