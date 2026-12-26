# T-1691 — A camp taken buys peace, and hardly anybody will know

**Closed:** 2026-12-25.

**Source:** [play-test 46](../../../reports/audits/2026-12-25-playtest-46.md), finding 8 · **Severity:** to decide · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Taking Wind's Rib in Spring of Year 4 saved my hall. The horde with the ram that killed 18 of 20 on the same day in two other runs did not come. It is the best reason to raid goblins, better than any goods, and it stands in one of ten lines on the send screen.

A rich hall can have it for ever. Fifty-seven dwarves in steel take a camp without a scratch, and two camps a year keep all scheduled raids away.

It is said a little wrongly in two places. During the quiet the send screen still warns "Goblin raiders may come here while they are away." And "No goblin raid will come here" does not say that ambushes, thieves and bandits still do.

## How to reproduce

`out/t-playtest-46-saves/`: `o-su` against `w-sp22` (the same spring with and without the raid); `B-su28` (the rich hall); `f-au16` (the warning during the quiet).

## What to do

Own pick:

1. On the send screen of a goblin camp, first in the third column and in green: "If we take it: no goblin raid until Day 16 of Spring."
2. The second camp taken within a year buys one season, the third none: "The goblins are used to it by now."
3. The two lines above put right (`raidsMeanwhile()` in `src/ui/sorties/send-words.ts`).

## Done when

The three lines read true from the saves named, and a test holds the shorter quiet.
