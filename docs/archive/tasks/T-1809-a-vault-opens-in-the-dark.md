# T-1809 — A vault opens in the dark

**Closed:** 2026-12-27.

**Source:** [play-test 59](../../../reports/audits/2026-12-27-playtest-59.md), finding 4 · **Kind:** fault · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

In a helped copy (the hall's four iron picks turned to deepsilver through the test hook) a miner cut through the wardstone of the king's tomb of Craghearth. The lines were grand:

> A king's tomb is open: Grimroot, a masterwork gold crown, lies on the coffin, and its guardian, a blind stalker, wakes.
> The vault held Graniteward, a deepsilver helm. +8 armor. Allies within 4 tiles of its wearer strike 15% faster.
> Knud Silverfoot has taken up Graniteward with the squad's kit.

- **The map showed four purple tiles and the dark.** Five days later, with soldiers in the chamber twice, nobody had seen the coffin or the crown.
- **Knud was at home.** The helm went from the king's coffin onto his head in the same hour, past the guardian.
- The hall's wealth went from 9,686 to 69,362 in that hour, for things nobody had touched.

## Cause

- A cavern that is broken into is seen whole; a vault's chamber is not. It shows the 26 tiles round each step (03 § Discovery), and its shell is already drawn round a black hole.
- `openVault` (`src/systems/terrain/api.ts`) makes the artifact the hall's at once (`gainArtifact`), and `claimKit` (`src/systems/combat/equipment.ts`) hands a soldier his kit from wherever it lies. 16 § Bearing an artifact has the right rule for a ruin's artifact already, *Fetched first*.

## What to do

1. When a vault opens, its whole chamber is seen, with the coffin, the gold and what wakes in it, and the view goes there.
2. A vault's artifact is nobody's until a dwarf has walked to it and taken it up (*Fetched first*). It counts as wealth from then on; so does the rest of the hoard once somebody has stood in the chamber.
3. The line of what the vault held comes with the first dwarf who stands inside, by his name.

## Done when

From `H2-helped-deepsilver-picks` the opening shows the coffin, and the helm is worn only by somebody who has been there.

## How to reproduce

`H2-helped-deepsilver-picks` (let it run three days), `H3-helped-open`, `H5-helped` in the main checkout's `out/t-playtest-59-saves/`.
