# T-1758 — "It will run in", and the digger stands in it

**Closed:** 2026-12-26.

**Source:** [play-test 54](../../../reports/audits/2026-12-26-playtest-54.md), finding 6 · **Kind:** words · **Severity:** low to medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I marked nine tiles of channel in a wet gallery over my cistern: "Channel: 9 designated · 4 out of reach … · 3 beside deep water: it will run in." Of course it would run in; that was what I wanted. It did, and Dain Hawkmark, who had dug it, was under it. The line and his death stand one above the other in the log.

T-1673 made the line for the first digger who drowned (play-test 45). It says what the water does and not what it does to the dwarf.

I would not lose the death. It gave the game its best story in seven seasons. But the player should have made the choice.

## Cause

`ui.status.beside_water` (`src/ui/strings.ts:1606`). `besideDeepWater` (`src/ui/panels/designate.ts:112`) knows where the water comes from, not where the digger will stand.

## What to do (own pick)

- The words: "3 beside deep water: it will run in, and whoever digs there may drown."
- The digger of such a tile takes his stand on the side away from the water, or above it, where there is one.
- No question and no ban.

## How to reproduce

`p12-autumn` in `out/t-playtest-54-saves/` is before it, `p13-dain-drowned` after.

## Done when

The line says who is in danger.

## Decision

- The words as proposed. No question and no ban.
- Of the tiles he reaches, the digger takes one a level above the water, or else the one farthest from it. A channel is dug from its own tile, so there he steps off to the dry side first. It is a head start; the water may still take him.
