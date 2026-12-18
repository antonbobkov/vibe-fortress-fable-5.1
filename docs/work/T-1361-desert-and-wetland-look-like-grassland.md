# T-1361 — Decide: in graphics a desert reads as olive grassland and a wetland as a dry green wood

**Source:** play-test 26 (`reports/audits/2026-12-18-playtest-26.md`, finding 6) · **Size:** M · **Needs:** a decision, then mock-ups for the owner · **Status:** open (decide)

## Why

At 1920 × 1080 in graphics, on seed `deep-8980-1`:

- **Desert** (Crackmoor, 29,7; `desert-arrival.webp`). The world map's tile is sand yellow and the summary says "desert", "No water on the surface" and "summer 36°C". The local map is olive and green: every surface tile inspects as "Sand floor, grass", and the minimap is green. Pines stand among cacti and sunfruit. The desert things are there (boneyards, cacti, salt crusts, camels, 41°C heatwaves), but the ground says grassland.
- **Wetland** (Mirereach, 41,8; `wetland-arrival.webp`). The world map calls it wetland, wetland teal. The local map has no water on the surface at all, and the site summary says so. It is a bright, even green willow wood with reeds. Nothing reads as bog: no pools, no mud, no darker ground.

The spec gives both their looks only partly:

- `regions-biomes-and-traits.md` § Biome surface gives the desert no grass tints ("—") and no flowers, and its soil is sand 90, silt 10. 03 stage 9 sets the `grass` flag on "remaining soil floors" in every biome, then ends: "soil, trees, shrubs and grass only where the biome has them." Sand is a soil, so the desert gets grass, drawn in the default tint.
- The wetland row is soil silt, peat and clay with trees 0.10 and shrubs 0.10, tints `moss_green`, `grass_deep`. No stage lays standing water for a wetland: its water comes only from a river trait. A wetland with no river is a wood on peat.

## Options

1. **Desert: no grass on sand.** Stage 9 skips the `grass` flag where the biome has no grass tints. Sand then draws as sand (the material's own colour), as bare rock draws as rock. Pines stay; they're in the species weights.
2. **Wetland: lay pools.** A new stage-9 step for `wetland`: shallow water (levels 1–3) in the lowest hollows, a share of the surface such as 8–15%, as standing water on soil. It is drinkable, so a wetland would no longer say "No water on the surface". That changes the biome's play: water at hand, but mud and wading.
3. **Wetland, smaller:** no water, but a darker, wetter-looking ground: `mud` on a share of the soil floors at generation, and peat floors drawn darker.
4. **Leave both**, and rename what the summary says so a player expects it ("dry wood on peat").

My pick: 1 and 2. A desert with sand and a swamp with water are what a player chooses those sites for. 2 needs a sweep for the change in thirst deaths.

## Spec

- `docs/03-content/regions-biomes-and-traits.md` § Biomes, § Biome surface.
- `docs/02-systems/03-terrain-and-mining.md` stage 9.
- `docs/02-systems/23-rendering.md` (the ground's look in graphics), with mock-ups for the owner before any look change.

## Tests

- A worldgen test: a desert map has no `grass` on sand floors.
- If 2: a wetland map lays standing water on its share of the surface, and the site summary names it.

## Decision

2026-12-18, by the orchestrator: fix both. A desert draws as sand (no grass on sand floor), and a wetland gets marsh pools and wet ground on the local map. Make 2-3 mock-ups first; the orchestrator picks (a play-test finding, not an owner look issue).
