# 19 Defense & Traps

**Owner:** `systems/defense` · **Depends on:** [14-buildings-and-rooms.md](14-buildings-and-rooms.md), [16-combat.md](16-combat.md), [17-health-and-medicine.md](17-health-and-medicine.md), [04-fluids.md](04-fluids.md), [18-threats-monsters-and-raids.md](18-threats-monsters-and-raids.md), [22-pathfinding-and-spatial.md](22-pathfinding-and-spatial.md)

## Purpose

Let the map be a weapon. Own the behavior of traps, the detection side of mechanisms (what steps on a plate, what a lever pull does), the patterns that walls, bridges, floodgates and fortifications make possible, war-animal stations, and the retreat logic behind the hearth alert. 14 owns placement and the state of doors, bridges and floodgates; 16 owns fighting; this system owns triggers and defense-specific rules.

## Concepts

- **Trap**: a building with a `trap:<kind>` tag: `stone_fall`, `spike`, `cage`, `weapon`, `blast`.
- **Armed / spent / jammed**: trap states.
- **Trigger**: an entity entering a trap or plate tile, or a fluid condition on a plate.
- **Mechanism trigger**: the event this system sends to 14 when a plate condition changes or a lever job completes.
- **Blast trap**: a powder keg or a cask of blasting oil wired through a mechanism, set off by its link (§ Trap kinds).
- **Retreat tile**: where a civilian goes on hearth alert.
- **Station**: a chain building or a squad station tile where a war animal waits.

## Rules

### Trap targeting

Every trap has a `mode`: `enemies` (default) or `all`. Under `enemies`, a trap triggers for creatures whose faction is `hostile:*` or `deep`, for `wild` creatures, and for stealthed creatures (which are spotted by the trigger); never for `fortress` or `trader:*` creatures. Under `all` it triggers for anything but the fortress's tame animals. Under `anyone`, the mode of a ruin's armed old trap (02 § Ruins, 14 § Wrecks), which no faction owns, it triggers for every creature, the fortress's dwarves and tame animals too: the new expedition's first miner into the old gate as surely as the first goblin. The player cannot set `anyone`; choosing `enemies` or `all` (`SetTrapMode`) makes the old trap the fortress's, and from then on it is one of the fortress's traps. No one keeps a trap under `anyone`: it gets no `rearm_trap` or `clean_trap` job, so a spent or jammed old trap waits until its mode is chosen. Triggering is evaluated from the batched `EntitiesMoved` event each tick, against the `trapTiles` index; a creature that enters a trap tile by falling or by being pushed also triggers it.

### Trap kinds

