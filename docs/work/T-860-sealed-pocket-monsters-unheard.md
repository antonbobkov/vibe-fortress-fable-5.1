# T-860 — A cavern's monsters in a sealed pocket are never announced when the pocket is opened

**Source:** [T-849](../archive/tasks/T-849-proximity-wake.md) (found by reading while making an early wake heard at the breach) · **Size:** S · **Needs:** — · **Status:** open

## Why

18 § Cavern monsters places a cavern's `initialSpawns` at random walkable tiles of its band, and a daily respawn at a random cavern tile, so some lie in a pocket of the band that the breach's open region does not reach. At the breach every sleeper of the cavern wakes with its `MonsterSpawned`, but the announcer drops the line of a monster that cannot walk to the fortress (`reachesFortress` in `src/ui/announcements.ts`: "a pocket of the cavern sealed by rock"). When a miner later digs into that pocket, no breach comes (the cavern is breached already, `TerrainApi.checkBreach`), so the pocket's monsters walk in with no line at all. T-849 made a monster woken before its cavern's breach heard at the breach (`Hostile.unheralded`); a monster whose breach line was dropped because it stood in a sealed pocket is the same gap one step later. Not yet seen in a trace; found by reading.

## What to do

- Confirm it with a unit test: a breached cavern with a sleeper in a pocket sealed by rock, the breach (no line for it), then a dug tile joining the pocket to the fortress (no line either).
- Then make the opening heard: for example, at the breach mark `unheralded` each monster whose walker label is not the breach tile's region, and announce the unheralded of a cavern when a dug tile joins their label to a fortress dwarf's (a check on the 03 dig event, or on 22's label merge), once each. Fold it into 18 § Cavern monsters and run the sweep paired with its base (lines only, so it should not move).
