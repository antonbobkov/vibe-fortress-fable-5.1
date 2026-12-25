# T-1661 — The alarm says nothing of a hall that lies open round a shut hearth room

**Source:** [play-test 44](../../reports/audits/2026-12-25-playtest-44.md), finding 1 · **Severity:** high · **Size:** S · **Needs:** nothing; best together with T-1639 · **Status:** open

## What was seen

A raid was announced for the next day, so I rang the alarm to see whether the hall was shut. It named no hole. I put my squad behind the traps at the gate and waited.

Nine goblins walked in on the other side, through the still. All five of the squad died there, and the hall fell two weeks later. The alarm said nothing on the day either.

The hall had two holes beside the still, at (51,32,z28) and (52,33,z28). Before that, on Spring 17, the same alarm had named another hole and I had walled it up. So I had learned to trust its silence.

## Why

`findOpenHall` in `src/systems/threats/open-hall.ts` looks for a way to the **hearth**, with every Lock on alert door counted as shut. My hearth room has such a door of its own (Door #1, at (60,29)). With it shut the search ends at once, and the still, the store, the dormitory, the stair to the deep rooms and the squad's own post, all outside that door, are never asked about.

Checked on `sp21`: as the game asks, the answer is "none". With only Door #1 counted as open, the same search answers (52,33,z28), the very hole.

## How to reproduce

`sp21` in `out/t-playtest-44-saves/`: ring the alarm ([m] [3]). No line comes. Run on to Spring 22 and the raid walks in. `d-sp22` is the same raid with that side walled up: "The goblins find no way in."

## What to do

1. When the hearth is shut, ask a second time with the inner doors left open: is there still a way from the raiders' edge to a roofed workshop, stockpile or bedroom of ours, or to a squad's post, that passes no outer door?
2. If so, say it in other words, once per alarm: "The hearth is safe behind its door. The rest of the hall lies open at (52,33,z28), on a ramp."
3. The Threats panel shows the same.
4. With several holes, name the next one when the first is shut. In my case that took three tries.

T-1639 brings the same search forward in time. It should use the second question too, or it will be silent in the same halls.

## Done when

A test with a hall of two rooms, a Lock on alert door between them and a hole in the outer one gets the second line, and none once the hole is walled. `sp21` names (52,33,z28).

## Decision

None yet.