| Kind | Materials (14) | On trigger | After |
|---|---|---|---|
| `stone_fall` | 1 mechanism, 1 raw stone | The stone drops: `DamageDealt { blunt, amount: STONE_FALL_DAMAGE × density(stone) / 100 }` to a random part with head weight doubled; the stone becomes an item on the tile | `spent`; `rearm_trap` job (labor `mechanics`, input 1 raw stone) when `autoRearmTraps` |
| `spike` | 1 mechanism, 1–3 spears or spikes, a link | Only when *extended* by a linked lever or plate: each spike attacks every creature on the tile with `pierce` at `TRAP_SKILL` (16 resolution, no dodge for surprised targets; a spike item has no weapon row, so it attacks with 16's unarmed base damage, while installed spears use their weapon row); a lever can extend and retract repeatedly; a plate extends on trigger and retracts on reset | never spent; spikes do not break |
| `cage` | 1 mechanism, 1 empty cage | If `size(creature) ≤ CAGE_MAX_SIZE`: the creature is removed from the map into the cage item (`CreatureCaged`); the cage item stays on the trap tile until hauled; larger creatures, and a summon (25 § Summons), which would fade in the cage, trigger nothing and walk over | `spent`; `rearm_trap` with a new empty (unoccupied) cage |
| `weapon` | 1 mechanism, 1–3 weapons | Each weapon attacks the creature as in 16 at `TRAP_SKILL`; with `TRAP_JAM_PERMILLE` × (corpses on the tile + 1) the trap jams | `armed` unless jammed; `clean_trap` job (labor `cleaning`) unjams; corpses stay under ordinary refuse hauling or burial |
| `blast` | 1 mechanism, 1 item tagged `keg` (a powder keg, or a cask of blasting oil) | Never on a creature's step: only when a linked lever or plate sends it a signal (below) | Gone with its own blast; a trap whose keg water spoiled is `spent`, and `rearm_trap` brings a new keg |

A trap's load is installed, not consumed (14 § Placement): it is the trap's `loaded` items (`TrapRecord.loaded`); the stone that falls and the cage that catches leave it, and a rearm installs a new one. When the trap is removed (`BuildingRemoved`, taken apart or destroyed), its loaded items are dropped on its tile, so a trap taken apart gives back its mechanism (14) and what it is loaded with then, once: a stone-fall trap that has fallen gives back no stone, one rearmed since gives back the new stone.

**The blast trap** is the fortress's own charge, laid ahead of time: a keg in a corridor, a gate or under a bridge, wired to a lever or a pressure plate. Any signal its link sends sets it off, `on` or `off` (a lever pulled either way, a plate's first edge), after 14's `LINK_DELAY_TICKS`, as a door locks or a bridge rises. It goes off as 03's one blast (03 § Blasting): a `cube` of its kegs (a powder keg 1, a cask of blasting oil `OIL_KEGS`) centred on its tile and standing on its level, `cause` `trap`, `byId` 0, with the blast's wounds inside, its knock-down in the ring of `BLAST_KNOCK_RADIUS`, and every tile, building and item in the cube gone. So the corridor it fires in is a hall 3 wide and open two levels up afterwards, and the trap goes with it; a door or bridge in the cube goes too, and a lever or a soldier within the ring is knocked down. Its keg is spent when it goes off. Two blast traps whose cubes reach each other, or one that another blast reaches, join that blast's chain (03 § Blasting, chains: its keg is taken in and spent), so two traps on one lever side by side go off once, as two kegs. The trap's hazards are powder's (03 § Blasting, the hazards), checked each tick while the fortress has an armed blast trap: a fire that reaches it (within `POWDER_FIRE_RADIUS`, through air) or a tile at `POWDER_IGNITE_C` sets it off at once (`cause` `fire`); water at level 1 or more on its tile spoils a powder keg in it, which is destroyed (`wet`) and leaves `KEG_WET_POWDER` wet powder on the tile (`PowderSpoiled`), and the trap is `spent` (`TrapSpent`). A cask of blasting oil is not spoiled. A spent blast trap set off by its link does nothing but say so (`TrapTriggered { trapId, creatureId: 0, kind: 'blast', outcome: 'dud' }`). Taken apart, it gives back its keg, as any trap gives back its load.

`TrapTriggered { trapId, creatureId, kind, outcome }` is emitted for every trigger. A trap tile is walkable; dwarves cross their own traps safely under `enemies`.

Caged creatures: the cage item with an occupant can be hauled to a stockpile accepting `furniture/cage`, placed as a `cage` building (14), sold to a caravan (20 values exotic creatures), tamed (08), or released (`ReleaseCage`: the creature reappears adjacent; hostile creatures resume hostility).

### Pressure plates

Each tick, for each plate: evaluate its trigger condition from the plate's settings (14):

- `creatures { minSize, includeFortress }`: any creature on the tile with `size ≥ minSize` and (faction matches: hostiles, wild, deep, and fortress creatures only if `includeFortress`).
- `water ≥ n` / `magma ≥ n`: the tile's fluid.

A plate with no trigger set uses `creatures { minSize: 0, includeFortress: false }`: hostiles, wild and deep creatures of any size. When the condition changes from false to true, emit `MechanismTriggered { sourceId: plateId, on: true }`; from true to false, `{ on: false }`; both subject to `PLATE_RESET_TICKS` (14) between edges. 14 toggles linked targets. A plate linked to a bridge, a floodgate and a spike trap makes a corridor trap with no dwarf involved.

### Levers

The `pull_lever` job (14) completes here: `MechanismTriggered { sourceId: leverId, on: toggled state }`. 14 applies the change after `LINK_DELAY_TICKS`. The lever panel shows linked targets and their current states.

