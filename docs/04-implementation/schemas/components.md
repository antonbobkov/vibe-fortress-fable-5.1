# Schemas: Core Types and Components

**Owner:** implementation · **Depends on:** [`../../01-architecture/data-model.md`](../../01-architecture/data-model.md), [`../../01-architecture/module-interfaces.md`](../../01-architecture/module-interfaces.md)

TypeScript-style definitions. `Fixed` is an integer scaled by 1000. `TileIndex` and `EntityId` are numbers. `Id<T>` is a string content id; `Idx<T>` is its dense registry index. Arrays marked `sorted` are kept in ascending order.

```ts
// ---------- core scalars ----------
type Fixed = number;                 // integer, scale 1000
type TileIndex = number;             // (z*H + y)*W + x
type EntityId = number;              // bits 0-23 index, 24-31 generation
type ChunkIndex = number;
type Tick = number;
type Permille = number;              // 0..1000
type Percent = number;               // 0..100 integer
type Season = 0 | 1 | 2 | 3;         // spring, summer, autumn, winter
type Edge = 'n' | 'e' | 's' | 'w';
type Civ = 'mountainhome' | 'hillfolk' | 'wildwood' | 'gloam';
type Faction = 'fortress' | 'wild' | 'deep' | `hostile:${Civ}` | `trader:${Civ}`;
type MovementClass = 'walker' | 'small' | 'large' | 'aquatic' | 'amphibious' | 'flier'; // flier: 22 § Flight
type BodySlot = 'head' | 'torso' | 'left_arm' | 'right_arm' | 'left_leg' | 'right_leg';
type DamageType = 'edge' | 'blunt' | 'pierce';
type WoundType = 'cut' | 'puncture' | 'bruise' | 'fracture' | 'burn' | 'frost' | 'wasting';
type Severity = 'light' | 'serious' | 'grievous';
type Quality = 0 | 1 | 2 | 3 | 4 | 5;  // poor, common, fine, superior, exceptional, masterwork
type RoomTier = 0 | 1 | 2 | 3 | 4 | 5;  // bare, modest, decent, fine, grand, royal
type MoodTier = 0 | 1 | 2 | 3 | 4;      // miserable, unhappy, fine, content, ecstatic
type Alert = 'calm' | 'watchful' | 'hearth';
type Priority = 1|2|3|4|5|6|7|8|9;

// ---------- Map3D ----------
const enum TileKind { Open=0, Wall=1, Floor=2, Ramp=3, StairsUp=4, StairsDown=5, StairsUpDown=6,
                      Fortification=7, Tree=8, Sapling=9, Shrub=10, Boulder=11 }
const enum Designation { None=0, Dig=1, Channel=2, StairsUp=3, StairsDown=4, StairsUpDown=5, Ramp=6,
                         Smooth=7, Engrave=8, Remove=9, Chop=10, Gather=11, Harvest=12 }
const enum TileFlag { Discovered=1<<0, Constructed=1<<1, Smoothed=1<<2, Engraved=1<<3, Mud=1<<4,
                      Snow=1<<5, Grass=1<<6, Ash=1<<7, Burning=1<<8, Outdoor=1<<9, Lit=1<<10,
                      Restricted=1<<11, Web=1<<12, Wet=1<<13, Skylit=1<<14 }
// fluid byte: bits 0-2 level, bit 3 type (0 water 1 magma), bit 4 settled, bit 5 source, bit 6 frozen, bit 7 reserved
interface Map3D {
  w: number; h: number; d: number;
  kind: Uint8Array; material: Uint16Array; fluid: Uint8Array;
  designation: Uint8Array;           // low nibble Designation, high nibble priority
  flags: Uint16Array; tempOverride: Int8Array;
  buildingAt: Map<TileIndex, EntityId>;
  chunks: ChunkRecord[];
}
interface ChunkRecord { dirtyRender: boolean; dirtyPath: boolean; activeFluidCount: number;
                        entities: EntityId[] /* sorted */; }

// ---------- entities ----------
type Kind = 'creature' | 'item' | 'building' | 'zone' | 'stockpile' | 'squad' | 'party' | 'projectile' | 'crop' | 'room';

interface Position { x: number; y: number; z: number }              // SoA: Int16Array x, y; Int8Array z
interface Motion { pathId: number; stepIndex: number; progress: Fixed; speed: Fixed;
                   movementClass: MovementClass /* SoA Uint8 code, decoded on get */; repathCount: number; waitUntil: Tick }
interface Creature { species: Idx<SpeciesDef>; name: string; sex: 0|1; ageTicks: number;
                     faction: Faction; sizeClass: number /* species.size */; bodyPlan: Idx<BodyPlanDef>;
                     bodiless?: true /* its species' word (creatures.md § Column key): it has no Body; absent: it has one */;
                     furs?: true /* a trader in furs, whom the cold does not wound (20 § Movement step 4); absent: no */ }
interface Wound { type: WoundType; severity: Severity; bleed: Fixed; pain: number; healRemaining: number;
                  bandaged: boolean; sutured: boolean; splinted: boolean; cleaned: boolean; dressed: boolean;
                  infected: boolean; infectedSince: Tick; createdTick: Tick;
                  salved?: true /* dressed with brimstone salve: half the infection chance (17 § Infection); absent: no */ }
interface BodyPart { hp: number; maxHp: number; wounds: Wound[]; destroyed: boolean }
interface Body { parts: BodyPart[]; /* length 6, BodySlot order */ blood: number; maxBlood: number;
                 pain: number; conscious: boolean; permanent: string[]; diagnosed: boolean }
interface Attributes { str: number; agi: number; tou: number; end: number; wil: number; wit: number; cha: number }
interface Skills { level: Uint8Array; xp: Uint16Array; lastRaised: Idx<SkillDef> }
interface Needs { hunger: number; thirst: number; rest: number; social: number; comfort: number; purpose: number; joy: number }
interface Personality { traits: [Idx<TraitDef>, Idx<TraitDef>, Idx<TraitDef>];
                      likes?: Idx<LikeDef>[] /* one or two `likes` rows, drawn at arrival (15 § Likes); absent: none */ }
interface Schedule { sleepStartHour: number; sleepHours: number }
interface Relationships { friends: EntityId[]; grudges: { id: EntityId; untilTick: Tick }[];
                          talkCount: [EntityId, number][]; spouse: EntityId; pets: EntityId[] }
interface Title { title: 'none' | 'thane' | 'warden' | 'broker' | 'chief_medic' } // caches first held role; 10's saved per-role holders are authoritative
interface Brain { behavior: 'flee' | 'retreat' | 'patient' | 'need' | 'duty' | 'work' | 'social' | 'idle' | 'march' /* called by 27 to the depot, the map's edge or home */;
                  behaviorUntil: Tick /* idle wait or cornered civilian combat deadline */; targetTile: TileIndex; activity: string; lastMistTick: Tick;
                  lastOutdoorThoughtHour: number; daysUnderground: number;
                  wentPast?: Tick /* when it last went for food or drink past a beast kept away from (10 § Behavior selection, step 4); absent before the first and in older saves */;
                  holds?: EntityId /* the wounded dwarf whose wound this one goes to hold, or holds, in a cavern that is kept out of (18 § Cavern monsters, Keep out); absent: none */;
                  fireFlight?: Tick /* last tick in danger from fire or fleeing it; absent before the first flight and in older saves */;
                  viewSeen?: Tick /* last tick a view over a cavern moved it (10 § Needs); absent before the first and in older saves */;
                  fledFrom?: EntityId; fledTick?: Tick /* the hostile the civilian last ran or hid from, and when (10 § Behavior selection, step 1); absent before the first flight and in older saves */;
                  watchSince?: Tick /* 10 § Behavior selection step 5: the tick the soldier's watch at its post began; absent off a watch and in older saves */;
                  watchLeft?: boolean /* left its post for a need since watchSince: its return begins a new watch; absent: no */;
                  raid?: 'up' | 'turns' /* 16 § Squads, Up for a raid: what a raid in view asks of this soldier, as it last heard; absent: none, and in older saves */;
                  inside?: 'up' | 'near' | 'turns' /* 16 § Squads, A foe inside the doors: what he asks of this soldier on duty, as it last heard; absent: none is, and in older saves */;
                  shelterSince?: Tick /* 10 § Behavior selection step 2: the tick the civilian's stretch in shelter began (T-1178); absent out of shelter and in older saves */;
                  shelterLeft?: boolean /* left its shelter for a need or a job since shelterSince: its return begins a new stretch; absent: no */;
                  coldHours?: number /* 10 § Behavior selection step 7: hours in a row found outdoors below COLD_INJURY_C; absent under a roof, in milder air and in older saves */ }
interface Labors { enabled: Uint8Array /* bitset over labor indices */; left?: number[] /* the labors a newcomer left to better hands, ascending; absent: none (11 § Labors) */ }
interface Worker { jobId: number; phase: number; carrying: EntityId; toolId: EntityId }
interface ActiveThought { thought: Idx<ThoughtDef>; startTick: Tick; baseValue: number; detail?: string /* the word the thought's text names: `smelled_smokehouse`'s `{meat}` (15); absent: none */; subject?: EntityId /* whom the thought is about: `friend_died`'s dead dwarf (15 § Grief and burial); absent: nobody named */ }
interface Mood { value: number; tier: MoodTier; thoughts: ActiveThought[]; sulkCounterDays: number; miserableHours?: number /* 15 § Sulks: hours Miserable since the last DayPassed; absent: 0 */ }
interface Equipment { weapon: EntityId; shield: EntityId; armor: Record<'head'|'body'|'arms'|'legs'|'feet', EntityId>;
                      clothing: Record<'body'|'legs'|'feet'|'over', EntityId>; quiver: EntityId }
interface Soldier { squadId: EntityId; onDuty: boolean; stance: 'hold' | 'pursue'; targetId: EntityId;
                    cooldownUntil: Tick; lastShiftTick: Tick; duel?: EntityId /* 16 § Squads, a duel: the captain he is sent out to alone; absent: none */ }
interface Patient { hospitalZoneId: EntityId; bedId: EntityId; needs: string[] /* job kinds */; admittedTick: Tick;
                    washed?: true /* washed with soap this admission (17); absent: not */;
                    noDressingAlerted?: Tick /* the tick of its `NoDressing` alert (17); absent: none raised */;
                    noMedicAlerted?: Tick /* the tick of its `NoMedic` alert (17, T-1364); absent: none raised */,
                    cutOffTold?: Tick /* the tick of its last `WoundedCutOff` alert (18 § Cavern monsters, Keep out); absent: none raised */ }
const enum ItemFlag { Forbidden=1, Dump=2, Melt=4, Reserved=8, Owned=16, AtDepot=32, Merchant=64, Installed=128 }
interface Item { type: Idx<ItemTypeDef>; material: Idx<MaterialDef>; quality: Quality; wear: number; count: number;
                 containerId: EntityId; ownerId: EntityId; flags: number; crafterId: EntityId;
                 rotStart: Tick; rotStage: 0|1|2|3; reservedBy: number /* jobId or eating/drinking dwarfId */; carriedBy: EntityId;
                 stone?: Idx<MaterialDef> /* the gem set in a channel (25); absent: none */;
                 stoneSplit?: true /* a channel whose stone split at its holder's death (13 § Corpses); absent: no */;
                 enchant?: ItemEnchant /* the stone set in a weapon, armor piece or ammunition (25); absent: none */;
                 dish?: Idx<ItemTypeDef> /* rotten food that was a meal: its type before it rotted (13 § Rot); absent: no dish */;
                 seasoned?: Idx<MaterialDef>[] /* a meal's seasonings, ascending (12 § Operation); absent: none */;
                 stuffing?: Idx<MaterialDef> /* a `stuffed` item's stuffing, the material of its last input (12 § Operation); absent: none */;
                 cellarDays?: number /* days aged in a working cellar toward the next stage (13 § Aging in a cellar); absent: 0 */;
                 age?: 1|2 /* aged, vintage; absent: young */;
                 compostAt?: Tick /* the tick it turns to compost on a compost heap (13 § The compost heap); absent: no count */;
                 name?: string /* its own name: a king's tomb's relic (03 § Sealed vaults), an artifact's (13 § Artifacts), or whose a stranger's remains are (14 § Burial, Remains); absent: none */;
                 art?: ItemArt /* what makes it an artifact (13 § Artifacts); absent: an ordinary item */;
                 graveOf?: number /* the barrow it was laid in, by its place in 03's `barrows` (03 § Barrows); absent: no grave good */;
                 returning?: true /* ordered put back in its barrow (13 § Putting a grave good back); absent: no */ }
interface ItemEnchant { id: Idx<EnchantDef>; tier: Quality /* the setting's quality roll; scales the row's numbers */ }
interface ItemArt { traits: Idx<ItemTraitDef>[]; kind?: Idx<KillerKindDef> /* the killer trait's kind */; quirk?: Idx<ItemQuirkDef>;
                    road: 'vault'|'trader'|'captain'|'inspired'; fromTick: Tick; from?: string /* the maker's name, or "a goblin captain" */;
                    floor?: number /* an inspired work's least worth */; of?: string /* whose likeness a statue is, by name */; bearerId?: EntityId /* the dwarf it was given to, who holds it */; lastBearerId?: EntityId /* who bore it last, once nobody does */; bearers?: string[] /* the last 8 who bore it, by name */;
                    kills?: number; bitten?: EntityId[] /* Bites: the dwarves it has cut */; stoodDay?: number /* Last stand: the day it last held its wearer up */; humDay?: number /* Singing: the day it last hummed */ }
interface Container { contents: EntityId[]; capacity: number; classId: 'barrel'|'bag'|'bin'|'chest'|'bucket'|'cage'|'wagon' }
interface Corpse { species: Idx<SpeciesDef>; diedTick: Tick; wornItems: EntityId[]; dwarfName: string | null; juvenile?: boolean }
interface Building { type: Idx<BuildingDef>; material: Idx<MaterialDef>; state: 'planned'|'constructing'|'built'|'ruined' /* ruined: a ruin's wreck (14 § Wrecks) */;
                     origin: TileIndex; footprint: TileIndex[]; orientation: 0|1|2|3; itemId: EntityId;
                     mode: string; /* door mode, hatch mode, trap mode */ linkedIds: EntityId[]; ownerId: EntityId;
                     settings: Record<string, unknown>; toggled: boolean /* bridge raised, floodgate open, lever on */;
                     held?: EntityId[] /* the items a building with wants holds, each Installed (14 § Building wants); absent: none */;
                     dryDays?: [EntityId, number][] /* a drying rack's held items and the drying days each has gained (14 § The drying rack); absent: none */,
                     burnDays?: number /* a candle stand's days burned of its burning candle (14 § Candle stands and lanterns); absent: none */,
                     pyre?: { burning?: true; until: Tick; bodies: number; great?: Tick; seenSince?: Tick; seen?: EntityId[]; match?: EntityId } /* a pyre's fire (14 § The pyre): on fire until then, its bodies, when a great one was last lit, who has watched since when, who has set the match for the next; absent: never lit, no match */,
                     number?: number /* its number among the buildings of its type, fixed at placing (14 § Names and numbers); absent: an older save, numbered at load */ }
interface WorkOrder { serial?: number /* stable global identity */; recipe: Idx<RecipeDef> /* a study order: minus its Idx<StudyDef> (12 § Studies) */; remaining: number; mode: 'once'|'maintain'; threshold: number; forWish?: { by: EntityId; quality: number } /* 12 § Work orders, For the Thane's wish; absent: an ordinary order */;
                      priority: Priority; materialFilter: Idx<MaterialDef> | string | null;
                      targetType?: Idx<ItemTypeDef> /* a transform recipe's input 0 narrowed to one type; absent: any */;
                      forZoneId?: EntityId /* the tomb a standing coffin order makes coffins for, or the hospital a standing order for its supplies is for (12 § Work orders); absent: none */;
                      waitingSince?: Tick /* a workshop has started other orders before it since then (12 § Work orders, Turns); absent: it waits for nobody */;
                      hadTurn?: true /* it had its turn, or was set aside for a beast, while a less urgent order could run: it lets one other through (12 § Work orders, Turns); absent: it has not */;
                      takesKept?: true /* it takes the cloth kept for wounds too (12 § Cloth kept for dressings, Let go); absent: it leaves it */ }
interface OutOfReach { recipe: string /* recipe id */; material?: Idx<MaterialDef> | string /* the order's materialFilter; absent: null */;
                       target?: Idx<ItemTypeDef> /* the order's targetType; absent: none */; input: string /* item ids, '|'-joined */;
                       until: Tick /* skipped until; kept after it until such an order starts or none is left */ }
interface Workshop { orders: WorkOrder[]; currentJobId: number; suspended: boolean; assignedWorker: EntityId;
                     magmaPowered: boolean; lastBlockedReason: string | null;
                     outOfReach?: OutOfReach[] /* 12 § Operation 2; absent: none */ }
interface Zone { type: Idx<ZoneTypeDef>; tiles: TileIndex[] /* sorted */; settings: Record<string, unknown>;
                 number?: number /* its number among the zones of its type, fixed when made (14 § Names and numbers); absent: an older save, numbered at load */ }
interface StockpileFilter { categories: string[]; materialClasses: string[] | 'any'; materialTags?: string[]; minQuality: Quality; maxQuality: Quality; allowRot: boolean }
interface Stockpile { filter: StockpileFilter; containersWanted: { barrel: number; bag: number; bin: number } /* the most of each (13 § Stockpiles, One empty container) */;
                      priority: Priority; linkedSources: EntityId[];
                      artifacts?: 'only'|'none' /* a strongroom, or no artifacts (13 § Stockpiles); absent: any */;
                      cellar?: true /* the cellar setting (13 § Aging in a cellar); absent: off */;
                      cellarOk?: true /* the last judgement: a working cellar */;
                      cellarReason?: 'lit'|'too_warm'|'too_cold' /* why not, at the last judgement */;
                      cellarC?: number /* the warmest or coldest tile's °C, with too_warm or too_cold */ }
interface Room { zoneId: EntityId; score: number; tier: RoomTier; ownerId: EntityId; enclosed: boolean; requirementsMet: boolean }
interface Squad { name: string; leaderId: EntityId; members: EntityId[]; mode: 'off'|'train'|'active';
                  station: TileIndex | null; patrol: TileIndex[] | null;
                  equipment: { weaponClass: string | 'any'; armor: 'metal'|'leather'|'any'; ranged: boolean;
                               draughts?: string[] /* draught item ids in the order they are drunk (25); absent: none */;
                               oneKind?: true /* every member takes the squad's class (16 § Equipment, His own weapon); absent: a master keeps to his own */ };
                  orders: SquadOrder[]; barracksZoneId: EntityId;
                  stance?: 'hold'|'pursue' /* every member's stance (16 § Squads); absent: pursue, which is not stored */;
                  cover?: { foe: EntityId; seen: Tick; tiles: [EntityId, TileIndex, TileIndex][] /* member, its post, where it stands instead */ } /* a squad on hold that gave ground (16 § Squads); absent: it keeps its posts */;
                  coverTold?: EntityId /* the party, or lone foe, it last gave ground to (told once each, whichever squad); absent: none */;
                  stairEnd?: { tile: TileIndex; up: boolean; since: Tick; seen: Tick; closed?: true; few?: true; told?: EntityId } /* the end of a stair it holds (16 § Squads): its tile, whether the foes are above it, since when nobody came off it, the last tick foes were on it, whether it waits no longer, whether the foes are too many to hold it against, the party told of; absent: none */;
                  modeBefore?: 'off'|'train'|'active' /* its mode when the alert was raised (16 § Squads, Standing down), kept under a calm alert while a foe is about; absent: the alert is calm and nobody is, or it was made since */;
                  idleSince?: Tick /* 16 § Training: since when it is set to train with no barracks, -1 once told; absent: it trains, or is not to */;
                  muster?: { targetId: EntityId; since: Tick; closed?: true } /* a kill order's squad waiting for its last members within sight of the creature (16 § Squads), closed once it has gone in; absent: nobody is there yet */;
                  gather?: { targetId: EntityId; since: Tick; tile: TileIndex; closed?: true; party?: EntityId[]; set?: Tick; in?: true } /* a kill order's squad meeting at a tile before it sets out to a monster of the caverns (16 § Squads, Gathering first), closed once it goes in, and kept while a kill stands first in its queue; `party` and `set`: who set out together and when; `in`: they walk as one no longer; absent: none */;
                  beastAid?: { beasts: EntityId[]; since: Tick; out?: Tick; until?: Tick; pack?: true } /* the beasts it went for by itself (16 § Squads, A beast at one of ours), since when, since when none of it can come at them, given up, until when it does not go again, and whether there were more than one as it set out; absent: none */;
                  standBy?: { memberId: EntityId; since: Tick; bearerId?: EntityId; over?: true } /* the member who lies hurt outdoors and whom the squad stands by, who of it carries him home, and `over` once it stands by no more (16 § Squads); absent: nobody lies out */;
                  carryIn?: { memberId: EntityId; since: Tick; doors: EntityId[]; bearerId?: EntityId; over?: true; ticks?: Tick } /* the member who is brought in through the alert's locked doors, since when, the doors open for it (outermost first), who carries him (absent: he walks) `over` once it was given up, and `ticks` the time it has when the way is a long one (16 § Squads, Brought in); absent: nobody is */;
                  calledBack?: { by: 'off'|'post'|'over'; since: Tick; who: EntityId[] } /* the player called the squad out of a fight, how, since when, and who has left it to be bandaged; `over`: another order came since, and nobody else leaves (16 § Squads, Called back); absent: it was not called, or the fight is over */ }
type PartyAim = { kind: 'road'; tile: TileIndex; people: Civ }
              | { kind: 'call'; tile: TileIndex; dwarfId: EntityId; name: string; captain: string; brother?: true; until?: Tick /* absent: he has not begun to call */; met?: true; end?: 'won'|'lost'|'spared'|'refused'|'broken' /* absent: the truce holds */ };
type SquadOrder = { kind: 'kill'; targetId: EntityId; unasked?: true /* the squad goes by itself for a beast at one of ours (16 § Squads); absent: the player's */ } | { kind: 'station'; tile: TileIndex }
                | { kind: 'patrol'; tiles: TileIndex[] } | { kind: 'follow'; dwarfId: EntityId };
interface Party { civ: Civ | 'deep' | 'none'; purpose: 'thief'|'bandits'|'ambush'|'raid'|'siege'|'restless'|'caravan'|'beast';
                  members: EntityId[]; leaderId: EntityId; state: string; goalTile: TileIndex; goalEntity: EntityId;
                  arrivedTick: Tick; stateSince: Tick; loot: EntityId[]; edge: Edge; size: number; outcome?: string; despawnedCount?: number; escapedLootCount?: number; captainIds?: EntityId[]; aim?: PartyAim /* 18 § What an old hall is worth; absent: the hearth */; wary?: true /* 18 § Party AI, Heard of the gateway: somebody else goes ahead of its captains; absent: no */; trapsMet?: EntityId[] /* 18 § Morale: the hall's traps that have shaken a wary party, once each; absent: none */; deeds?: { id: EntityId; kind: 'dwarf'|'beast'|'trap'; what: string; name: string; sex?: 0|1 }[] /* 18 § Party AI, Who drove them off: who of the hall has hurt it, once each; absent: nobody */;
                  morale?: number /* 18 § Morale, 0 to 100; absent: the purpose's starting morale */; captainLost?: boolean /* the last captain's loss has been taken from morale (once); absent: not yet */;
                  animalCarriers?: Record<EntityId, EntityId>; goalUnreachable?: boolean; walkUnreachable?: boolean; goalIdleSince?: Tick; ambushSprung?: boolean; blowSince?: Tick; foughtSince?: Tick; stalled?: boolean;
                  breakers?: string[]; breach?: Record<string, BreachPlan> /* 18 § Siege breakers: the roles it came with and each role's plan; absent: none */;
                  loiterHold?: { since: Tick; ticks: number } /* 18 § Siege breakers: breaker work held the loiter begun at since for ticks; absent: none */; loiterResume?: { since: Tick; hold: number } /* the clock a next loiter goes on with, after a picked lock or a door the hall opened; absent: none */; lineOpened?: true /* the hall opened a door during this loiter; absent: no */;
                  firstLoiter?: { since: Tick; hold: number } /* 18 § Party AI, Loiter: its first loiter; absent: none yet */;
                  lineLoiter?: { since: Tick; hold: number; goal: TileIndex } /* 18 § Party AI, Loiter: its last loiter at a goal out of reach, and its loiter tile; absent: none yet */;
                  beast?: BeastVisit /* 18 § Great beasts: the visit; absent: every other purpose */;
                  breached?: true /* 18 § Siege breakers, Wrecking: a door, a lock or a wall of the hall gave while it was here; absent: no */;
                  wreck?: WreckState /* 18 § Siege breakers, Wrecking; absent: it has not looked in vain for a way in */;
                  frost?: { ticks: number; now?: true; told?: true } /* 18 § Party AI, Freezing: ticks stood in a cold that wounds, whether it stands in it now, whether it is told; absent: none */;
                  shutIn?: ShutInState /* 18 § Party AI, Shut in; absent: it never was */ }
interface ShutInFace { id: EntityId; kind: 'door'|'hatch'|'bridge'|'gate'|'wall'; tile: TileIndex; stands: TileIndex[] /* square to it first */ }
interface ShutInState { since: Tick /* put on by each day it was fed */; who: EntityId[] /* shut in now; empty: none */; lookedTick: Tick; face?: ShutInFace; at?: TileIndex /* where the chief of them stands */;
                        work?: { id: EntityId; role: 'breaker'|'picklock'|'ram'; done: number /* a picklock's ticks */; since: Tick }; given?: EntityId[] /* works given up */; told?: EntityId /* the work told of */; cornered?: true;
                        day?: number; fed?: number; offer?: 'open'|'yes'|'no' /* absent: not made */; word?: Tick /* of the first yes */; truce?: Tick /* the same, while the word holds */; paid?: true; home?: number /* how many went off the map by the hall's word; absent: none */; rush?: Tick }
interface BeastTook { what: string /* food, drink, hoard, crops or animal */; id: string; material?: string; count: number; worth?: number /* the lot, in marks; absent: counted in units */ }
interface BeastBurn { what: 'building'|'crops'; id: EntityId; typeId: string; number: number; tiles: TileIndex[]; stand: TileIndex; since?: Tick }
interface BeastVisit { species: string; stayUntil: Tick; engaged?: Tick /* absent: let be */; quarrel?: { ground: TileIndex; last: Tick } /* let be, whom it went for on its ground: where it stood as it began, the last tick it held to it */; calmUntil?: Tick /* let be, a blow of its own went home: it minds nobody until then */; took: BeastTook[]; day?: BeastTook[] /* since its last note */;
                  eaten?: Record<string, number>; livestock?: number /* today's; absent: none */; prey?: { id: EntityId; since: Tick }; leg?: { goal: TileIndex; tile: TileIndex } /* of a long flight */; landing?: TileIndex; closeSince?: Tick /* a foe stands beside it */; up?: { tile: TileIndex; until: Tick } /* one that dives hangs there after a blow */; work?: { id: EntityId; stand: TileIndex; since?: Tick } /* what it is about to break */; broke?: number /* today */; trod?: { tile: TileIndex; steps: number } /* one that sows */; alight?: Tick /* one that catches fire: when it last did */; cold?: TileIndex /* one that chills: where 05 has its cold */; lair?: TileIndex /* one that lies by the water: where, -1 for the gate; absent: not chosen yet */; marked?: EntityId /* the dwarf it wants */; markOut?: true /* and the player knows they are in reach */; bed?: TileIndex /* the ground it goes to dig in */; under?: TileIndex /* one that comes by night: where it was, while it is gone for the day */;
                  burn?: BeastBurn; burnt?: number /* today's */; fires?: WreckFire[] /* buildings alight */; killed?: number; nextAt?: Tick;
                  owners?: EntityId[]; seenBy?: EntityId[] /* ascending; absent: none */; leaving?: string /* left, sated or driven_off; absent: it stays */ }   // 18 § Great beasts
type WreckKind = 'building'|'goods'|'crops'|'animal'|'fence';
interface WreckState { idleSince?: Tick /* no way in the making since then */; shutOut?: Tick /* it gave up looking */; nothing?: true; last?: true /* 18 § Party AI, Freezing: the party has turned home and its last bands finish */;
                       why: { role: string; reason: string; tile?: TileIndex; material?: string }[]; left: Record<WreckKind, number>; total: number; sent: number;
                       bands: { crew: EntityId[]; kind: WreckKind; id: EntityId; tiles: TileIndex[]; stands: TileIndex[]; torch: boolean; done: number; since: Tick }[];
                       fires: { since: Tick; tiles: TileIndex[]; id: EntityId; typeId: string; number: number; goods: [EntityId, number][] }[];
                       skipped: TileIndex[] /* things no band could come at, by first tile, an animal as its id negated */;
                       lost: { buildings: [string, number][]; crops: number; goods: number; animals: number; fences: number }; told?: true /* YardLost has gone out */; talk?: number /* turns to speak through the door had */ }
// BreachPlan (18 § Siege breakers): one breaker role's face (its target and tile, the tiles its crew stands on, its kind: door, wall, hatch, tunnel, rock or bridge), when it was planned and whether it was worked, and each role's own progress (a picklock's, a digger's route, the rockgnaw's, a powder crew's charge, a ladder's crew, state, landing, climber and pushes under `ladder`, `ladder:1`, …, and the catapult's crew, firing tile and stones); its fields are in src/core/components.ts, each optional one absent meaning none
                  done?: number; heard?: boolean; wrong?: boolean; route?: TileIndex[]; step?: number }   // 18 § Siege breakers: one breaker role's face, its stands and its work; route and step a digger's tunnel
interface Hostile { partyId: EntityId; role: string; behaviorState: string; stealthed: boolean; spotted: boolean;
                    breakingDoorId: EntityId; breakingSince: Tick;
                    retreat?: { stateSince: Tick; goalTile: TileIndex; bestDistance: number; progressSince: Tick };
                    home?: TileIndex /* a king's tomb's guardian's tomb, a barrow's keeper's chamber (18 § Cavern monsters); absent: every other hostile */;
                    keeper?: { barrow: number; reach: number; quiet?: boolean; spares?: EntityId[] } /* a barrow's keeper (18 § Cavern monsters): its barrow by its place in 03's `barrows`, its reach by the clock, whether its barrow is quiet, whom it lets be, ascending; absent: every other hostile */;
                    wakesNear?: boolean /* a creature of the spawn list: a dwarf within MONSTER_WAKE_RADIUS wakes it (18 § Cavern monsters); absent: no, but yes for a sleeping guardian of an older save */;
                    wakesAt?: Tick /* a sleeper in the hall's own piece of a cavern: when it wakes by itself, 0 while the way is not open (18 § Cavern monsters); absent: no such hour */;
                    strayed?: number /* 18 § Cavern monsters, Keep out: the other cavern it was last told to be about in; absent: none */;
                    hadEnough?: Tick; bloodied?: EntityId[] /* a cavern's creature: when it last had its fill, and the dwarves it has wounded since (18 § Cavern monsters); absent: never, none */;
                    unheralded?: boolean /* a cavern monster not yet heard: it woke before its cavern's breach, or its line was dropped because it could not walk to the fortress; it is announced when it first can (18 § Cavern monsters); absent: no */;
                    frostHours?: number /* hours one left behind has lain senseless in a cold that wounds (18 § Party AI, Left behind); absent: none */;
                    hummed?: true /* an artifact has hummed of it (18 § Stealth, the hum); absent: no */;
                    way?: { stand: TileIndex; door: EntityId } /* one of the Hollow-born that no way lets in: where it goes, and the shut door there, 0 for none (18 § The Deep, Behind a shut door); absent: a way is open */;
                    leftFaceId?: EntityId /* the face a dropped ram's crew leave and never strike again (18 § Siege breakers, T-852); absent: none */;
                    quiet?: true /* a great beast let be, or a raider who has the hall's word (18 § Party AI, Shut in): it minds nobody and nobody minds it unasked (18 § Great beasts); absent: no */;
                    outdoors?: true /* a great beast nobody has struck walks only under the open sky (18 § Great beasts); absent: anywhere */;
                    opens?: true /* it opens a door that is not locked, whatever its species does (18 § What a grave wants back); absent: as its species does */;
                    rose?: TileIndex /* a restless dead's: the tile it stood up on (18 § Party composition, The dead who rise); absent: every other hostile, and in older saves */ }
interface Tame { pastureId: EntityId; condition: number; trained: 'none'|'war'|'hunting'; assignedTo: EntityId;
                 pregnantUntil: Tick; lastProductTick: Record<string, Tick>; juvenileUntil: Tick; slaughter: boolean;
                 petOf: EntityId; noBreed: boolean;
                 noDressingAlerted?: Tick /* the tick of its `NoDressing` alert (17, T-723); absent: none raised */ }
interface Wild { state: string; homeChunk: ChunkIndex; stateUntil: Tick; hungry: boolean; lastThinkTick: Tick; arrivedTick: Tick; defendFrom?: TileIndex; unseenSince?: Tick; pendingMeal?: EntityId; mealId?: EntityId; heavySleeper?: true; nerveLost?: Tick /* 08 § Wild behavior, Loses its nerve */; roost?: TileIndex; swoopUntil?: Tick; restUntil?: Tick; swoops?: number; swooped?: true /* 08 § Fliers */;
                 forage?: { target: string; id: EntityId; to: TileIndex; doneAt?: Tick; carrying?: true }; forageAt?: Tick; nest?: TileIndex; eaten?: number; warned?: { at: Tick; season: number; alerts: number; danger?: Tick; stops?: 1|2 }; blood?: Tick /* the tick it or its pack first wounded a dwarf of the hall; absent: never */; work?: { tree: TileIndex; dam: TileIndex; to: TileIndex; wood?: number; doneAt?: Tick }; cross?: { from: TileIndex; to: TileIndex; days: number } /* 08 § Habits; omitted: none */ } // unseenSince: first observed perception loss; pendingMeal: dead creature awaiting CorpseCreated; mealId: corpse being approached/eaten, stateUntil 0 while approaching, then the eating deadline; heavySleeper: wakes from noise far less often (08 § Wild behavior, `sleep`, T-540); omitted fields in older saves mean no grace or meal, and a light sleeper
interface Projectile { itemId: EntityId; from: TileIndex; to: TileIndex; progress: Fixed; ignites?: true /* a breath that lights the ground */; shooterId: EntityId;
                       targetId: EntityId; hitRoll: number; damage: number; damageType: DamageType; line: TileIndex[];
                       spell?: Idx<SpellDef> /* a bolt's spell (25); absent: a missile */;
                       spellPower?: number /* the casting channel's power in thousandths */;
                       pierce?: number /* how many more hits it flies on through (16); absent: it stops at the first */; struck?: EntityId[] /* those it has gone through */;
                       launcherId?: EntityId /* the launcher it left, when that is an artifact with a killer's trait (25 § Enchantments in combat) */ }
interface Crop { plotZoneId: EntityId; plant: Idx<PlantDef>; stage: 0|1|2|3; growth: number; tile: TileIndex;
                 fertilized?: true /* planted with fertilizer (07 § Fertilizer); absent: not */,
                 fertilizedTwice?: true /* planted with a strong fertilizer, nitre (07 § Fertilizer); absent: not */ }
interface Merchant { partyId: EntityId; goods: EntityId[] }
interface Rune { current: number /* milli-rune; max and regen are derived, never stored */;
                 vialsToday?: number /* vials drunk today, cleared on DayPassed */; nextDreadTick?: Tick /* Dread waits until this tick */;
                 outAnnounced?: boolean /* RuneSpent announced until regen lifts the rune over its spell's cost */ }   // each absent in older saves means none
interface ActiveEffect { kind: string; value: number; until: Tick; sourceId: EntityId }
interface Spellbound { effects: ActiveEffect[] /* timed effects (25 § Effects); read by comparing until with the tick */;
                       lastDraughtTick?: Tick; lastCalmTick?: Tick /* the last draught and calming draught, kept while their rests last (25 § Draughts) */ }
interface Spellbound { effects: ActiveEffect[] /* timed effects (25 § Effects); read by comparing until with the tick */ }
interface Summoned { summonerId: EntityId /* the caster; 0 for one that came loose or turned */; fadesAt: Tick /* 25 kills it on the first HourPassed at or after this tick */;
                     turnedFrom?: EntityId /* a turned shade's caster, who never spots it (18 § Stealth); absent otherwise */ }
interface Risen { fromSpecies: Idx<SpeciesDef>; diedTick: Tick /* when the body died, before it was raised */;
                  dwarfId?: EntityId; name?: string /* the dwarf of the fortress it was (25 § Summons, The risen); absent: a stranger */ }
interface LingerPlace { kind: 'work' | 'bed' | 'death'; tile: TileIndex; buildingId?: EntityId /* the workshop of a `work` place */ }
interface Lingering { dwarfId: EntityId /* the dead dwarf (10 § The lingering); a Position only from sunset to sunrise */; corpseId: EntityId /* 0: it never had one */;
                      bodyLost?: 'blast' | 'fire' | 'eaten' | 'taken' | 'magma' /* what took the corpse; absent: nothing has, or it is not known */;
                      traits: Idx<TraitDef>[]; profession: string; title?: 'thane' | 'warden' | 'broker' | 'chief_medic'; diedTick: Tick; cause: string /* the death, as CreatureDied gave it */;
                      killerName?: string; killerSpecies?: Idx<SpeciesDef>;
                      places: LingerPlace[]; haunt: number /* index of places */; wish: string /* a row of the wishes table */; since: Tick;
                      wishDwarf?: EntityId; wishName?: string /* whom my_friend and my_grudge wait for */; wishSkill?: Idx<SkillDef> /* the craft of my_work */;
                      seen?: true /* a dwarf has seen it */; tonight?: EntityId[] /* who has seen it tonight */;
                      atRest?: 'grave' | 'wish' /* laid to rest: it goes at the next sunrise; a save's other word is read as `grave` */; granted?: string /* what granted the wish: a species or item type id, or a dwarf's name */;
                      company?: true /* its habit had its company tonight */; toldTick?: Tick /* when the log last told of its habit */;
                      seek?: { kind: 'bed' | 'dwarf' | 'work' | 'weapons' | 'barracks' | 'body' | 'tomb' | 'names'; tile: TileIndex; who?: EntityId; buildingId?: EntityId } /* what it stands by, its habit's nights over; absent: its haunt */;
                      lately?: { habit: string; nights: number; tick: Tick; byId?: EntityId; doorId?: EntityId } /* its habit since the last line of the week */;
                      weekTick?: Tick /* when the line of the week was last about it */; satWithLast?: EntityId /* the last dwarf the log said it sat with */ }
interface Away { sortieId: number; kept: Record<string, string> /* off the map with a raid of the hall's (27 § Being away): by component name, the JSON text of what is put away until it is home */ }
```

