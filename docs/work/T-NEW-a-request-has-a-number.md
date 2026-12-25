# T-NEW — One cow asked for, fourteen brought

**Source:** [play-test 45](../../reports/audits/2026-12-25-playtest-45.md), finding 5 · **Severity:** to decide · **Size:** S · **Needs:** the owner's word · **Status:** open

## What was seen

I asked the Hillfolk for a cow and a goat. They came with 14 cows and 3 goats in crates, 1,343 of price, of which I could use one each. I asked the Wildwood for honey and beeswax, both on "low". They brought 120 honey and 187 beeswax, 1,779 of price, against a whole shelf of crafts worth 421.

It is a very good joke the first time. It also means that little else fits in the caravan, so asking for one thing costs the choice of all others.

## Why

`REQUEST_SHARE` of the caravan's value goes to what was asked, however few the wishes (`docs/02-systems/20-trade-and-caravans.md`, Requests). The panel has a priority and no number.

## How to reproduce

`su11b` and `au16b` in `out/t-playtest-45-saves/`.

## What to do

- **A.** Leave it and count it among the fun: they mean well.
- **B.** A number beside each request, "about how many", 1 to 99, and the merchants keep to it roughly.
- **C.** (my pick) No number: three words in place of the priority, "one or two", "a few", "all you have". Whoever says nothing gets "a few". The fourteen cows then come only to the player who asked for them.

## Done when

The owner has chosen.
