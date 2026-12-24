# T-1519 — Artifacts: the tables, the item, the generator and the shared contract

**Source:** owner, 2026-12-23: implement [artifacts and inspiration, detailed](../../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html), "as before, don't treat as strict spec" · **Size:** L · **Needs:** nothing · **Status:** open

Part of [T-1517](T-1517-artifacts-and-inspiration.md); the design page is the starting point, its decisions are there.

## What to do

Tasks 1 and 2 of the build plan and the contract the other parts build on.

1. The contract first, pushed as a milestone of its own: `Item.art`, the state fields, commands, events, thoughts, announcements, constants and stream names of section 5, declared and documented; `items.designArtifact`, `items.layArtifact`, `items.effect`, `items.artifacts()` with their signatures.
2. `itemTraits`, `killerKinds` and `itemQuirks` with every row of section 3, the wave each belongs to, the item classes, the metal lists and budgets by source, the loader's checks, `03-content/artifacts.md`, `row-order.md`.
3. The generator, the name, the worth factor, the cap toward renown, 13's list of artifacts, ArtifactGained and ArtifactLost, the guards of part G rule 7 on scope commands.
4. A plain text form of the item view (every line of A5), so that a road can ship before the look (T-1526).

A command or an event nobody emits yet is declared only where the checkers allow it; else its part adds it.

## How to call it

- A road's design: `const f = artifactFacts(registry); f.design({ ...f.source('vault'), budget }, rng)` (`@systems/items`, before the world stands too), or `items.designArtifact(spec, rng)` where the items service stands: that one also passes over the names on the list. `rng` is the road's own stream (`ARTIFACT_STREAMS`). A source's `roll` and `quality` are the road's draws. The design is all ids as strings, so it can lie in any system's state.
- The item: `items.layArtifact(design, quality, tile | { containerId } | { carrierId }, { road, how?, from?, flags?, ... })`. `how` makes it the hall's at once; without it a dwarf's first pick-up does (`taken` from a `Foreign` one, else `found`).
- Gone: `items.loseArtifact(id, 'looted', civ)` before the destroy; a bare destroy reads the reason (`stolen`, `left_map` = carried off, `caravan_departed` = sold, else destroyed). Laid again: `const k = record.away.item; items.layArtifact(k.design, k.quality, at, { ...k, flags })`.
- What it does: `items.effect(id, kind)` for a number, `readers.of('13').artifactEffects(id)` for effects with settings (an aura's radius, `against` of the killer: `ofKind(against, { species, faction, size })`). A seam that holds only entities and the registry: `itemEffect`, `artifactEffects` of `@systems/items/item-effects`.

## What each part adds (nothing else adds it)

| Task | adds |
|---|---|
| T-1519 | the tables, `Item.art`, the list, `ArtifactGained`, `ArtifactLost`, their announcements, the thought `artifact_lost`, the wider `glad_of_relic`, the milestone `first_artifact`, every constant of the design's section 5, `noArt` at a job's search |
| T-1520 | the seams; `ArtifactBit`, `announce.artifact.bit`, the thoughts `bitten_by_blade` and `carrying_gloam_thing` (its `allowWords` in `schema.ts` goes with the row); `art.kills`, `art.bitten` |
| T-1521 | the vault's designs and the king's relic, the wider `VaultOpened` and `VaultCarvingRead` with their lines (and whether `announce.artifact.gained.vault` still speaks beside them) |
| T-1522 | `SetBearer`, `BearerSet`, `art.bearerId`, `art.bearers`, the thought `bears_artifact`, `announce.artifact.fell`, the confirmations, the hint of the first artifact, burial, the trade screen's "all" |
| T-1523 | `CaptainArtifactWarned` and its three lines, the captain's state, `loseArtifact(id, 'looted' or 'carried_off')` |
| T-1524 | `TraderArtifactShown` and its two lines, the extra good `old_work`, the held-back artifact's state, the refusal of the ill-omened, `gainArtifact(id, 'bought')`, `loseArtifact(id, 'sold' or 'gifted', civ)` |
| T-1525 | `AnswerInspiration`, `InspirationOffered`, `InspirationAnswered`, `InspirationLapsed`, `ArtifactMade` (with `gainArtifact(id, 'made')`, which has no line of its own), the thoughts `made_artifact`, `inspiration_faded`, `told_no`, the job `inspired_work`, the milestone `first_inspired_work`, two hints |
| T-1526, T-1527 | the palette rows `artifact_gold` and `inspired_violet` |
| T-1528 | `ARTIFACT_WAVE_BUILT` 2 and 3, `ArtifactHums`, `ArtifactStood`, `Stockpile.artifacts`, `03.gemluck`, ruins, the legend |

## Decision

Departures from the design:

- Designs hold ids as strings, not indices: they lie in the state of 03, 10, 18 and 20, where no index is converted at a load.
- `artifactSources` is a fourth table, so the roads' types, metals and budgets are data. It has no numbering, for nothing saves its rows.
- `killerKinds.test` is a species list, a faction or a least size. "Beast" and "the Gloam" name their species.
- A quirk is drawn only where a trait may stand beside it; else metal boots of budget 1 with Cold came to nothing after their draws.
- A record of the list says whether the hall holds the artifact (`held`) and ever did (`had`): it tells `regained` from `taken`, and an artifact the hall never had is not mourned.
- A job never takes an artifact by type or material (`noArt` at the search), which covers the trap's load, a weapon trap's building and whatever comes later in one place.
- `ArtifactLost` also carries the maker and the bearer, for `artifact_lost`.
- Wave 1 is the only wave built (`ARTIFACT_WAVE_BUILT`): a row of a later wave is listed, checked and not drawn.

## Progress

- 2026-12-23, milestone 1: the contract, the tables, the generator, the list, the worth, the cap, the guards, saves. Tests: `t1519-artifact-generator`, `t1519-artifact-items`.
