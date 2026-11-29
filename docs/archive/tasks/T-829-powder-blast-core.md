# T-829 — Deep powder P1: the blast core and the powder chain

**Closed:** 2026-11-29, in 65b4ddae, bf90828b, f943e974, 47f712f1, cb14415b.

**Source:** [Deep Powder and Sealed Vaults design](../../../reports/designs/2026-11-28-deep-powder-and-vaults.html), signed off by the owner on 2026-11-28 · **Size:** L · **Needs:** — · **Status:** open

## Why

The owner asked for a way for dwarves to make powder and explosives, with the same drawbacks as the Gloam's charges (design § 1–4). This phase is also the blast that Siege Breakers' powder crew (T-826) is built on.

## What to do

- Nitre bed (building), `nitre`, `brimstone` (mineral placed beside magma, on its own stream so other minerals stay put), the alchemist's two recipes, `powder` and `powder_keg`.
- The `blast` designation and its preview, the miner's packing, the fuse and its closed zone, the blast itself (cube sizes by keg count, the cap), the yields table, noise, thoughts and woken cavern creatures, and the misfire by mining skill.
- Arenas: misfire rates at skill 0, 5 and 10; blast sizes; yields. A no-change sweep and instrument.

## How to work it

- The design is [Deep Powder and Sealed Vaults](../../../reports/designs/2026-11-28-deep-powder-and-vaults.html), revision 4, signed off by the owner on 2026-11-28: "Start implementing the design (it looks good). As before, don't treat it as a strict spec." Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (03 terrain, 05 materials and fire, 07 farming, 12 workshops, 13 items, 17 health, 18 threats, 25 runecraft, and the content files and strings) as usual.
- The blast is shared with Siege Breakers' Gloam powder crew (T-826): build it once, in one place, with its rules read from one set of constants.
- The three-year script makes no powder in v1, so the balance sweep should not move. Prove it with a sweep paired with a base sweep at the same commit (`npm run sweep:compare`, T-819's rule), plus the instrument. Anything that does move needs its largest movers traced before it is adopted.
- Prove the mechanics in arenas (the combat-pace style, 24 trials per variant) and unit tests.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).

## Decisions made in the work

