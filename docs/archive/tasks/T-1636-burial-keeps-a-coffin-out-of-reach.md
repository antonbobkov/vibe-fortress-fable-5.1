# T-1636 — A burial keeps a coffin that nobody can reach, while another stands free

**Closed:** 2026-12-25, in 0cb67479e.

**Source:** [play-test 42](../../../reports/audits/2026-12-25-playtest-42.md), finding 1 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Twice in one year, in two tombs. Two coffins stood one behind the other in a tunnel one tile wide, so the front one walled off the rear one (my doing). The burial was given the rear one. For days the log said "1 dead dwarf waits for burial: 2 coffins are free", and Jobs said "Bury coffin: no path". The dead man came as a ghost meanwhile. I cancelled the job with [x]; the next one took the front coffin and he was buried the same day.

## Why

`freeCoffins` in `src/systems/buildings/burial.ts` gives the free coffins in the order of their ids and does not ask whether anyone can come to them. Once assigned, a coffin is kept until it, the body or the job is gone; a job blocked as `unreachable` counts as alive. In `au18-bury-nopath` the job holds coffin (58,48,z24), and (58,47,z24) is free.

## How to reproduce

`au18-bury-nopath` and `wi9-coffins` in `out/t-playtest-42-saves/`; let a day pass.

## What to do

1. Choose the first free coffin that can be reached. A burial that nobody has begun and that is blocked as `unreachable` lets its coffin go when another free one can be reached. The same for a stranger's remains.
2. With none within reach, the burial line says so in place of "coffins are free". T-1633, item 1, asks for this wording too: whoever comes second only checks it.

## Done when

In both saves the dead are buried within a day with no key pressed, and a test holds each of the two rules.

## Decision

2026-12-25 (orchestrator): Both rules. The burial line's wording is T-1633 item 1's; whoever comes second only checks it.
