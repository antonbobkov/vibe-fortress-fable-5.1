# T-1618 — "Allow" on gold rings in Stocks robs two graves, months later and without a warning

**Closed:** 2026-12-25.

**Source:** [play-test 41](../../../reports/audits/2026-12-25-playtest-41.md), finding 3 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Two Hillfolk barrows lay open and quiet, each with its goods inside. In summer I pressed [f] on "gold ring" in Stocks, to see what would happen. Nothing did, for the rest of summer and autumn. On Winter 14: "The barrow at (78,68,z32) is robbed again. Hillfolk standing: 1, now -4." and "The barrow at (76,25,z31) is robbed again. Its keeper is up. Hillfolk standing: 1, now -4." Haulers had carried both rings to a stockpile in the yard. The keeper killed Kolfinna Veinheart two nights later, and Egil Veinfell in spring.

Digging into a barrow asks first, and tells the price. This asked nothing, and neither line says who did it or where the goods are now.

## Why

Goods of a quiet barrow are only held by the Forbidden flag. In Stocks the flag is changed for a whole type at once (`typeCommands` in `src/ui/panels/stocks.ts`), and grave goods are not told apart there. After that they are ordinary loose goods to a hauler.

## How to reproduce

Load `S17-bandits` in `out/t-playtest-41-saves/` and play to Winter 14. In `S18-robbed-again-ambush` both rings lie at (52,46,z32).

## What to do

- Allowing a type in Stocks leaves out goods that lie in a barrow, and says so: "2 lie in Hillfolk graves and stay there: Look allows them one by one."
- Allowing one of them in Look asks as the pick does.
- The "robbed again" line names the good and its place: "…: a gold ring lies in Stockpile #1. Look puts it back [b]."

Keep the punishment as it is. It is good.

## Done when

A test allows the type and both rings stay in their graves; another allows one by Look and is asked first.