- **The cube stands on the charge's level, not centred on it.** The design centres the cube on the tile and makes its lowest level floor, which leaves a pit one level below the passage the charge was packed from (and a Gloam charge against a gate would open a pit, not a doorway). The cube is centred on the face's column and its lowest level is the face's: a hall level with the passage, and the levels above opened. A floor tile designated is the same rule, so a blast never digs down.
- **One module, one entry point.** `src/systems/terrain/blast.ts` holds every rule of § Blasting and reads `terrain/constants.ts`; the terrain API's `blast(spec, ctx)` (the core's `BlastRequest`: centre, shape, strength in kegs, cause, byId) is the entry point a charge, a misfire and T-826's Gloam crew use. The shape is a union (`cube`, a misfire's `slab` and `face`) that T-833's line joins; the strength is the keg count that T-830's chains raise. `misfirePermille`, `rollMisfire` and `misfireShape` are exported for the Gloam crew.
- **The fuse zone is closed to entry, not to those inside.** A forbidden-style zone would trap a dwarf in its middle. 22's passability now has a `closedZoneAt` hook: a tile of a charge's zone blocks every fortress mover except one standing in that same zone (the movement helper puts the zone into the mover options), so those inside walk out and nobody walks in. Paths of a mover in a zone skip the path cache. The zone is the cube and a ring of `BLAST_KNOCK_RADIUS` (2) every way, the region the blast knocks down.
- **The fuse waits for dwarves only.** A dwarf in the zone walks out (10's new flight, after fire's); the fuse is lit when none is inside. A tame animal does not hold it: a sleeping cat in the zone goes up with the rock (fun-features). A dwarf who cannot leave (downed, shut in) holds it for good; the player takes the charge up with `UndoDesignation` before it is lit, and its kegs come back. Once lit, nothing cuts it, as the design says for the Gloam.
- **The misfire is rolled at the first `JobStarted`, by the packer's skill; a great charge's chance is doubled.** The design's "a great charge's longer packing gives a misfire more time to land on the dwarf" had no effect with one roll a charge and a misfire point that is a share of the packing, so a great charge (twice the packing) has twice the chance: 1 in 4 at skill 0. Skill 5 is 75 per mille (the even fall, rounded toward the unskilled).
- **A misfire's slab wounds at 35%, a charge's cube at 70%.** At 70% every misfire slab killed its miner on the spot; at 35% the miner is down at once and, with no medic, bleeds out in six to eight hours (arena): "a downed miner is a medical case, not always a death". `MISFIRE_WOUND_PERCENT` is new.
- **The yield.** Stone and `soil_drop` soil at half their dig rates (150 and 250 per mille); ore and bone tiles half their count, rounded down, per material and per blast; gems shatter half the time; plants and constructions drop nothing. Everything is scattered over the floor the blast left, on the new stream `03.blast`, so digging draws the same numbers as before. A blast mines nothing (no `MineralMined`, no `VeinFound`).
- **Items, buildings and fire.** Loose items in the cube are destroyed but metal, which falls; 14 removes every building on its tiles and destroys what it linked or held but metal. Burnable ground left in the cube and the ring of 1 is lit through `TileIgnited { dwarfId: 0 }`. Fluids stay and flow through 04's `TilesChanged`. Constructions left unsupported collapse by 03's existing rule.
- **Noise.** `Blasted` gives every dwarf `heard_a_blast` (−1) and, within `BLAST_NEAR_RADIUS` on any level, `blast_beside_me` (−4) instead; the miner of a charge that went off as it should gets `lit_the_fuse` (+3). 18 wakes every sleeping cavern monster within `BLAST_WAKE_RADIUS` (30, any level) with its `MonsterSpawned`. A breach announces itself by 03's `CavernBreached`.
- **The nitre bed is a holder of the drying rows, worked by haulers.** The design has a farmer fill it and an alchemist scrape it. The drying rack's machinery already holds items, counts their days and spawns their product; the nitre bed is a 2×2 holder of one drying row, `ripen_nitre` (4 dung or guano, either or both, and 1 potash, 28 days, 3 nitre), on a soil or muddy floor under a roof; its row gains nothing outdoors. Drying rows gained a `holder` (the building that works them), a second input type (`alsoInput`), a fixed output material and the `roof` mark; a rack's capacity is its row's `wants` count. 13's anchor search for an impassable holder now looks beside each footprint tile (a 2×2 bed in a room's corner had no walkable tile beside its origin). No farmer or alchemist job: hauling is the work.
- **Brimstone after the volcano (stage 8b).** Placed in stage 7, the volcano's pipe (stage 8) could not host it. Stage 8b places every mineral row whose hosts are "any rock within *n* of magma" on its own stream; the clusters alternate between rock above the Sea of Fire's reach (pools, a pipe) and the Sea's rim, so cavern two's magma has brimstone and the design's "first brimstone in Year 2 or 3" holds. Its count is 4 at wealth 2, radius 2, scaled by the ore multiplier. Proven by a test that regenerates three maps without it: every other tile is the same.
- **The keg's barrel.** "5 powder and 1 barrel" would take a barrel of ale; a recipe input "(empty)" now takes a container of its kind that holds nothing and uses it up.
- **No pick to pack.** `pack_charge` is mining work with no tool, so a miner without a pick (one whose pick another took) still packs.
- **The tool.** `[S-k]` in the designate panel (Shift, as setting a fire is), pressed again for one more keg up to four; one charge a box, on its first corner; `Kegs [-] n [+]  clears w×w×h`; the map shows the cube and the zone's ring under the pointer before the click. A packed charge has no glyph on the map yet (T-NEW below).
- **Nitre and blasting powder are of class `soil`, not `stone`.** The first paired sweep (bf90828b against 4514d7af) moved 17 of 80 timelines; a trace sweep at shift 0 with no brimstone placed moved the same 5 by the same figures, so it was not the rock: the caravans' craft goods draw their material from every material of class `stone`, and the two new stone materials changed those draws (a nitre figurine). As `soil`, a loose earth, they are in no caravan pool.
- **Content and names as the design gives them**, with materials `nitre` and `blasting_powder`, items `nitre`, `powder` ("blasting powder") and `powder_keg` (δ), the colour `brimstone_yellow`, and the job `pack_charge` (xp 12).

## Measured

- Arena (`test/perf/t829_blast_arena.test.ts`, 24 trials a variant; [report](../../../reports/audits/2026-11-28-t829-blast-arena.md)).
- Paired sweep against master `4514d7af` (run 46206157769): run 46231579553 at `47f712f1`, **0 of 80 timelines moved**, paired deaths 0, living 0, `pass`. The first sweep (17 of 80 moved) and its trace are in the report.
- Annual instrument: run 46231581791, pooled median 13, worst 9.75, living 155.38, `pass`.
- Arena: misfires 3, 2 and 2 of 24 at mining skill 0, 5 and 10; 5 of 24 for a great charge at skill 0; no dwarf in a fuse zone at a lighting in 120 trials; cubes of 27, 75 and 245 tiles; the yield at half the stone.

## Follow-ups (T-NEW)

- [T-NEW: show packed charges and their fuse on the map](../../work/T-837-charge-on-map.md)
- [T-NEW: the minerals exporter never tags coal `fuel`](../../work/T-838-coal-fuel-tag.md)
