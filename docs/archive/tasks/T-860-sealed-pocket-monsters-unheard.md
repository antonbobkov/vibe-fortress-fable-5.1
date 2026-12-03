# T-860 — A cavern's monsters in a sealed pocket are never announced when the pocket is opened

**Closed:** 2026-12-02, in 4bde3562, 257161ec.

**Source:** [T-849](T-849-proximity-wake.md) (found by reading while making an early wake heard at the breach) · **Size:** S · **Needs:** — · **Status:** open

## Why

18 § Cavern monsters places a cavern's `initialSpawns` at random walkable tiles of its band, and a daily respawn at a random cavern tile, so some lie in a pocket of the band that the breach's open region does not reach. At the breach every sleeper of the cavern wakes with its `MonsterSpawned`, but the announcer drops the line of a monster that cannot walk to the fortress (`reachesFortress` in `src/ui/announcements.ts`: "a pocket of the cavern sealed by rock"). When a miner later digs into that pocket, no breach comes (the cavern is breached already, `TerrainApi.checkBreach`), so the pocket's monsters walk in with no line at all. T-849 made a monster woken before its cavern's breach heard at the breach (`Hostile.unheralded`); a monster whose breach line was dropped because it stood in a sealed pocket is the same gap one step later. Not yet seen in a trace; found by reading.

## What to do

- Confirm it with a unit test: a breached cavern with a sleeper in a pocket sealed by rock, the breach (no line for it), then a dug tile joining the pocket to the fortress (no line either).
- Then make the opening heard: for example, at the breach mark `unheralded` each monster whose walker label is not the breach tile's region, and announce the unheralded of a cavern when a dug tile joins their label to a fortress dwarf's (a check on the 03 dig event, or on 22's label merge), once each. Fold it into 18 § Cavern monsters and run the sweep paired with its base (lines only, so it should not move).

## Decisions made in the work

- **Confirmed first.** `t860-pocket-heard.test.ts` on `0cecaa3d`: the sealed sleeper's breach line is dropped and the dug seam brings no `MonsterSpawned`; a blast-woken monster in the pocket lost its `unheralded` at the breach with no line.
- **18 decides, by the announcer's own rule.** The reach rule (`fortressLabels`, `reachesFortress`) moves from `src/ui/cavern-reach.ts` to `src/systems/threats/reach.ts`, which the UI re-exports, so 18's mark and 24's dropped line read the same labels. Every `MonsterSpawned` 18 emits for a waking or respawned monster (breach, blast, a dwarf near, the daily respawn) sets `unheralded` when the monster cannot walk to a fortress dwarf then, and clears it when it can. The event is still emitted (24 drops the line as before), so the breach's events are unchanged.
- **Heard when it first can walk to the fortress**, asked on every `TilesChanged` (18 already subscribes) and at its cavern's breach: an `unheralded` monster that now reaches gets its `MonsterSpawned`, once, ascending id. No check of `cavernBreached` on `TilesChanged`: a monster can only reach the halls through an opened cavern. At the breach an `unheralded` monster still sealed off is not emitted again, so a repeated breach announces nothing new (T-193's test). Not on 22's label merge: the dwarves' labels are read only when some monster is waiting.
- **Rare double line, accepted.** 18 judges reach in the dispatch of the tick that woke the monster; 24 judges it on the next tick. A pocket joined in exactly that next tick gives the line twice (one cavern line, counted twice). No such tick has been seen; the cost is one miscount in a log line.
- **Saves**: `Hostile.unheralded` was already saved; an older save's sealed-pocket monsters carry no flag and stay unheard (as before).
- **T-849's roost and blast tests** now place a dwarf in the cavern at its breach, as a real breach has; with none, the pocket stays sealed and they are rightly not announced. Their expectations are unchanged.

## Measured

- **Paired sweep** 46907118540 (`4bde3562`) against 46900756216 (`0cecaa3d`): 0 of 80 timelines moved, deaths 0, living 0, paired verdict pass. Lines only, as expected. The job `sweep (p4-2, 100)` fails on both runs with the same invariant (`dwarf.frozen-2d (idle/Fighting)` from tick 357600, Norna Thunderstair): master's, not this task's ([T-871](../../work/T-871-frozen-fighter-p4-2.md)).
- **CI** 46907111874: success; e2e 47 passed.
