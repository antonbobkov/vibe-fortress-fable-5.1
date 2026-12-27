# T-1774 — The second feast and the Thane's third wish for the same table give a hall nothing to aim at

**Closed:** 2026-12-26.

**Source:** [play-test 56](../../../reports/audits/2026-12-26-playtest-56.md), finding 3; for T-1642 too · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

- The first feast was the best aim of Year 1. The second: "Last winter had one to remember. Another so soon is only a good evening, and brings nobody." I held it for want of anything else, and it filled no week.
- The Thane wished for a fine table and chair in Autumn Y1, Summer Y2 and Winter Y2, and missed it three times. By then the hall had made 26 tables, none fine. "Fine work comes half the time at skill 7; your best mason has 6", and the order goes to any mason.

## Cause

`10-dwarves.md`, *What keeps it a choice*: a great feast the winter after a great one counts as `midwinter_kept`. `whimsToDraw` (`src/systems/dwarves/whims.ts`) leaves out a wish of the last two years only while something else is possible; in a hall without honey, ivory or strong drink hardly anything is.

## What to do

1. **The second feast asks for more, and pays for it.** The winter after a great one the page asks for one thing on top: a dish of fine quality or better for everyone, or one keg of a drink that was not on last year's table. With it the feast is great again and brings newcomers in spring. Without it, as today.
2. **A missed wish comes back only when it is nearer:** the hall's best dwarf in that craft has risen a level since, or the thing can now be bought. Otherwise there is no wish that season, and the Thane says so in one line.
3. **The wish's page has one order in it:** "[o] orders it from the best mason", given to him alone, repeated until a fine one is made or the season ends.

## Done when

In a hall that held a great feast last winter, the offer names something to work for. No wish that was missed comes again with the same odds.

## Decision

1. As asked: fine meals for everyone, or twenty drinks (a keg) of kinds that were not on last winter's table. The feast remembers its drinks; an older save takes the hall's commonest for them. With it the spring has its newcomers again.
2. For a wish that names a quality, the best maker's level has to have risen, or the caravan here has to sell one. Any other wish has to have come nearer, or two years have to have passed. The first winter's wishes, which work alone meets, are free of the rule.
3. The key is `[o]`. The order goes to the hall's best at that craft whatever the workshop's own holder is, stands first in the list and goes with the season, with the wish or with him. Its poor pieces are ordinary goods.

Not touched: the Thane's advice once a season (T-1642, item 1).
