# T-1848 — The picks go to the wrong hands

**Closed:** 2026-12-28.

**Source:** [play-test 62](../../../reports/audits/2026-12-28-playtest-62.md), finding 1 · **Kind:** bug · **Severity:** medium (it is the first hour of a new game) · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A new hall with the default party. Nori is a miner (Mining 5), Ulrik the carpenter (Mining 2, Woodcutting 5). All labours are on. On the first day Nori took the axe and Ulrik took the second pick. So the carpenter dug and the miner stood about: some 8 tiles of rock in a day and a half, and 20 a day once each had his own tool. 72 digs waited on Spring 7.

I turned Mining off for Ulrik. He kept the pick, for good.

The Jobs panel said two things at once: "2 picks: 2 are with dwarves at other work (hauling)" and "the only pick is with Jorunn. The other mining dwarf has none: make or buy another pick".

## Cause

- The first who comes for a job that wants a tool takes the tool; his skill beside the others' is not asked.
- `src/systems/jobs/items-adapter.ts`, `dropUnusedTools`: a worker keeps a pick or an axe while Mining *or* Woodcutting is on. With Mining off and Woodcutting on he keeps the pick. `dropToolsOfTheUnable` has the same rule.
- T-1844 gives newcomers their own trades, but only in a hall of 20 grown dwarves or more. The party of seven is as it was.

## Ideas

1. A pick stays only with a dwarf who has Mining on, an axe only with one who has Woodcutting on.
2. While tools are fewer than hands, a dwarf leaves the free pick to an idle one who digs clearly better and has none. The same for the axe.
3. The default party starts with its trades set: the two miners do not fell, the carpenter does not mine.
4. The Jobs panel says one of the two lines, the true one.

**My pick:** 1, 3 and 4. Idea 3 is the cheap one and mends the first hour alone.

## Done when

In a new game with the default party and no key pressed in Labors, both picks are with the two miners by the end of Spring 2. A dwarf whose Mining is turned off puts the pick down, whatever his other labours.

## How to reproduce

`s01-sp7-carpenter-digs` and `s02-sp11-two-picks` in the main checkout's `out/t-playtest-62-saves/`: [u] and the cards of Nori and Ulrik, then [j].

## Decision

Ideas 1, 3 and 4, as picked.

- **Whose tool it is.** A pick goes with Mining, an axe with Woodcutting. Who has that labour off puts the tool down, whatever his other labours; not while the job in his hands uses it. Who has both on keeps what he holds and changes it only for a job that needs the other, as before.
- **The founders' trades.** A tool trade is left to those of the party who are skilled at it, when they are as many as the tools in the wagon, or when the dwarf is skilled at the other tool trade. It is written as T-1844's trades left to better hands, so whoever left it takes it up again when the last good hand dies.
- **The Jobs panel.** One count of the tools for both lines. Tools that lie free with nobody to take them are said, with what helps.

**Measured.** Four halls, one plan (a stair, a hall of 19 × 19, twenty trees), no key in Labors: 716 tiles dug by Spring 7 with the mend, 668 with every labour on (+7%; 141 to 202 a hall against 136 to 185). The picks were with the two miners and the axe with the carpenter from the first day in all four; without the mend in none. From this play-test's own save of Spring 3, tools in the wrong hands, 97 tiles in four days against 74 (+31%). In a hall played in the window all 160 tiles were dug by the end of Spring 6.
