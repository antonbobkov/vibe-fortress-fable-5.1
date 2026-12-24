# T-1519 — Artifacts: the tables, the item, the generator and the shared contract

**Closed:** 2026-12-23, in cd275d303, b2b3ba325.

**Source:** owner, 2026-12-23: implement [artifacts and inspiration, detailed](../../../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html), "as before, don't treat as strict spec" · **Size:** L · **Needs:** nothing · **Status:** open

Part of [T-1517](../../work/T-1517-artifacts-and-inspiration.md); the design page is the starting point, its decisions are there.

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
| T-1519 | the tables, `Item.art`, the list, `ArtifactGained`, `ArtifactLost`, their announcements, the thought `artifact_lost`, the wider `glad_of_relic`, the milestone `m_first_artifact`, every constant of the design's section 5, `noArt` at a job's search |
| T-1520 | the seams; `ArtifactBit`, `announce.artifact.bit`, the thoughts `bitten_by_blade` and `carrying_gloam_thing` (its `allowWords` in `schema.ts` goes with the row); `art.kills`, `art.bitten` |
| T-1521 | the vault's designs and the king's relic, the wider `VaultOpened` and `VaultCarvingRead` with their lines (and whether `announce.artifact.gained.vault` still speaks beside them) |
| T-1522 | `SetBearer`, `BearerSet`, `art.bearerId`, `art.bearers`, the thought `bears_artifact`, `announce.artifact.fell`, the confirmations, the hint of the first artifact, burial, the trade screen's "all" |
| T-1523 | `CaptainArtifactWarned` and its three lines, the captain's state, `loseArtifact(id, 'looted' or 'carried_off')` |
| T-1524 | `TraderArtifactShown` and its two lines, the extra good `old_work`, the held-back artifact's state, the refusal of the ill-omened, `gainArtifact(id, 'bought')`, `loseArtifact(id, 'sold' or 'gifted', civ)` |
| T-1525 | `AnswerInspiration`, `InspirationOffered`, `InspirationAnswered`, `InspirationLapsed`, `ArtifactMade` (with `gainArtifact(id, 'made')`, which has no line of its own), the thoughts `made_artifact`, `inspiration_faded`, `told_no`, the job `inspired_work`, the milestone `m_first_inspired_work`, two hints |
| T-1526, T-1527 | the palette rows `artifact_gold` and `inspired_violet` |
| T-1528 | `ARTIFACT_WAVE_BUILT` 2 and 3, `ArtifactHums`, `ArtifactStood`, `Stockpile.artifacts`, `03.gemluck`, ruins, the legend |

## What the generator makes

10,000 designs a source and budget, wave 1 rows only, by `ARTIFACT_SHARES=1 npx vitest run --silent=false --reporter=verbose test/unit/items/t1519-artifact-generator.test.ts`. No design overspends, repeats a group or an effect kind, or has no trait.

