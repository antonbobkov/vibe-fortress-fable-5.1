# T-1688 — A camp that was struck is as strong the next day

**Closed:** 2026-12-25.

**Source:** [play-test 46](../../../reports/audits/2026-12-25-playtest-46.md), finding 5 · **Severity:** to decide · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The raid on Wind's Rib that turned back had killed two of eight warriors, by its own tale. The panel had eight again three days later. The one thing a lost raid could have bought, an easier second one, it does not buy.

The other half is the wary camp: "They know us there. Nobody sleeps." That changes little for a party in metal, which wakes them anyway. At Rust's Spite, with five or six in steel, a sneak was 48 of 48 both before and after the camp was struck. The builders had said so.

The tale of a sneak on a wary camp still says "Eight goblin warriors slept."

## Why

`strengthOf` in `src/systems/sorties/index.ts` draws the camp from the place and the year. The dead are not counted.

## How to reproduce

`i-sp21` in `out/t-playtest-46-saves/`: watch the last tale, then open Wind's Rib.

## What to do

Own pick:

1. The killed stay off the count for two seasons. The send screen says it: "Two fewer than last time."
2. Leave wariness as it is. A camp both weaker and awake is a fair second raid: storm it, do not sneak.
3. A line of its own for a sneak on a wary camp, which does not say that they slept.

## Done when

The panel, the odds and the next fight show the same goblins, and fewer after a raid that killed some.
