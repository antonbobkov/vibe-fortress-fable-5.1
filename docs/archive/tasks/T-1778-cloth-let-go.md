# T-1778 — Beds wait for cloth that is kept for wounds, and nothing says how to let it go

**Closed:** 2026-12-26.

**Source:** [play-test 56](../../../reports/audits/2026-12-26-playtest-56.md), finding 7 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Thirteen dwarves shared three beds until Autumn 2 of the first year. Every bed order waited with "cloth kept for wounds", with 5 to 10 cloth in the store and nobody hurt since Day 4. I had no hospital, and found no way to say that the beds matter more. Play-test 42 lost its first two weeks to the same line.

## Cause

`12-workshops-and-professions.md`, *Cloth kept for wounds*: without a hospital ten dressings are kept (`HOSPITAL_DEFAULT_SUPPLIES`). A hospital zone's supply setting would change the number. The waiting order does not say so.

## What to do

1. The waiting order, and the waiting pallet in Jobs, read: "10 cloth kept for wounds, 5 in stock. [w] use it all the same." The key lets that one order take it; the reserve stands for all others. If `[w]` is taken there, use a free key.
2. The hint on beds names straw first: "Straw makes a bed too: flax, at the kitchen."
3. The default stays: it saves lives (12, the measure beside it).

## Done when

A player with 5 cloth and four bed orders can have two beds by one key, and is told of straw in the first week.