| source | budget | one / two / three traits | trait points | quirk | a price | a killer | two points or more lost |
|---|---|---|---|---|---|---|---|
| vault | 3 | 57.8% / 42.2% / 0.0% | 2.98 | 20.1% | 12.8% | 33.4% | 0.7% |
| vault | 4 | 21.3% / 78.7% / 0.0% | 3.78 | 20.2% | 18.6% | 32.9% | 3.1% |
| vault | 5 | 24.3% / 67.9% / 7.9% | 4.44 | 20.0% | 13.4% | 29.9% | 17.5% |
| vault | 6 | 15.6% / 35.7% / 48.8% | 5.37 | 19.5% | 17.3% | 40.4% | 22.6% |
| hollow_vault | 3 | 4.3% / 95.7% / 0.0% | 3.90 | 100.0% | 43.0% | 44.3% | 0.0% |
| hollow_vault | 4 | 11.9% / 88.1% / 0.0% | 4.45 | 100.0% | 30.5% | 36.4% | 0.0% |
| hollow_vault | 5 | 0.0% / 43.1% / 56.9% | 5.85 | 100.0% | 43.7% | 58.0% | 0.0% |
| hollow_vault | 6 | 0.0% / 20.8% / 79.2% | 6.44 | 100.0% | 47.2% | 53.2% | 0.0% |
| tomb | 6 | 50.2% / 49.8% / 0.0% | 3.50 | 19.9% | 0.0% | 0.0% | 100.0% |
| trader_mountainhome | 1 | 100.0% / 0.0% / 0.0% | 1.15 | 21.1% | 3.9% | 60.8% | 0.0% |
| trader_mountainhome | 2 | 91.8% / 8.2% / 0.0% | 1.92 | 19.5% | 16.5% | 24.4% | 0.0% |
| trader_mountainhome | 3 | 57.0% / 43.0% / 0.0% | 3.06 | 20.4% | 12.1% | 38.4% | 0.7% |
| trader_mountainhome | 4 | 26.8% / 73.2% / 0.0% | 3.76 | 20.2% | 15.5% | 37.0% | 4.4% |
| trader_mountainhome | 5 | 29.8% / 64.7% / 5.6% | 4.40 | 20.2% | 7.4% | 35.0% | 22.8% |
| trader_mountainhome | 6 | 20.7% / 41.3% / 37.9% | 5.20 | 20.1% | 9.2% | 48.9% | 29.1% |
| trader_hillfolk | 1 | 100.0% / 0.0% / 0.0% | 1.14 | 20.2% | 3.7% | 73.0% | 0.0% |
| trader_hillfolk | 2 | 90.8% / 9.2% / 0.0% | 1.86 | 20.7% | 17.2% | 33.9% | 2.7% |
| trader_hillfolk | 3 | 55.0% / 45.0% / 0.0% | 2.77 | 19.7% | 13.0% | 55.7% | 12.2% |
| trader_hillfolk | 4 | 33.7% / 66.3% / 0.0% | 3.48 | 20.2% | 17.7% | 51.8% | 14.9% |
| trader_hillfolk | 5 | 38.9% / 56.6% / 4.5% | 4.15 | 20.3% | 8.4% | 51.0% | 24.9% |
| trader_hillfolk | 6 | 24.7% / 47.8% / 27.5% | 4.93 | 19.9% | 10.8% | 66.5% | 25.8% |
| trader_wildwood | 1 | 100.0% / 0.0% / 0.0% | 1.09 | 20.3% | 0.0% | 44.1% | 0.0% |
| trader_wildwood | 2 | 93.8% / 6.2% / 0.0% | 1.73 | 19.8% | 13.5% | 20.5% | 3.7% |
| trader_wildwood | 3 | 57.2% / 42.8% / 0.0% | 2.42 | 20.6% | 16.9% | 33.6% | 16.7% |
| trader_wildwood | 4 | 25.4% / 74.6% / 0.0% | 3.23 | 20.5% | 28.2% | 32.5% | 20.7% |
| trader_wildwood | 5 | 29.5% / 67.4% / 3.1% | 3.65 | 20.2% | 29.0% | 34.0% | 36.3% |
| trader_wildwood | 6 | 17.2% / 66.5% / 16.3% | 4.15 | 20.2% | 32.6% | 33.5% | 53.5% |
| inspired_weaponsmithing | 1 | 100.0% / 0.0% / 0.0% | 1.16 | 19.6% | 4.8% | 85.7% | 0.0% |
| inspired_weaponsmithing | 2 | 89.6% / 10.4% / 0.0% | 2.01 | 20.3% | 20.5% | 36.2% | 0.0% |
| inspired_weaponsmithing | 3 | 46.0% / 54.0% / 0.0% | 3.04 | 20.7% | 15.6% | 64.4% | 0.0% |
| inspired_weaponsmithing | 4 | 19.2% / 80.8% / 0.0% | 3.90 | 20.4% | 22.4% | 61.3% | 1.8% |
| inspired_weaponsmithing | 5 | 24.0% / 69.9% / 6.1% | 4.72 | 20.2% | 10.9% | 58.2% | 8.9% |
| inspired_weaponsmithing | 6 | 8.7% / 56.2% / 35.1% | 5.66 | 20.8% | 14.1% | 79.0% | 9.6% |
| inspired_armorsmithing | 1 | 100.0% / 0.0% / 0.0% | 1.09 | 19.3% | 0.0% | 0.0% | 0.0% |
| inspired_armorsmithing | 2 | 95.4% / 4.6% / 0.0% | 1.65 | 20.0% | 0.0% | 0.0% | 0.0% |
| inspired_armorsmithing | 3 | 70.5% / 29.5% / 0.0% | 3.06 | 19.5% | 0.0% | 0.0% | 1.7% |
| inspired_armorsmithing | 4 | 25.5% / 74.5% / 0.0% | 3.62 | 20.4% | 0.0% | 0.0% | 5.7% |
| inspired_armorsmithing | 5 | 25.6% / 67.5% / 6.9% | 4.12 | 20.1% | 0.0% | 0.0% | 29.7% |
| inspired_armorsmithing | 6 | 25.1% / 28.2% / 46.7% | 4.72 | 20.4% | 0.0% | 0.0% | 53.3% |
| inspired_carpentry | 1 | 100.0% / 0.0% / 0.0% | 1.09 | 20.1% | 0.0% | 59.5% | 0.0% |
| inspired_carpentry | 2 | 96.7% / 3.3% / 0.0% | 1.77 | 20.3% | 0.0% | 19.7% | 3.6% |
| inspired_carpentry | 3 | 80.9% / 19.1% / 0.0% | 2.10 | 19.1% | 0.0% | 33.9% | 25.7% |
| inspired_carpentry | 4 | 74.2% / 25.8% / 0.0% | 2.43 | 19.7% | 0.0% | 34.3% | 65.7% |
| inspired_carpentry | 5 | 79.7% / 20.3% / 0.0% | 2.75 | 20.3% | 0.0% | 33.8% | 66.2% |
| inspired_carpentry | 6 | 67.2% / 32.9% / 0.0% | 2.98 | 19.9% | 0.0% | 32.9% | 70.5% |
| inspired_leatherworking | 1 | 100.0% / 0.0% / 0.0% | 1.08 | 20.4% | 0.0% | 11.4% | 0.0% |
| inspired_leatherworking | 2 | 92.4% / 7.6% / 0.0% | 1.71 | 20.2% | 0.0% | 7.7% | 0.0% |
| inspired_leatherworking | 3 | 51.2% / 48.8% / 0.0% | 3.08 | 19.2% | 0.0% | 13.0% | 0.0% |
| inspired_leatherworking | 4 | 3.0% / 97.0% / 0.0% | 3.77 | 20.1% | 0.0% | 12.2% | 0.0% |
| inspired_leatherworking | 5 | 5.3% / 83.0% / 11.8% | 4.58 | 19.3% | 0.0% | 12.9% | 4.9% |
| inspired_leatherworking | 6 | 0.0% / 37.7% / 62.3% | 5.44 | 20.0% | 0.0% | 12.7% | 26.4% |
| inspired_clothesmaking | 1 | 100.0% / 0.0% / 0.0% | 1.03 | 19.6% | 0.0% | 0.0% | 0.0% |
| inspired_clothesmaking | 2 | 96.8% / 3.2% / 0.0% | 1.27 | 19.6% | 0.0% | 0.0% | 12.8% |
| inspired_clothesmaking | 3 | 79.9% / 20.1% / 0.0% | 1.70 | 20.9% | 0.0% | 0.0% | 66.5% |
| inspired_clothesmaking | 4 | 66.2% / 33.8% / 0.0% | 1.91 | 20.6% | 0.0% | 0.0% | 66.2% |
| inspired_clothesmaking | 5 | 66.8% / 26.2% / 7.0% | 2.26 | 20.2% | 0.0% | 0.0% | 66.8% |
| inspired_clothesmaking | 6 | 67.3% / 0.0% / 32.7% | 2.64 | 19.7% | 0.0% | 0.0% | 67.3% |
| inspired_crafting | 1 | 100.0% / 0.0% / 0.0% | 1.16 | 19.6% | 4.8% | 85.3% | 0.0% |
| inspired_crafting | 2 | 90.0% / 10.0% / 0.0% | 2.03 | 20.3% | 23.1% | 33.9% | 0.0% |
| inspired_crafting | 3 | 41.5% / 58.5% / 0.0% | 3.07 | 20.5% | 19.7% | 66.7% | 0.0% |
| inspired_crafting | 4 | 8.7% / 91.3% / 0.0% | 4.02 | 20.0% | 28.2% | 63.6% | 0.0% |
| inspired_crafting | 5 | 13.1% / 79.4% / 7.5% | 4.91 | 19.9% | 15.0% | 59.1% | 0.0% |
| inspired_crafting | 6 | 0.0% / 56.3% / 43.8% | 5.97 | 20.3% | 17.5% | 83.5% | 0.0% |
| inspired_runesmithing | 1 | 100.0% / 0.0% / 0.0% | 1.10 | 20.1% | 0.0% | 0.0% | 0.0% |
| inspired_runesmithing | 2 | 95.3% / 4.7% / 0.0% | 1.95 | 19.4% | 20.8% | 0.0% | 0.0% |
| inspired_runesmithing | 3 | 65.2% / 34.8% / 0.0% | 2.45 | 20.2% | 25.3% | 0.0% | 4.8% |
| inspired_runesmithing | 4 | 25.4% / 74.6% / 0.0% | 3.24 | 20.2% | 41.1% | 0.0% | 30.7% |
| inspired_runesmithing | 5 | 25.7% / 69.2% / 5.1% | 3.33 | 19.5% | 42.3% | 0.0% | 55.9% |
| inspired_runesmithing | 6 | 25.0% / 50.4% / 24.6% | 3.74 | 20.9% | 49.7% | 0.0% | 75.4% |

