# T-1678 — Whoever stands behind the front of a tile does not look for a way round

**Closed:** 2026-12-25.

**Source:** [how many may strike from one tile](../../../reports/balance/2026-12-25-front-of-a-tile.md) · **Severity:** to decide · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Since T-1630 four of one side strike from one tile and the rest wait. In the arena up to 18 raiders of 27 still stand on one tile in the open, and up to 10 of 12 soldiers on pursue, with free ground on every side of their foe. A raid in the open is easier for it: 5.4 of the hall dead in place of 8.7 at peril 2.

## What to do

1. Try it: a creature that is not in front (`inFront`, `combat/front.ts`) steps to the nearest tile beside its foe that has fewer than four of its side, if one is a few steps off. Not a soldier on hold.
2. Measure with `t1626_own_arrows_arena` (open, room) and `hold_or_pursue_arena` (behind the gate, mouth). The aim: a raid in the open as hard as before the cap, or nearly, and a gate as good as it is now.

## Done when

The figures are in the report above, and the rule is in or dropped with the reason.
