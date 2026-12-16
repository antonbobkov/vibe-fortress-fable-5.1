# T-1260 — A magma workshop's ghost is green with material "any", then the click is refused

**Closed:** 2026-12-16, in e101f7a6c.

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

## Decision

All three, as one: the ghost tells the truth, the tool starts on a safe stone, and the line says which are safe.

- **The ghost runs the magma-safe check with the material the click would send.** `buildings.ghost` takes the material (`material?`, 0 for none chosen: "any" and blocks name none). Over or beside magma the ghost is red with "that material is not magma-safe" while the choice is "any", blocks or a material that melts below magma's heat. Without a material the check is left out, as before, for callers that place nothing (the tomb's coffin search, a refused command's rule text).
- **A magma workshop's material choice starts on the magma-safe material most in stock** (the first safe one in the cycle's order), or stays on "any" when none is. `x` still cycles every material, safe or not.
- **A line under the material, for magma workshops only:** "magma-safe" (value colour), or in the alert colour "not magma-safe: [x] for slate or brick" (up to `BUILD_MAGMA_NAMED` = 3 safe materials in stock), or "no magma-safe material in stock". A click on it cycles the material. Other buildings near magma (a door, a floor) get the red ghost and its reason, but no line: a line on every stone building's material would be noise everywhere but beside magma.
- The line wraps to a second row under its first when the names do not fit the build panel (graphics' panel is narrower than glyphs').

## Progress

- 2026-12-16: done. Ghost, start and line in place; `test/unit/ui/t1260-magma-ghost.test.ts`. Looked at 1920×1080 in graphics then glyphs (`out/t-pt17-ui-shots/t1260-*`): before, the smelter ghost beside a magma pool was green on "any"; now it starts on slate with a green ghost and "magma-safe", and on "any" it is red with the reason in the status row and "not magma-safe: [x] for slate or brick".
