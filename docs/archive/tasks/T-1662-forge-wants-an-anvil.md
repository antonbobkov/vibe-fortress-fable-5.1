# T-1662 — Nothing says that a forge wants an anvil, until the forge has been studied

**Closed:** 2026-12-25.

**Source:** [play-test 44](../../../reports/audits/2026-12-25-playtest-44.md), finding 2 · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I wanted a pick of our own from the first day of the year. The game took me along: ore, then ten bars for the study of the forge, then "Yrsa Forgeheart has worked out the forge at the mason's workshop. **The hall can now build one.**"

It could not. The forge costs an anvil. An anvil is made only at a forge, by a further study. Only the Mountainhome brings one, in spring, and its caravan had left a week before. So there was no forge that year, and nothing to do with 38 bars.

Asked directly, the game is honest: Build says "1 anvil + 3 blocks (no anvil)", and the requests panel says "no Hillfolk caravan brings it". But nobody asks for an anvil before he knows that he wants one.

## Why

- The "Balanced" embark has no anvil. Only the Miner's Guild and the Warband take one.
- `announce.study_completed.workshop` in `src/ui/strings.ts` ends with "The hall can now build one" for every workshop, whatever it costs.
- The study's own entry in Orders names what a trial uses, not what the workshop will cost.

## How to reproduce

`d-sp24` in `out/t-playtest-44-saves/`: run two days, the line comes. Then [b] [w], Forge.

## What to do

1. The study's entry says what the workshop will cost and what of it is missing: "Then a forge takes an anvil, and we have none: only the Mountainhome brings one, in spring. [c] asks for it."
2. "The hall can now build one" only when it can. Else: "It wants an anvil, and we have none."
3. In a hall with no anvil, the first line about a Mountainhome caravan on its way, or the first hint about metal, says it too. A player must know it **before** that caravan has gone.

## Done when

A player who orders the study of the forge in a hall without an anvil reads that word in the order itself. A test holds the two forms of the line.

## Decision

Done as asked, in more places than one: the study's row in Build, its lines in the Workshop panel and in Orders, the notice as it is ordered, and the line as it is done. The rule is general (an input made only at workshops that want one, none built, brought by one people alone); today the anvil is the only such thing. A new hint, `hint_anvil`, comes in the last nine days of winter and until the caravan's first day in spring, only in a hall with no forge, no anvil and none asked for.