### Doors, bridges, floodgates as defense

All owned by 14; this system documents the patterns the design guarantees work, and the tests in `04-implementation/acceptance-tests.md` check them:

- **The gate**: a drawbridge over a channel (a moat one tile wide, any depth, or filled with water) linked to a lever inside. Raised: no path, and a corner no walker cuts (22 § Edges), so a bridge set in a doorway holds with the tiles beside it dug. Hostiles loiter and retreat (18).
- **The airlock**: two doors with `lock_on_alert`; civilians retreat behind them. A locked door is a corner no walker cuts (22 § Edges), so doors at right angles hold with a dug tile between them: a second line with a door on each way out of a stair's foot needs no wall at the foot's corners while its doors are locked. An unlocked one is a corner only to those it stops.
- **Against a siege's ram** (18 § Siege breakers): a metal gate door, which the ram takes two days to break (a stone one a day, wood half a day); a second line locked on the alert below a stair, which the ram's trollkin cannot climb; a raised drawbridge or natural rock, which no ram breaks (built walls it breaks, in two to three days). The crew are two trollkin with no armour: down one and the ram is dropped. Marksdwarves shoot the crew before any other foe they can hit (16 § Targeting), so the gate wants a fortification that sees the tiles before it: one set in the gate's own wall two tiles aside sees the approach, but not the crew at the door, and a gallery across from the gate or a corridor the crew must walk sees both. A dropped ram saves a built wall, and the gate it was working: the crew's survivor leaves it and does not strike it again. Another of the siege's trollkin that comes to the gate by chance goes on breaking it from the ram's work, at half the ram's rate (a day at wood, two at stone, four at metal for the work the ram had not done).
- **Against a picklock** (18 § Siege breakers, T-823): a metal door, whose lock is barred; an airlock, so it picks twice (half a day for each lock of wood, a day for stone); a cage trap on the tile outside the gate, where it stands to work (it is size 45); a war dog posted inside the gate, which hears it within 8 tiles and barks, and it runs; a soldier posted there, who raises the cry; a candle stand or lantern lighting the gate, so that a dwarf who hears it within 10 tiles sees it at the lock, and it runs. A dwarf who only hears it in the dark gives the alert ("Someone is working at the lock of the north door.") and time to lock the door again once it is picked.
- **Against a sapper** (18 § Siege breakers, diggers, T-824): it digs soil only, so a gate and halls cut into rock hold, and so does a moat dug through the soil down to the rock (it goes under a moat cut only into soil, within two levels of where it starts); it never digs anything built, so built walls with a paved floor inside them (no stair can be cut up through a built floor) hold too; and it never digs beside water it can see. Its tunnel is heard (any dwarf within 12 tiles, a miner within 24) and then drawn on the map to the tile it will break into: a squad posted there meets the party coming out of a tunnel one tile wide, one at a time, and the sappers are weak fighters. A tunnel that broke through stays open to the next raid until it is walled up.
- **Against a rockgnaw** (18 § Siege breakers, the rockgnaw, T-825): it gnaws rock too, slowly (three to six hours a tile) and loudly, so no gate in rock holds it; only built walls (with a paved floor behind them) stop it outright. Its driver walks behind it and the beast works only with the driver near: kill the driver (marksdwarves shoot a rockgnaw's driver before the beast, 16 § Targeting) and the beast slips its chain and turns on the Gloam beside it. Sound the rock: the tunnel is heard (12 tiles, a miner 24) and drawn on the map, so a squad and an archer posted at its mouth meet the beast first and the party behind it in a tunnel one tile wide. A second line locked on the alert behind the mouth holds the party after it: a party digs one tunnel, and only from outside, so a party that came in through a broken gate or an old tunnel does not dig round the second line either. Wall up an old tunnel before the next siege. An engraved wall in its way costs the engraving and buys three hours.
- **Against a powder crew** (18 § Siege breakers, the powder crew, T-826): the one breaker that beats built walls and metal doors, so its answers are about the face, not the wall. It must stand beside the face outdoors for a day (a siege's great charge a day and a half), and it is announced when it starts: marksdwarves behind fortifications that see the outer faces shoot its blaster and porter first (16 § Targeting), every blow that hits the blaster may set the charge off early among its crew, and a slain porter drops its keg as loot. A moat or channel before a face leaves it nowhere to stand; a raised drawbridge across it is a face, packed from the bank, and the blast brings the bridge down but fills no channel, so a moat wider than the blast still holds (the bridge to rebuild), while a channel one tile wide cut through rock is blasted round. Water beside a face drowns the charge. Rock thicker than the blast holds (2 tiles against a charge, 3 against a great one), so keep the gate in a thick hillside and the hearth hall back from every outer face. It works from outdoors only, so a second line inside holds after the gate is blown. Once the fuse is lit nobody can cut it: its zone closes to the fortress and the dwarves in it walk out. A fire bolt in the porter sets its kegs off where it stands (03 § Blasting, the hazards).
- **The kill corridor**: a 1-wide corridor lined with fortifications on both sides at the same level, crossbow squads stationed behind them, weapon traps along the floor. Ranged fire through fortifications from adjacent tiles (16). A raider standing in the corridor beside a fortification shoots back through it at the open odds (16 § Ranged resolution, Cover), so the corridor's traps and blades do the work there. A **gallery**, whose fortifications stand back across a ditch from the way the raiders walk, gives the marksdwarves behind it cover from every shot: four of them there break a siege of 42 nearly every time ([balance.md](../03-content/balance.md) § Combat pace). A siege's ram crew, big, slow and unarmoured, is shot first as it walks the corridor (16 § Targeting). A raid's captain leads it, so the corridor's traps meet the captain first, and a raid that loses its captain before it has fought breaks (18 § Morale).
- **The drowning chamber**: a corridor section with a floodgate on a water channel at one end, a plate or lever, and a drain floodgate at the other. A closed floodgate is a corner no walker cuts (22 § Edges), so a chamber shut by floodgates holds with the tiles beside them dug. Water at level ≥ `FLUID_DEEP_LEVEL` drowns non-aquatic creatures (17). Trollkin drown; wyrms do not (magma-safe species are not water-safe, but a wyrm's size lets it stand in water up to level 6: `size ≥ WADE_LARGE_SIZE` creatures are not submerged until level 7).
- **The magma chamber**: the same with magma from a channel to a magma pool or the Sea; everything burns except magma-safe species; the corridor must be built of magma-safe materials.
- **The pit**: a drawbridge over a shaft of 3+ levels; retracting it drops whatever stands on it (`Fell` damage, 17) into a room whose only exit is a locked hatch. Fallen hostiles can be shot from fortifications above.
- **The cavern seal**: a wall or a locked door at the breach; trolls break doors, so a wall or a raised bridge is the reliable seal.
- **The blast trap at the gate**: a blast trap in a corridor outside a locked gate, linked to a lever inside. A party at a locked gate waits for its leader in a crowd a few tiles behind it; a trap under the crowd, pulled once it has gathered, kills nearly all of it with one keg ([balance.md](../03-content/balance.md) § Combat pace, the blast trap). The price is the corridor: afterwards it is a hall three wide, open to the sky or the level above, where the next party walks in abreast; a trap beside the gate takes the gate with it and catches only the leader, and the party walks in. A plate linked to it fires on the first raider to step on it, `LINK_DELAY_TICKS` later, before the rest have gathered: a plate catches the vanguard, a lever the crowd.

### War animals

- A `chain` building (14) with an assigned animal (08 `AssignAnimal { animalId, chainId }`) keeps it within 1 tile; it attacks any hostile within `WAR_ANIMAL_RADIUS` (08). Chained animals spot stealthed creatures at `SPOT_RADIUS_DOG` with line of sight, using the same sight test as 18; the chain adds no ability to see through an obstacle.
- A squad station also accepts assigned war animals (`AssignAnimal { animalId, squadId }`): the animal follows the squad's position.
- On hearth alert, unassigned war animals go to the hearth hall entrance: the first hall tile adjacent to a door, else 08's hall home tile; assigned ones stay at their station.

### Hearth alert retreat

`defense.retreatTile(dwarfId)`:

1. If a `hearth_hall` zone exists and is reachable: the nearest free tile in it.
2. Else the nearest reachable tile that is not `outdoor`, is not a door, hatch, floodgate or drawbridge tile, and lies behind at least one door on the path from the dwarf's current tile (computed by a bounded BFS that counts door tiles crossed; `RETREAT_SEARCH_LIMIT` tiles). The search steps between face neighbours, so it passes through a floor or a roof as well as a stair; a tile it finds is taken only when a walker reaches it from the dwarf's tile (22's connectivity: the two share a walker region; a dwarf on a tile with no walker region, walled in on it or dug out that tick and not yet labelled, is not judged by it). A dwarf outside a gate the alert has locked is so never given the halls beneath its feet, which it would stand outside the gate walking toward; it has no shelter, and works as below. When the search finds none, a dwarf that already stands in a room the alert shuts shelters where it stands: its own tile, when that tile is not `outdoor` and not a door, hatch, floodgate or drawbridge tile, and the indoor tiles it walks to from there without passing one of those (within `RETREAT_SEARCH_LIMIT` tiles) reach at least one door, every door they reach is `lock_on_alert` or `locked`, and none of them steps onto an `outdoor` tile. That is a room whose doors lead only outdoors, which a dwarf inside never finds behind a door, since its search leaves by the door into the open. A room with a door that never locks, or with an open way out, is not shut: a dwarf there would wait in the room raiders walk into, so it keeps the freedom of a dwarf with no shelter. A dwarf therefore never shelters in a doorway, which 14 would not lock.
3. Else the dwarf's bedroom if any.
4. Else stay and flee locally (10 `flee`).

10 calls this on `AlertChanged` to `hearth` and when a retreat target becomes unreachable. Under a `hearth` alert the tile of step 2 is fixed at a dwarf's first ask (the alert's start for a civilian) and `retreatTile` returns that tile on every later ask, wherever the dwarf stands, so the shelter 10 and 11 read around it does not move with the dwarf. It is computed afresh only when the alert is raised again, when the dwarf no longer reaches the tile, or when a hearth hall becomes reachable (step 1 then applies). The fixed tiles are saved with this system's state and cleared when the alert leaves `hearth` and when the dwarf dies. A civilian whose rest is critical, or whose hunger or thirst has passed its hold mark with nothing in its shelter to serve it, leaves the retreat to serve the need and returns to it afterwards (10 § Behavior selection; at the end of a day's stretch in shelter it also eats or drinks indoors below the mark), so a hall that holds no food or drink does not starve the dwarves it shelters while the fortress stores some they can reach. A locked door does not open for a meal or a drink: when the locks put every store of drink (or food) out of the sheltering dwarves' reach, they go without until the alert returns to `calm` (the lock holds through `watchful`, below), and only drink and food kept on their side of the doors, or a well there, keeps them fed. The same holds for the civilians who work under Watch on the inner side of a held lock, and for soldiers on duty whose post or standing place the locks shut in: a locked door blocks everyone. That is the price of shutting the fortress in, and the log and the Military panel say so (24 § Announcements and the log, Shut in; `ui-screens/panels.md` § Military, whose Station row also says when the locked doors keep a squad from its station). A civilian without a reachable shelter skips retreat and works as under a `watchful` alert (10 § Behavior selection step 2, 11 § Assignment), while retaining flee precedence: holding it from work would only leave it in the open. Only those shut-out civilians are watched and rechecked after alert changes, building-state changes or a connectivity rebuild; 10 saves the watched ids. A watched civilian that a recheck finds a shelter for gives back a job outside it, as at the alert's start, and retreats. 14 locks `lock_on_alert` doors after all civilians inside their enclosure have passed or after `ALERT_LOCK_GRACE_TICKS`, whichever comes first (the door locks when no fortress dwarf has been on its outside, as read below, for `ALERT_OUTSIDE_CLEAR_TICKS` (20) ticks; a tame animal there does not hold it open, T-683, since the grazers out by the wagon by day once held the gate to the grace's end and let raiders in behind the dwarves, or when the grace period ends). A door does not lock on any creature standing in its doorway, a hostile included: the lock waits until the doorway is clear, so a soldier on guard there is never shut on an impassable tile. When the locked doors leave every living fortress dwarf in a region apart from the inner side of those doors, 14 announces it once per alert (`FortressShutOut`, a danger line naming the locked doors): the lock still follows the rules above, and the player sets the alert back to `calm` to open the gate. The grace starts when the `AlertChanged` to `hearth` is handled, and for a door set to `lock_on_alert` under a `hearth` alert (14's `SetDoorMode`) when the command is handled. A door that stood `locked` has no grace to wait, for nobody has come through it: set to `lock_on_alert` under a `hearth` alert, it keeps its lock as the alert's, which holds until the alert returns to `calm`, and a door whose lock still waits on a creature in its doorway takes the alert's lock as soon as the doorway is clear. A player who has locked the inner doors on a siege does not open them to the next raid by setting them back to lock on the alert. A door's outside is the side away from the hearth when the door stands in a straight corridor (so the inner door of an airlock counts its vestibule side as outside even indoors); with no hearth, or a hearth level with the door along its corridor, it is the side of the corridor whose neighbour is `outdoor`, when exactly one of the door's two neighbours along the corridor is, so that a civilian walking to the door from across the map holds it open as it does with a hearth, and the door does not lock in front of it on the alert's twentieth tick; when neither decides, it is the cardinal neighbour that is `outdoor`. In a straight corridor the whole side counts, every fortress dwarf on the door's level on it, up to the grace's end. 14 detects each door's lock exactly once per alert, on its own tick (every 10 ticks), whichever of the two rules caused it: the door's chunks are marked dirty so that connectivity treats it as locked, and `BuildingStateChanged { state: 'locked' }` is emitted. The door is locked to the pathfinder from that tick too, not from the tick a rule came due, so the two never disagree on it (T-530). The lock holds until the alert returns to `calm`: lowering the alert to `watchful` keeps every door it has locked shut (the squads stand to behind a closed gate, and the civilians work on the side of it they stand on), takes no new lock and starts no grace, and raising `hearth` again keeps the locked doors shut and starts the grace only for those still open. When the alert returns to `calm`, the alert lock clears, the chunks are dirtied again and `BuildingStateChanged { state: 'open' }` is emitted. The log says both: the change to `watchful` that keeps doors locked, and the return to `calm` that opens them (14's `AlertLocksHeld` and `AlertLocksCleared`).

### Fortifications and ranged defense

Fortifications are constructions (03, 14) and their firing rules are in 16. This system adds the `overlook` rule reference: a fortification one level above an approach lets ranged soldiers fire down. The hint system mentions both. A creature behind a fortification has cover: a missile shot in at it through the fortification hits at a quarter of its chance (16 § Ranged resolution, Cover), so marksdwarves at the slits outlast the archers they trade shots with.

## State

- `traps: Map<EntityId, { kind, mode: enemies | all | anyone, state: armed | spent | jammed, loaded: EntityId[] }>` (`kind` one of the five of § Trap kinds) (a trap registers with its building's mode: `all`, `anyone` for a ruin's armed trap, else `enemies`), `trapTiles: Map<TileIndex, trapId>`.
- `plates: Map<EntityId, { lastState: boolean, lastEdgeTick }>`.
- `chains: Map<chainId, animalId>`.
- Rng stream (jams).

## Interfaces

### Reader

- `defense.trapAt(i)`, `defense.trapState(id)`, `defense.trapMode(id)`
- `defense.trapLoadAt(i)` — the items an armed blast trap on the tile holds ([] for none); 03's chain reads it
- `defense.retreatTile(dwarfId)`
- `defense.plateActive(id)`
- `defense.stationOf(animalId)`

### Commands

`SetTrapMode { trapId, mode }`, `PullLever { leverId }` (a built lever; creates the `pull_lever` job). (`ReleaseCage` and `SetDoorMode` are 14's. Lock-on-alert is a flag of `SetDoorMode`, not a command of its own.)

### Events consumed

`EntitiesMoved` (batched, from the movement helper), `FluidsChanged`, `JobCompleted` (rearm, clean, pull_lever), `BuildingCompleted` and `BuildingRemoved` (trap registry), `AlertChanged`, `CreatureDied` (corpses on weapon traps), `MechanismToggled` (`newState` `fired`: 14 applied a link's signal to a blast trap).

### Events emitted

`TrapTriggered`, `TrapSpent { trapId }`, `TrapJammed { trapId }`, `TrapRearmed { trapId }`, `CreatureCaged { creatureId, cageItemId }`, `MechanismTriggered { sourceId, on }`, and three events that other systems own: 16's `DamageDealt` (a stone-fall trap's hit), 18's `ThiefSpotted` (a chained animal spots a stealthed hostile within `SPOT_RADIUS_DOG`) and 13's `PowderSpoiled` (a blast trap's keg spoiled by water). A blast trap's blast is 03's, through the terrain API's `blast(spec, ctx)`, and 03 announces it.

### Registrations

Job producer `defense` (`rearm_trap`, `clean_trap`); inspector section `building › trap` (kind, mode, state, loaded items) and `building › plate`; announcements: `TrapTriggered` (note; alert when a creature is caged: "The cage trap has caught a trollkin"; alert for a spent blast trap set off, `outcome` `dud`: `announce.blast_trap_dud`, "A blast trap was set off, but it holds no dry powder. Nothing happened."), `TrapJammed` (alert), `TrapSpent` (note). A blast trap going off is told by 03's `Blasted` line of `cause` `trap`.

## Player-facing behavior

- Military panel: under a `hearth` alert, while some civilian has no retreat tile (10's `dwarves.unsheltered()`), the alert line says how many, in the alert colour, that they keep working, and that a hearth hall or a room behind a door gives them one (`ui-screens/panels.md` § Military); 10 shows such a dwarf, when it is idle, as "Idle (no shelter)".
- Military panel: while the locks hold the fortress in, the Thirsty and Hungry lines count the dwarves the locked doors keep from the fortress's drink or food, sheltering civilians, civilians working under Watch behind a held lock and soldiers on duty alike, and name the squads of the soldiers among them; a squad's Station row says when the station is out of reach, and when the alert's locked doors are why (Calm opens them); a squad set `off` or `train` reads as the `active` the alert makes it (`ui-screens/panels.md` § Military).
- Build menu › Traps: the five kinds; placing shows required items and counts available. Mode toggle in the trap panel. A ruin's armed old trap shows red on the map and says in its panel that it springs on anyone until a mode is chosen (14 § Wrecks).
- Plate panel: trigger condition editor; links list.
- Hints: "A drawbridge over a channel is the surest gate", "Cage traps catch anything smaller than a wyrm", "Trollkin break doors, and a siege's ram breaks built walls too; raised bridges and rock hold".

## Tuning constants

| Name | Value | Meaning |
|---|---|---|
| `STONE_FALL_DAMAGE` | 40 | Base, scaled by stone density (*unmeasured*) |
| `TRAP_SKILL` | 5 | Effective skill for trap weapons (*unmeasured*) |
| `TRAP_JAM_PERMILLE` | 50 | Per trigger, times corpses + 1 (*unmeasured*) |
| `CAGE_MAX_SIZE` | 150 | *unmeasured* |
| `WADE_LARGE_SIZE` | 180 | Creatures this large drown only at level 7 (*unmeasured*) |
| `RETREAT_SEARCH_LIMIT` | 3000 | Tiles (*unmeasured*) |
| `ALERT_LOCK_GRACE_TICKS` | 400 | *unmeasured* |
| `ALERT_OUTSIDE_CLEAR_TICKS` | 20 | Ticks without a fortress creature outside a `lock_on_alert` door before it locks (*unmeasured*) |

## Extension points

- New trap kinds: a row with a tag and a case in the trigger switch.
- Timed mechanisms and repeaters: a `timer` building emitting `MechanismTriggered` on a schedule.
- Alarm bells: a building that sets the alert when a plate triggers.
