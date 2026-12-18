# T-1361 — Decide: in graphics a desert reads as olive grassland and a wetland as a dry green wood

**Closed:** 2026-12-18, in fc6b4a65c.

**Source:** play-test 26 (`reports/audits/2026-12-18-playtest-26.md`, finding 6) · **Size:** M · **Needs:** a decision, then mock-ups for the owner · **Status:** done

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

2026-12-18, by the orchestrator, after the mock-ups: desert B (no grass, sand floor, one tone) and wetland C (pools with reeds, a mud ring, bare mud banks). No sapling regrowth in the desert is fine: it's a desert (logged in `fun-features.md`, keep).

## Mock-ups

The page: `reports/designs/2026-12-18-biome-looks.html`. The code that drew them is on branch `t1361-mockups` (not for master): Vite patches over the generator's stages and the bare-floor tone, drawn by the game at 1920 × 1080 on Crackmoor (region 477) and Mirereach (region 553) of seed `deep-8980-1`.

- **Desert A, bare.** No grass on the soil floors; the floors stay sand and silt, drawn as now. Pros: the least change. Cons: the silt tenth and the one-in-four darker tile make a quilt; still reads a little patchy.
- **Desert B, sand.** No grass, every surface floor sand, bare sand drawn in one tone. Pros: reads as a desert at a glance, in graphics and in glyphs. Cons: loses the silt (used by nothing) and the desert's few saplings never regrow (no grass).
- **Desert C, tufts.** As B, with grass kept on a sparse patch share (about 8%). Pros: a little life. Cons: the tufts read as grassland again from a distance.
- **Wetland A, pools.** A tenth of the dry ground as shallow pools (level 3) in hollows, reeds by them from the conversions. Pros: water at hand, a marsh at a glance. Cons: the ground between is the same bright wood.
- **Wetland B, + wet ground.** As A, with mud within two tiles of a pool (drawn as wet grass and puddles). Pros: the pools sit in darker wet ground. Cons: the banks still carry grass to the water's edge.
- **Wetland C, + bare banks.** As B, with no grass within one tile of a pool (bare mud). Pros: reads as bog; the pools have banks. Cons: less grazing by the water.

**Picked:** desert B and wetland C.

## Progress

- Built as picked: desert soil is sand 100 in the content; stage 9 lays no grass where the biome has no grass tints; the renderer draws bare floor in one tone in such a biome. Wetland: stage 2b lays the marsh pools (stream `terrain.marsh`), the water pass sets them to level 3, stage 9a lays the mud and bare banks; reeds come from stage 10 as by any water. The site summary names "shallow marsh pools" and no longer says a wetland has no water.
- The built maps match the mock-ups: Mirereach's counts are C's exactly (4,874 grass, 922 water, 1,825 mud); Crackmoor has no grass and all-sand floors (cleaner than B, whose ramps kept silt).
- Test: `test/unit/terrain/t1361-desert-and-wetland.test.ts`.
