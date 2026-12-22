# T-1401 — The restless dead rise too few, and anywhere outdoors instead of in the battlefield band

**Closed:** 2026-12-22, in 0b82bc83e.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, minor (old battlefield sites only) · **Size:** S · **Status:** open

## Why

`threat-schedules.md` § Schedule by peril, Restless dead: "`count = clamp(2, 8, 2 + renown / 12)` rise from random battlefield-band tiles"; 18 § Party composition says the same ("rises at dusk in autumn from the battlefield band, `RESTLESS_PER_NIGHT` per night").

The code (`src/systems/threats/caverns.ts` `riseRestlessDead`) does two other things:

- **Count:** `min(8, max(2, floor(2 + (renown / 100) × 6)))`. At renown 30 it raises 3 (the spec says 4), at 60 it raises 5 (7), and it reaches 8 at renown 100 (the spec at 72).
- **Place:** any dry outdoor surface floor on the map. The battlefield band (15–40 tiles from the arrival edge, `src/systems/terrain/constants.ts`) is not looked up, so the dead can rise beside the fortress's own door.

No test checks the count or the place: t331 only checks that the event's count matches the spawned dead.

## What to do

Use the spec's formula (`clamp(2, 8, 2 + floor(renown / 12))`, with `RESTLESS_PER_NIGHT_MIN`/`MAX`) and pick from the battlefield band's dry outdoor floor tiles (the terrain stage that places the band knows them; expose the band or its distance range to 18). If the band has no free tile that night, raise none. If the owner prefers dead beside the fortress, change the spec instead; the count formula is a plain bug either way.

## Spec

- `docs/03-content/threat-schedules.md` § Schedule by peril (Restless dead).
- `docs/02-systems/18-threats-monsters-and-raids.md` § Party composition (restless dead), `RESTLESS_PER_NIGHT`.

## Tests

- A unit test of the count at renown 0, 12, 30, 60 and 100: 2, 3, 4, 7, 8.
- A unit test on an `old_battlefield` site: every risen dead stands on a band tile, none within 15 tiles of the arrival edge or beyond 40.

## Decision

- Count: `restlessPerNight(renown) = clamp(2, 8, 2 + floor(renown / 12))` (`threats/caverns.ts`), as the spec.
- Place: the battlefield band, kept, not dead beside the fortress. `battlefieldBandTiles` takes the dry outdoor surface floors 15–40 (`BATTLEFIELD_BAND_MIN`/`MAX`, terrain constants) tiles inward from the spec's arrival edge, the same band 03's `old_battlefield` stage lays its arms in; the threats system passes `spec.arrivalEdge`. With no such tile, none rise and no `RestlessRose` is sent (as before with no outdoor tile).
- The band is computed at runtime from the map (outdoor flag and fluid included), not stored from generation: no save change, and a band tile built over or flooded since is left out.
- Spec: threat-schedules.md § Restless dead spells out the band and the rounding; 18 § Party composition and its `RESTLESS_PER_NIGHT` row name the formula and band.
