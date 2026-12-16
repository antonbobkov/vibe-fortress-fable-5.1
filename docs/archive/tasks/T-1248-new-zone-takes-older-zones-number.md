# T-1248 — A new zone can take an older zone's number

**Closed:** 2026-12-16, in 4e2d32161.

**Source:** play-test 15 (`reports/audits/2026-12-15-playtest-15.md`, finding 1) · **Size:** S · **Needs:** — · **Status:** open

## Why

Zones are named by their ordinal among the zones of their type ("Tomb #1", "Pasture #2"): `zoneName` in `src/ui/messages.ts` and in `src/ui/panels/zones.ts` take the index in `buildings.zonesOfType(type)`. That list is every zone in ascending entity id (`zones.all()`, `entities.with(C.Zone)`). Entity slots are reused: `create` takes the last freed slot (`src/core/entities.ts`). So a zone made after an item or creature has died can get a lower id than an older zone of its type. Then it takes the older zone's number, and the older zone moves up one.

Seen twice in one game (Hawkfell, Craggyridge, Year 1):

- **Tombs (summer 11).** I made Tomb #1 (2 tiles) for two dead soldiers. On summer 19 I made a second, larger tomb. The status line said "Tomb #1 made: 11 tiles". The zone list then read Tomb #1 (11 tiles) and Tomb #2 (2 tiles). The 2-tile tomb, which the burial alert had named "Tomb #1's coffins ready", was now Tomb #2 (`reports/audits/2026-12-15-playtest-15/zone-number-taken-tomb.webp`).
- **Pastures (autumn 1).** I made Pasture #1 (9 tiles), then a second of 30 tiles. The new one opened as "Pasture #1 · 30 tiles", and the list showed Pasture #1 (30) and Pasture #2 (9) (`zone-number-taken-pasture.webp`).

A zone's number is how the player finds it from the log: "Stockpile #2 (Everything) is full", "Farm plot #1 has no flax seeds", "set Tomb #1's coffins ready". When numbers move, older log lines point at the wrong zone. The player also loses track of which zone they just made. Buildings are named the same way (`buildingName`, `byType`), so "Kitchen #2" may move too. That was not seen here.

## What to do

- Give zones a stable order: by creation, not by entity slot. For example, keep a per-type creation counter or a creation tick on the zone, saved, and sort `zonesOfType` by it. Or keep "#n" as a saved number given at creation that never changes. A removed zone's number is then not reused until the player makes another, or never; pick one and say it.
- Do the same for buildings' ordinals if `byType` has the same slot-order cause.
- Older saves: number the zones present at load in their current order, so nothing moves on load.

## Spec

- `docs/02-systems/14-buildings-and-rooms.md`: say how a zone's ordinal is fixed (creation order, stable across removals of other kinds of entity and across save/load).
- `docs/04-implementation/ui-screens/panels.md` (the zone menu's list "each kind by its ordinal") and 24 § the log's names: unchanged wording, stable numbers.
- `docs/04-implementation/save-format.md` if a new saved field is added.

## Tests

- A unit test: make zone A of a type, free an entity slot (kill a creature or destroy an item), make zone B of the same type. A stays "#1" and B is "#2".
- The same after a save and load.
- If buildings share the cause, the same test for two workshops of one type.

## Decision

- **A saved number, given at creation.** `Zone.number` and `Building.number` are set when the zone is made or the building placed (every placing path: `PlaceBuilding`, the wagon, a ruin's wreck, piece or armed trap) and never change. Sorting by a creation tick or counter was rejected: removing an older zone would still renumber the rest, and the log's old lines would point at the wrong zone.
- **Next number = highest standing number of the type + 1.** It never takes a standing zone's number. A removed zone's number comes back only when it was the highest (remove #3, the next is #3; remove #2 of three, the next is #4 and the gap stays). This needs no saved counter, keeps numbers compact, and the one reuse case is the newest zone, usually a mistake undone at once.
- **Systems keep the slot order.** `zonesOfType` and `byType` still list by slot, which the systems iterate in, so no simulation behaviour changes. The UI lists by number: the zone menu, the animals panel's pasture choice, the look view's pasture options and the military barracks picker. The unburied alert's `{tomb}` names the lowest-numbered tomb.
- **Buildings shared the cause** (`buildingName` used `byType` order), and are fixed the same way. Squads carry a saved name, and with `SQUAD_MAX_COUNT` 6 below the 8 preset names a new squad's name is never a standing squad's, so they need nothing. No other UI shows a per-type "#n" (the jobs panel's "Trade, depot #n" now reads the depot's number).
- **Older saves:** at load, 14 numbers each type's unnumbered zones and buildings after the highest of that type, in slot order: what the save showed before.
- **World hashes:** the flat-test hashes move only because the wagon now carries `number: 1` (checked: with `number` stripped from every component, all six checkpoints equal the old golden). Re-recorded `world-hashes`.

## Progress

Done on branch `t-zone-ordinals`: numbers saved on zones and buildings, the UI reads them, older saves numbered at load, spec 14 § Names and numbers; `test/unit/buildings/t1248-zone-numbers.test.ts` (5 tests, each fails without the fix). CI run 49756139387 green (unit 7157 passed in 4 shards, e2e 64 passed).
