# T-1609 — Newcomers arrive in the hour a warned raid does, on the same edge

**Source:** [play-test 40](../../reports/audits/2026-12-24-playtest-40.md), finding 3 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

On Winter 28, Year 3: "A horde of goblin raiders has been seen at the western edge… They will come tomorrow." On Spring 1 at hour 0 the raid came, and with it the first of twelve newcomers, on the same edge. The first I heard of Sigrun Coalfist was "Sigrun Coalfist is wounded and needs care." She was dead an hour later. Nothing had said that anybody was on the way; the line "12 dwarves have come to join the hall" came a day and a half later, when the raid had gone.

## Why

`21` § Immigration holds a wave while a raid is **on the map** (`raidActive`). It does not ask for one that has been seen and is still to come. The season turns before the raid arrives in the same tick, so the first newcomer is already out. The rest wait at the edge, as they should.

## How to reproduce

Load `19-ambush` in `out/t-playtest-40-saves/` and play to Spring 1, Year 4.

## What to do

- A wave also waits while a raid, a siege or bandits that the hall has been warned of is still to come (18's `coming()`).
- Say it, since it is a reason to fight well: "Newcomers are on the road. They wait until the goblins have gone."

## Done when

A test has a warned raid due on the day of a wave, and nobody arrives until it has gone.
