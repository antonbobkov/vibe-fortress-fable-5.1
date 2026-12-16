# T-1260 — A magma workshop's ghost is green with material "any", then the click is refused

**Source:** play-test 17 (`reports/audits/2026-12-16-playtest-17.md`, finding 3) · **Size:** S · **Needs:** — · **Status:** open

## Why

Build › Workshops › Magma smelter, over the magma sea at z4. The material reads "[x] any (31)", the build list says "3 blocks (11)", and the ghost at the cursor is green. A click is refused: "Refused: that material is not magma-safe." (`reports/audits/2026-12-16-playtest-17/magma-ghost-green.webp`).

The refusal is right (`14` § Placement step 3, D-098: a building within 1 of magma with no material chosen is refused). The ghost is wrong: `14` § Player-facing behavior says the ghost is "green where valid, red where not, with the reason", and `buildings.ghost` gives "the reason `PlaceBuilding` would give". The ghost does not run the magma-safe check, or runs it with a material where the command gets none.

A player has to guess that `[x]` must be pressed until a magma-safe stone shows (brick or slate, here). Nothing in the material line says which stones are magma-safe either: slate, limestone and schist all are (they melt at 1300 °C), but I took them for unsafe until I read the data.

## What to do

- Make the ghost's reason include the magma-safe check, so it is red with "that material is not magma-safe" over magma when the material is "any" or not magma-safe.
- Better still: when a magma workshop's tool opens with "any", start the material cycle on the first magma-safe material in stock, and say so when none is ("no magma-safe blocks: obsidian, brick, …").

## Spec

- `docs/02-systems/14-buildings-and-rooms.md` § Placement step 3 and § Player-facing behavior: the ghost shows the magma-safe refusal. If the tool starts on a magma-safe material, say so there.

## Tests

- A unit test: `buildings.ghost('magma_smelter', …)` over magma with material 0 returns the `not_magma_safe` reason.
- An e2e or UI test: the ghost is red over magma with "any" and green with brick.
