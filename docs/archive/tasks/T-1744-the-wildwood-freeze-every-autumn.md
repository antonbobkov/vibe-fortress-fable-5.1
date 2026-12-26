# T-1744 — The Wildwood caravan freezes in our yard every autumn

**Closed:** 2026-12-26.

**Source:** [play-test 51](../../../reports/audits/2026-12-26-playtest-51.md), finding 7 · **Kind:** idea · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

In a hall of snow (autumn at −10 to −15 °C) the Wildwood came three autumns running, traded, fell asleep in the cold and were fetched home: "Nobody of the Wildwood caravan has woken for days: its own people came and took it home, with its beasts and what goods it had left." Autumn 25 of Year 6, 26 of Year 7, 16 of Year 8.

The first time it is one of the best lines there are. The third time one asks why they still come in linen. Keep the first.

## Cause

`CARAVAN_GIVE_UP_DAYS` in `src/systems/trade/constants.ts:39`, `depart(ctx, 'given_up')` in `src/systems/trade/index.ts:1101`. Nothing remembers it.

## What to do (own pick)

- After the first time the caravan says something of it when it comes again: "The Wildwood are back, in furs this time."
- After the second it comes in late summer, or stays for a day only.
- Or let the player do something: a caravan asleep in the snow can be carried in to the hearth, for good will.

## Done when

The same thing does not happen a third time.

## Decision

- The first of the three. A people whose caravan the cold laid low comes in furs from then on, merchants, guards and beasts, and the cold does not wound them. The first time they say so: "The Wildwood are back, in furs this time." After that the ordinary line.
- Each people learns it by itself, so the Hillfolk may still freeze once.
- A save from before this rule does not know that they froze, so in such a hall it happens once more.
