# T-841 — A dropped ram should slow the door

**Source:** T-839 (marksdwarves shoot the ram), its arena · **Size:** S · **Needs:** T-839 · **Status:** open

## Why

The design's counter to the ram is "Kill one of the crew and the ram is dropped", and a player reads that as "the gate holds". It does at a built wall, which only a ram breaks. At a door it does not: 14's door rule breaks a door in its material's time for every breaker (T-822's decision), so the crew's survivor, now a plain trollkin standing beside the locked door, goes on striking it at the ram's own rate, one strike a tick, with the progress kept. In T-839's ram arena (`iron+marks`, 24 sieges against an iron gate) the marksdwarves dropped the ram in 14 sieges, and the gate still broke in 23, every one at the same tick it would have with the ram (2,680 ticks after arrival).

## What to do

- Decide what a door's break time is for a breaker without a ram. One way: a ram strike counts as two strikes (or a bare strike as half), with the material times doubled for bare hands, so a ram keeps T-822's times and a lone trollkin takes a day at wood, two at stone and four at metal (past a siege's stay). This also slows the cavern troll and every raid's trollkin at a door, so it moves raids too.
- Or: the dropped crew leave the face and do not strike it again (a narrower rule, only for the ram's pair).
- Re-run the ram arena's `iron+marks` (`T822_ARENA=1 T822_KINDS=iron+marks`, `test/perf/t822_ram_arena.test.ts`) and report the gates broken against the rams dropped; sweep paired with its base, and the defence check.

## Decisions made in the work

- **The first option: a ram's strike counts two, for every door.** 14 keeps a door's work in strikes without a ram; a ram's strike counts `RAM_STRIKES` (2) of them, so the ram keeps T-822's times (half a day at wood, a day at stone, two at metal) and every other breaker, at one strike a tick, takes twice as long: a day, two and four. It is the general rule a player expects of "kill the crew and the gate holds" (a ram is what breaks gates fast; hands are slow), and it covers the crew's survivor, the cavern troll and every raid's trollkin alike, with no rule kept only for the ram's pair. Strikes still add up whoever strikes, and the ram's work is kept when it is dropped. The narrower option (the dropped crew leave the face) might have saved the arena's eight gates (unless another of the siege's trollkin came to the door by chance) but would have left the raid trollkin and the troll breaking doors at the ram's own rate, the inconsistency T-822 removed for materials.
- **Work is counted in integers.** A bare strike is 1, a ram's 2, and a door needs its ram time × 2: no fractions in the saved progress. `breakProgress` gives the work and the need in the same units, so the Threats panel's percentage reads as before. A save from before this change holds a door's work in the ram's ticks, which now count half; a door being broken when the game is saved holds a little longer once, and nothing else reads the number.
- **No gate is saved in the arena: a siege stays five days, a lone trollkin needs four at iron.** The task file read four days as "past a siege's stay", but `LOITER_DAYS_SIEGE` is 5, so the survivor finishes in time; the gate falls about a day later. Whether a dropped ram should save the gate is a design question for the owner, with its options, in T-NEW-dropped-ram-gate-still-falls.
