# T-1811 — Miners tell of the ore we wait for

**Closed:** 2026-12-27.

**Source:** [play-test 59](../../../reports/audits/2026-12-27-playtest-59.md), finding 6 · **Kind:** idea · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The ore words of T-1795 were silent for a whole year in Boarvault: about 130 tiles dug, by a dozen miners, the best of them of skill 9, and not one word. Nine years in, that is mostly right: the veins of iron and copper near its halls have been seen.

But the hall's own orders stood waiting: "≥10 Smelt cassiterite · waiting for cassiterite ore (0)", "≥12 Make bronze · waiting for tin bar (0)". And a gallery of 27 tiles was dug straight at a vein of 36 tiles of cassiterite. Nobody said anything at five tiles, or at two. Then "Hakon Pinepick has found cassiterite", because he stood in it.

## Cause

Only the ores of iron and copper are told of by every miner (`FIRST_METALS`, `src/systems/terrain/facts.ts`). Any other needs a miner of skill 10 and half the distance (03 § Discovery, Ore signs). A year of hard digging took nobody there.

## What to do

An ore that an order of the hall waits for, or that a metal it waits for is smelted from, is told of as iron and copper are, for as long as it waits. Asked for, a word is no noise.

## How to reproduce

`d11-winter` in the main checkout's `out/t-playtest-59-saves/`: dig (84,48..74,z24) from the stair at (84,47).
