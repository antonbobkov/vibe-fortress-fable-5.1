# T-1684 — Only the first one asked for can be paid for

**Closed:** 2026-12-25.

**Source:** [play-test 46](../../../reports/audits/2026-12-25-playtest-46.md), finding 7 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Kettlehythe held Gunnar (price 50 linen cloth) and Arne (45). The hall had 46. No `[p]` was offered, the key did nothing, and nothing said why. Arne could have been home that week.

Both prices were in the same cloth, so paying one took away the other: the hall had 0 left. It had taken 37 days of weaving.

## Why

`askedFor()` in `src/ui/panels/sorties.ts` returns the first of the held with a price. `ask()` in `src/systems/sorties/held.ts` takes the good of which the hall has the greatest share, without looking at what is already asked for another.

## How to reproduce

`k-pay` in `out/t-playtest-46-saves/`: `[r]`, `[p]`.

## What to do

1. Each of the held has his own line to click, "pay for Arne Coalhand", and the arrow keys reach the held as they reach the places.
2. What is short is said: "4 linen cloth short", with a click to an order for the rest.
3. The second price is in another good where the hall has any other to give.

## Done when

From `k-pay`, Arne can be paid for while Gunnar cannot. A test for two held at one place.
