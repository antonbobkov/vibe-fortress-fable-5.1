# T-870 — The Gloam powder crew packs against a raised drawbridge

**Closed:** 2026-12-03, in 56b3e715, 60d88e7a.

**Source:** [T-826's work file](T-826-siege-breakers-powder-crew.md) (a decision made in the work) · **Size:** S · **Needs:** T-826 · **Status:** open

## Why

The Siege Breakers design (§ 2, the powder crew) lists "a raised drawbridge's span" among the faces a powder charge is packed against. T-826 took doors, built walls and fortifications, and thin rock; a raised drawbridge holds against the crew as it does against the ram, so a moat with a raised bridge is a full answer to the crew today.

## What to do

- Let the powder crew's face search (`planCharge` in `src/systems/threats/powder.ts`, through `planBreach`) take a raised drawbridge's span as a face where no door serves, standing on the bank before it; the blast's cube takes the bridge (14 removes a building on its tiles) and opens the way over the channel only if the cube reaches the far bank.
- Decide whether the blast should leave the channel crossable (it does not, if the span is gone and the channel stays open): if not, the crew's charge at a bridge only destroys the bridge, which may be the right trade-off.
- A unit test and the arena's `moat` variant with a raised bridge.

## Decisions made in the work

- **The blast fills no channel; the bridge goes, the moat stays.** No new blast rule. The charge is laid on the span's outer tile, and 03's cube does what it does anywhere: 14 removes the bridge (a building on its tiles), and the channel's `open` tiles stay open, since a blast opens tiles and fills none. The way is open only where the cube's floor reaches round the channel to the far bank: a channel narrower than the cube cut through rock or built walls (one tile at the end of a corridor through granite, the arena's `moat+bridge`). A moat the cube cannot reach round (two tiles in that corridor, or a channel across open ground) holds, and the crew has spent its keg on the bridge. That is the trade-off the work file named, kept as a fun feature: the fortress loses a bridge and a mechanism, the moat holds, and with the bridge down the raid's archers can shoot across the moat into the gate. Filling the channel with rubble would have made the blast a second rule for one face and changed the dwarves' own blasts.
- **A raised bridge is a face on the walls' pass, for the powder crew only.** `BreachFaces.bridges` makes a raised drawbridge's tiles faces on the second pass of `planBreach`, with built walls, so a door that serves comes first; the ram and the picklock leave `bridges` off and are unchanged. The search goes over the span from the goal's side, tile by tile, to the outer tile, whose stand is the bank before it (cardinal first). A bridge tile always "shuts the party out" (`shutsAway`): its outer tile has only the channel and the party's bank beside it, and the search came to it from the goal's side. A lowered bridge is ground and no face.
- **`kind` `bridge`, named "north drawbridge (granite)".** The plan's and the events' `kind` is `bridge`, its material the bridge's. The blast's line is "A blast has brought down the north drawbridge (granite)!" and the Threats panel's "The charge has brought down the north drawbridge (granite).", not "torn open": whether the way is open is the channel's.
- **The arena's walls block by their kind alone.** The arena stubbed every wall it set as a blocking building, so a rock tile a blast left floor stayed blocked; walls are impassable by their kind, so the stub is now only for fortifications, and a blasted tile is ground. It changes only what happens after a blast in the earlier variants.

## Measurements

- **Arena** (`test/perf/t826_powder_crew_arena.test.ts`, run 47045644110, 24 trials a variant, T-826's peril-4 raid with a blaster and a porter, one keg, no marksdwarves):
  - `moat` (no bridge, as before): no crew packed; 24 of 24 held.
  - `moat+bridge` (a one-tile channel at the corridor's end, a raised bridge as the gate): every crew packed at the span (`bridge:granite`); 23 fuses lit and blown, 1 early (past half); the way open in 23 of 24, the civilian dead in 24.
  - `moat2+bridge` (a two-tile channel, the bridge one by three): every crew packed; 20 blown, 4 early; no way opened (24 of 24 held), but the civilian was shot in 20: with the bridge down, the raid's archers see through the gate across the moat. 31 raiders dead over the trials (the early blasts and the moat).
- **Sweep, paired** (base `79e96f4e` run 47043419306 on `t870-base`; T-870 `56b3e715` run 47045650573; `npm run sweep:compare`): **pass**, 0 of 80 timelines moved (the three-year fortress has no drawbridge). Deaths 177.75 → 177.75, living 1024.5 → 1024.5.
- **Defence** (run 47045653973): pass, 6.50 of 8 seeds turn every raid back, 6.63 see a soldier's kill. **Instrument** (run 47045657454): pass, median 12.94, worst 9.63, sum of the living 151.88.
- **CI** (run 47045647559 at `56b3e715`): pass, e2e 47 passed.
