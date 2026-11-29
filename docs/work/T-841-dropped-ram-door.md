# T-841 — A dropped ram should slow the door

**Source:** T-839 (marksdwarves shoot the ram), its arena · **Size:** S · **Needs:** T-839 · **Status:** open

## Why

The design's counter to the ram is "Kill one of the crew and the ram is dropped", and a player reads that as "the gate holds". It does at a built wall, which only a ram breaks. At a door it does not: 14's door rule breaks a door in its material's time for every breaker (T-822's decision), so the crew's survivor, now a plain trollkin standing beside the locked door, goes on striking it at the ram's own rate, one strike a tick, with the progress kept. In T-839's ram arena (`iron+marks`, 24 sieges against an iron gate) the marksdwarves dropped the ram in 14 sieges, and the gate still broke in 23, every one at the same tick it would have with the ram (2,680 ticks after arrival).

## What to do

- Decide what a door's break time is for a breaker without a ram. One way: a ram strike counts as two strikes (or a bare strike as half), with the material times doubled for bare hands, so a ram keeps T-822's times and a lone trollkin takes a day at wood, two at stone and four at metal (past a siege's stay). This also slows the cavern troll and every raid's trollkin at a door, so it moves raids too.
- Or: the dropped crew leave the face and do not strike it again (a narrower rule, only for the ram's pair).
- Re-run the ram arena's `iron+marks` (`T822_ARENA=1 T822_KINDS=iron+marks`, `test/perf/t822_ram_arena.test.ts`) and report the gates broken against the rams dropped; sweep paired with its base, and the defence check.