Share of all these designs that carry a row: killer 31.4%, hearth_warm 26.7%, stalwart 13.0%, old_master 11.3%, quirk jealous 10.0%, deep_well 8.7%, staunch 8.5%, dread_song 7.7%, old_edge 7.6%, quirk ill_omened 7.1%, frugal 6.4%, wild 6.4%, thirsting 6.1%, far_reaching 5.4%, bloodletter 5.4%, killer of giant 5.2%, killer of gloam 4.5%, arrow_turner 3.6%, quirk proud 3.0%, good_crutch 2.8%, quirk heavy 2.2%, killer of spider 2.1%, killer of bat 2.1%, killer of crab 2.1%, killer of wyrm 2.1%, killer of beast 2.1%, killer of rabbit 2.1%, killer of bandit 2.1%, killer of stalker 2.1%, rock_eager 1.9%, wide_brimmed 1.8%, killer of hollow 1.5%, quirk bites 1.5%, killer of crawler 1.5%, killer of dead 1.5%, light_in_hand 1.3%, quirk cold 0.8%, killer of warden 0.2%.

## Decision

Departures from the design:

- Designs hold ids as strings, not indices: they lie in the state of 03, 10, 18 and 20, where no index is converted at a load.
- `artifactSources` is a fourth table, so the roads' types, metals and budgets are data. It has no numbering, for nothing saves its rows.
- `killerKinds.test` is a species list, a faction or a least size. "Beast" and "the Gloam" name their species.
- A quirk is drawn only where a trait may stand beside it; else metal boots of budget 1 with Cold came to nothing after their draws.
- A record of the list says whether the hall holds the artifact (`held`) and ever did (`had`): it tells `regained` from `taken`, and an artifact the hall never had is not mourned.
- A job never takes an artifact by type or material (`noArt` at the search), which covers the trap's load, a weapon trap's building and whatever comes later in one place.
- `glad_of_relic` says "{relic} is ours now. Just what I like.": not every artifact was the old king's.
- What raiders carry off is `looted`, what a thief does `stolen`, read from the party when `ThiefEscaped` comes.
- The announcements of gains and losses name no edge and no civilization: the event of the theft or the trade does.
- `ArtifactLost` also carries the maker and the bearer, for `artifact_lost`.
- Wave 1 is the only wave built (`ARTIFACT_WAVE_BUILT`): a row of a later wave is listed, checked and not drawn.

## Progress

- 2026-12-23, milestone 1: the contract, the tables, the generator, the list, the worth, the cap, the guards, saves. Tests: `t1519-artifact-generator`, `t1519-artifact-items`.
- 2026-12-23, milestones 2 and 3: the loader's checks, the announcements, `artifact_lost`, `m_first_artifact`, the item view in plain words (`look-artifact.ts`), the shares above. Sweep: skipped (light-testing week).

Open points, for T-1521, T-1525 and T-1529:

- With wave 1 alone some classes have few rows: a tomb's helm or shield never spends 6 points (a shield is always Arrow-turner alone), and clothing, carpentry and runes lose two points or more in half to three quarters of designs from budget 5. Waves 2 and 3 add rows there.
- The page asks that a trifling killer (1 point) be under 5% of designs: each kind is about 2%, all nine together 17%. The page's bound of a quarter of its class for any row is not kept by Hearth-warm (the only 1-point row of most armor) nor by the killer. Both are for T-1529 to judge in play.
