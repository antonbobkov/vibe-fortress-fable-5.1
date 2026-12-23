# T-1418 — Spec rules with numbers that no code carries out

**Source:** [the spec numbers audit of 2026-12-22](../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § In the spec, not in the code · **Severity:** decide, minor · **Size:** M (each row is S) · **Status:** open

## Why

Each rule below is in the spec with a number or a threshold, and a grep of `src/` finds nothing that does it. The larger ones have files of their own ([mist joy](../archive/tasks/T-1403-mist-relieves-no-joy.md), [grudges](../archive/tasks/T-1411-grudges-never-fade.md), [talk relief](../archive/tasks/T-1402-talk-relief-modifiers.md), [hunt give-up](T-1406-hunt-give-up-out-of-sight.md), [the wagon's default time](T-1415-wagon-takedown-instant.md)).

| # | Where | The rule | What the code does |
|---|---|---|---|
| 1 | 10 § Movement | "a carried item heavier than `HEAVY_ITEM_DENSITY × size` halves speed" | only a carried corpse's weight is compared (`dwarves/index.ts`); items have no weight to compare |
| 2 | 10 § Children and aging; `personality-and-thoughts.md` | the family gets `came_of_age` (+3, 72 h) | `thoughts.ts` returns no targets for it: there are no family links |
| 3 | 17 § Permanent injuries and their effects | `badly_healed_torso`: −10% max blood | nothing reads it; an unsplinted torso or head fracture leaves a `badly_healed_*` mark that does nothing |
| 4 | 17 § Permanent injuries and their effects | `scarred_head` after a serious head wound | never created |
| 5 | 13 § Tuning constants | `CORPSE_ROT_DAYS` "Default; species may override" | `creatures.md` has no rot column; every corpse uses 14 days |
| 6 | 13 § Events consumed | rot speed is sampled on `TemperatureTick` | items does not subscribe; a room that warms or cools mid-season keeps its rot speed until the item moves, the season turns, ice melts or its stockpile changes |
| 7 | 03 § Blasting | "every burnable tile left in the shape and the ring of 1 around it … is lit" | a `face` misfire has no box, so only its own tile is looked at |

## What to do

For each, implement or drop the sentence. Suggestions: 1 drop the item clause (a dwarf carries one item, and weight classes are coarse) or give it a weight class rule; 2 drop until families exist; 3 implement (it is the one permanent torso injury) and 4 drop or make flavour; 5 drop "species may override"; 6 subscribe and resample the head bucket, as written; 7 give the face its 3×3 ring.

## Spec

- `docs/02-systems/03-terrain-and-mining.md`, `10-dwarves.md`, `13-items-and-storage.md`, `17-health-and-medicine.md`; `docs/03-content/personality-and-thoughts.md`.

## Tests

One unit test for each rule implemented (a fractured torso healed unsplinted lowers max blood by 10%; a perishable in a room heated above `ROT_HOT_C` mid-season rots at double speed from the next temperature tick; a face misfire beside a wooden door lights it).

## Decision

1. **Dropped** the item clause: only a carried corpse's weight slows a dwarf (with Strength, T-1463). Halving every stone and log haul would reshape the economy, which is a sweep-sized change; `items.md`'s `weight` column now says what reads it (portable value, the carried picture), not a speed penalty.
2. **Dropped** until families exist: 10 and 15 say the family's `came_of_age` reaches no one (the content row is kept as it is).
3. **Implemented**: a torso fracture healed unsplinted lowers max blood by `BADLY_HEALED_TORSO_BLOOD_PERCENT` (10), once; blood above it is lost. `badly_healed_head` is written as flavour.
4. **Implemented as flavour**: a serious or grievous head wound that heals leaves `scarred_head` (shown in the permanent marks, no effect).
5. **Dropped** "species may override": every corpse uses `CORPSE_ROT_DAYS`.
6. **Implemented, differently**: each `DayPassed` every rotting item's speed is worked out again and those whose speed changed are sampled anew (records whose speed holds are left alone, so the world hashes stay), not on each `TemperatureTick` (every 10 ticks, too dear for what it buys). A larder heated or cooled mid-season rots at its new speed from the next day.
7. **Implemented**: a `face` blast lights the 3×3×3 around its tile, as the shape's ring of 1 says.