## Component ownership table

| Component | Owner | Written also by |
|---|---|---|
| `Kind`, `Position` | core | spawn API, movement helper |
| `Motion` | 22 | brains set `speed` through `pathing.setSpeed` |
| `Creature` | spawner | 10 (name, age), 21 |
| `Body`, `Patient` | 17 | — |
| `Attributes`, `Skills`, `Needs`, `Personality`, `Schedule`, `Relationships`, `Title`, `Brain` | 10 | 02 and 21 at creation through the spawn API |
| `Labors`, `Worker` | 11 | — |
| `Mood` | 15 | — |
| `Equipment` | 16 | 09 sets the hunter's quiver through 16's API, 13 empties every slot of a creature that names an item leaving it |
| `Soldier`, `Squad`, `Projectile` | 16 | 09 sets the hunter's quiver through 16's API |
| `Item`, `Container`, `Corpse`, `Stockpile` | 13 | flags through the item API |
| `Building`, `Zone`, `Room` | 14 | `toggled` and `mode` through 14's commands and `MechanismTriggered` |
| `Workshop` | 12 | — |
| `Party`, `Hostile` | 18 (caravan parties: 20) | — |
| `Tame` | 08 | 25 at a call (a summon's `Tame`) |
| `Wild` | 08 | — |
| `Crop` | 07 | — |
| `Merchant` | 20 | — |
| `Rune`, `Spellbound`, `Summoned`, `Risen` | 25 | — |
| `Lingering` | 10 | — |
| `Away` | 27 | — |

## Fortress state

```ts
interface FortressState {
  name: string; embarkTick: Tick; regionId: number;
  wealthCached: number; populationCached: number; hallSpiritCached: number;
  alert: Alert; deepPressure: number; deepLevel: number;
  reputation: Record<Civ, number>; populationCap: number;
  milestones: { id: string; tick: Tick; name?: string /* the name its text holds as {name} (m_captain_rested); absent: none */ }[];
  hintsShown: string[]; deepsilverConfirmed: boolean; igniteConfirmed?: boolean /* the first fire set on purpose was confirmed (03 § Setting a fire); absent: false */; barrowConfirmed?: boolean /* the first grave to be opened was confirmed (03 § Barrows); absent: false */;
}
```

## Calendar

```ts
interface CalendarState { tick: Tick }   // everything else is derived:
// hour = floor(tick / TICKS_PER_HOUR) % HOURS_PER_DAY
// dayIndex = floor(tick / TICKS_PER_DAY); dayOfYear = dayIndex % DAYS_PER_YEAR + 1
// season = floor((dayOfYear - 1) / DAYS_PER_SEASON); dayOfSeason = (dayOfYear - 1) % DAYS_PER_SEASON + 1
// year = floor(dayIndex / DAYS_PER_YEAR) + 1
```
