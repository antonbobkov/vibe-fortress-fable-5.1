# T-1898 — After a feast to remember nobody came, and nothing said why

**Source:** [play-test 69](../../reports/audits/2026-12-31-playtest-69.md), trouble 5; the promise is T-1638's · **Kind:** proposal · **Severity:** medium · **Size:** S · **Needs:** the owner's word and a measurement: it changes a rule of 21 · **Status:** open

The feast's page says "One to remember keeps spirits up till spring, and brings more newcomers then." The hall worked ten days for one and had it. On Spring 1: "No immigrants this season: no one set out this time." T-1638 had decided that "the promise is true": the wealth no longer stands in its way, but the draw of luck still does. A wave comes on 700 of 1,000, 200 more after a great feast, and something for reputation (`src/systems/immigration/index.ts`, `FEAST_WORD_PERMILLE`), so about one great feast in ten brings nobody.

**To choose from:**

1. After a great feast the draw is not asked: a wave always comes. My pick. It touches one spring in ten of the halls that hold a great feast, so the effect on the numbers should be small; the paired sweep has to show it.
2. The rule stays and the page says "makes newcomers more likely in spring".

The same line has a second side. "No one set out this time" also came on Autumn 1, after a summer spent on the 6,000 the hall was told it needed. The goal was met, nobody came, and the line does not say that the goal was met. "The hall is wealthy enough. Nobody set out this season; they may in the next." would do.

**Check:** a unit test: a great feast and a seed whose draw fails: a wave comes in spring (or, with 2, the page's words).
