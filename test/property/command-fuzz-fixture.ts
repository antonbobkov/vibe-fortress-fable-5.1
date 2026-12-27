/** T-176: the audit field sweep and 40 deterministic random trials per command. */
import { expect } from 'vitest';
import { C, ItemFlag } from '@core/components';
import { Registrations, type TickContext } from '@core/system';
import { spawnCaravan, type TradeSystem } from '@systems/trade';
import type { Command } from '@core/commands';
import { FLAT_TEST_SURFACE_Z, type HeadlessGame } from '@app/headless';
import { TileFlag, TileKind } from '@core/map3d';
import { stageLength } from '@systems/plants/growth';
import type { PlantRow } from '@systems/plants';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import { STANDING_ORDERS } from '@systems/jobs/constants';
import { TICKS_PER_DAY } from '@core/constants';
import type { DwarvesSystem } from '@systems/dwarves';
import type { ImmigrationSystem } from '@systems/immigration';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import type { TerrainSystem } from '@systems/terrain';
import type { ThreatsReader } from '@systems/threats';
import type { TradeReader } from '@systems/trade';
import type { SortiesReader, SortiesStateV1 } from '@systems/sorties';
import { TestWorld } from '../scenarios/test-world';
import { raidHall, shortRaid, waitingRaid } from '../unit/sorties/raid-hall';
import { fightOf, taleHall, TURNED, WON } from '../unit/sorties/tale-hall';
import { hallOverCavern, TOP } from '../unit/threats/hall-over-cavern';
import { prepareBusyFortress } from '../scenarios/core_save_roundtrip.scenario';

const N = 40;
const Z = 32;

function completeTargets(w: TestWorld): void {
  const entities = w.game.world.entities;
  const buildings = w.readers.of<BuildingsReader>('14');
  const lever = buildings.byType('lever')[0]!;
  const door = buildings.byType('door')[0]!;
  expect(
    w.game.world.applyCommand({ type: 'LinkMechanism', sourceId: lever, targetId: door }),
  ).toEqual({ ok: true });
  w.setLabor(w.game.world.entities.with(C.Labors)[0]!, 'mechanics', true);
  w.until(() => buildings.get(lever)?.linkedIds.includes(door) === true, 3000);
  const cage = w.spawnItem('cage', 'iron', w.index(62, 70, Z));
  const boar = w.spawnCreature('boar', w.index(62, 71, Z), 'wild');
  const creature = entities.get(boar, C.Creature)!;
  entities.remove(boar, C.Position);
  entities.add(boar, C.Creature, { ...creature, cagedIn: cage });
  w.game.world.services.items!.setOccupant!(cage, boar);
  w.game.world.emit({ type: 'CreatureCaged', creatureId: boar, cageItemId: cage });
  w.game.world.services.items!.setName!(w.spawnItem('skull', 'skull_bone', w.index(64, 70, Z)), 'Hrolf Notchbrow');
  // A blank memorial slab in stock and a dead dwarf whose body is lost, for NameSlab.
  w.spawnItem('memorial_slab', 'granite', w.index(70, 72, Z));
  (w.game.world.scheduler.byId('14') as BuildingsSystem).burial.dead.set(999_999, { id: 999_999, name: 'Gloin Runepick', corpseId: 0, buried: false });
  // An open barrow whose one good lies outside its chamber, for ReturnGraveGood.
  const good = w.spawnItem('ring', 'gold', w.index(66, 70, Z));
  entities.add(good, C.Item, { ...entities.get(good, C.Item)!, graveOf: 0 });
  (w.game.world.scheduler.byId('03') as TerrainSystem).core.barrows.push({
    centre: w.index(90, 70, Z), stone: w.index(90, 70, Z + 1), openAt: -1, byId: 0, opened: true, goods: [], laid: [good],
  });
  // An artifact on the ground, for SetBearer.
  (w.game.world.scheduler.byId('13') as ItemsSystem).core.layArtifact(
    { type: 'mace', material: 'iron', traits: ['old_edge'], name: 'Stormfell' }, 2, w.index(68, 70, Z), { road: 'vault', how: 'vault' });
  // An idea of a dwarf's, for AnswerInspiration.
  (w.game.world.scheduler.byId('10') as DwarvesSystem).inspirations.all.push({
    id: 1, dwarfId: entities.with(C.Labors)[0]!, skill: 'weaponsmithing', level: 12, budget: 1, recipe: 'forge_mace', state: 'offered', answerBy: w.game.world.calendar.tick + 28 * TICKS_PER_DAY,
    design: { type: 'mace', material: 'iron', traits: ['old_edge'], name: 'Mirebrow' }, needs: [{ match: 'bar', material: 'iron', count: 4, part: 'stuff' }],
  });
  const cageBuilding = w.build('cage_building', w.index(80, 70, Z), 'iron');
  const fox = w.spawnCreature('fox', w.index(81, 71, Z), 'wild');
  const foxCreature = entities.get(fox, C.Creature)!;
  entities.remove(fox, C.Position);
  entities.add(fox, C.Creature, { ...foxCreature, cagedIn: cageBuilding });
  const building = entities.get(cageBuilding, C.Building)!;
  entities.add(cageBuilding, C.Building, {
    ...building,
    settings: { ...building.settings, occupantId: fox },
  });
}

const previouslyUnaccepted = [
  'DesignateHarvest',
  'AssignPasture',
  'TameCaged',
  'ReleaseCaged',
  'UnlinkMechanism',
  'SetHatchMode',
  'ReleaseCage',
  'AssignCoffin',
  'BuryRemains',
  'NameSlab',
  'ReturnGraveGood',
  'SetTrapMode',
  'ReleaseHeld',
  'SetRackDrying',
  'UseKeptCloth',
  'ChangePlannedBeds',
  'PlanRoom',
  'CancelRoomPlan',
  'SetBearer',
  'AnswerInspiration',
] as const;

/** The world a command is tried on: the busy hall, and for a few a hall made for it. */
function worldsFor(): (type: string) => HeadlessGame {
  const [hall, winter, raiding, mustering] = [buildWorld().game, winterWorld().game, raidHall({ minDays: 1 }), raidHall({ minDays: 1 })];
  const asked = askedWorld();
  if (mustering.send() !== 'ok') throw new Error('command fuzz: the raid was refused');
  const short = shortRaid().w.game;
  const own: Readonly<Record<string, HeadlessGame>> = { AnswerMidwinter: winter, AnswerHarvest: winter, AnswerTraveller: winter, AnswerGuest: winter, SendSortie: raiding.w.game, CancelSortie: mustering.w.game, PayRansom: asked, KeepTale: taleHall([WON]).h.w.game, AnswerMuster: short, CallInSortie: waitingRaid().w.game, AnswerRaiders: shutInWorld(), KeepOutOfCavern: beastBelow(), FetchDead: boarAbout() };
  return (type) => own[type] ?? hall;
}

/** A hall that has lost one of its own to a boar that is still about (T-1824). */
function boarAbout(): HeadlessGame {
  const w = new TestWorld({ seed: 'fuzz-boar', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const at = (x: number): number => w.index(x, 40, FLAT_TEST_SURFACE_Z);
  const dwarf = w.spawnDwarf({ at: at(20) });
  w.spawnDwarf({ at: at(60) });
  const boar = w.spawnCreature('boar', at(26), 'wild');
  w.game.world.emit({ type: 'DamageDealt', defenderId: dwarf, attackerId: boar, part: 'torso', damageType: 'edge', amount: 400 });
  w.until(() => w.readers.of<JobsReader>('11').deathPlaces().length > 0, 2400);
  return w.game;
}

/** A hall that is asked a price for one of its own (T-1655). */
function askedWorld(): HeadlessGame {
  const { h, tell } = taleHall();
  const { input, result } = fightOf(TURNED);
  tell(input, result);
  const system = h.system();
  const state = system.serialize() as SortiesStateV1;
  system.deserialize({ ...state, held: [{ id: h.fighters[0]!, place: h.place, sortieId: 1, since: h.w.game.tick, ransom: { good: 'drink', material: 'ale', count: 20, asked: h.w.game.tick } }] }, { world: h.w.game.world, tick: h.w.game.tick } as unknown as TickContext);
  return h.w.game;
}

/** A hall with a beast about in its first cavern (T-1810). */
function beastBelow(): HeadlessGame {
  const { w, beast } = hallOverCavern();
  w.spawnDwarf({ at: w.index(8, 12, TOP) });
  beast(20);
  w.step(1);
  return w.game;
}

/** A hall with a goblin shut in, whose offer stands (T-1751). */
function shutInWorld(): HeadlessGame {
  const w = new TestWorld({ seed: 'command-shut-in', world: 'flat-test', embark: 'none' });
  w.spawnDwarf({ at: w.index(20, 20, 32) });
  const id = w.spawnCreature('gloam_warrior', w.index(40, 20, 32), 'hostile');
  const entities = w.game.world.entities;
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, { civ: 'gloam', purpose: 'raid', members: [id], leaderId: id, state: 'retreat', goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: w.tick, loot: [], edge: 'n', size: 1,
    shutIn: { since: w.tick, who: [id], lookedTick: w.tick, offer: 'open' } });
  return w.game;
}

/** A small hall in the first winter with its midwinter feast on offer (T-1584) and a traveller (21 § The traveller snowed in) and a guest (28) at the door. */
function winterWorld(): TestWorld {
  const w = new TestWorld({ seed: 'command-winter', world: 'flat-test', embark: 'none', startTick: 88 * TICKS_PER_DAY });
  w.spawnDwarf({ at: w.index(20, 20, 32) });
  (w.game.world.scheduler.byId('10') as DwarvesSystem).midwinter.restore({ year: 1, state: 'offered' });
  (w.game.world.scheduler.byId('10') as DwarvesSystem).harvest.restore({ year: 1, state: 'offered', wants: [], brought: [], hands: [], cellar: [] });
  const id = w.spawnCreature('human', w.index(22, 20, 32), 'trader:hillfolk');
  (w.game.world.scheduler.byId('21') as ImmigrationSystem).traveller.restore({ year: 1, phase: 'door', id, name: 'Wat', civ: 'hillfolk', sex: 0, skill: 'brewing', level: 8, why: 'songs', pay: 'tale', until: w.tick + TICKS_PER_DAY });
  const kin = w.spawnCreature('dwarf', w.index(24, 20, 32), 'trader:mountainhome');
  (w.game.world.scheduler.byId('21') as ImmigrationSystem).guests.restore({ now: { kind: 'kin', name: 'Orm Coldvein', civ: 'mountainhome', sex: 0, dead: 1, deadName: 'Tova Coldvein', relation: 'brother', phase: 'door', ids: [kin], until: w.tick + TICKS_PER_DAY } });
  return w;
}

function validTarget(game: HeadlessGame, type: string): Command | null {
  const e = game.world.entities;
  const b = game.world.readers.of<BuildingsReader>('14');
  const r27 = game.world.readers.of<SortiesReader>('27');
  const dwarf = e.with(C.Labors)[0]!;
  const animal = e
    .with(C.Tame)
    .find((id) => game.registry.table('creatures').idOf(e.get(id, C.Creature)!.species) === 'cow')!;
  const cage = e.with(C.Item).find((id) => (e.get(id, C.Item)?.occupantId ?? 0) !== 0)!;
  const ready = e.with(C.Crop).find((id) => e.get(id, C.Crop)?.stage === 3)!;
  switch (type) {
    case 'SetJobPriority':
      return {
        type,
        jobId: game.world.readers
          .of<JobsReader>('11')
          .list()
          .find((job) => ['open', 'claimed'].includes(job.state))!.id,
        priority: 5,
      };
    case 'LinkStockpile': {
      // The hall has one stockpile; its hospital is stocked from it.
      const zone = (id: string): number | undefined =>
        e.with(C.Zone).find((z) => e.get(z, C.Zone)?.type === game.registry.table('zoneTypes').index(id));
      return { type, zoneId: zone('hospital'), sourceZoneId: zone('stockpile'), on: true };
    }
    case 'SetStandingOrder':
      return { type, name: STANDING_ORDERS[0], on: true };
    case 'CancelBuilding':
    case 'SetBuildingPriority':
      return {
        type,
        buildingId: e.with(C.Building).find((id) => e.get(id, C.Building)?.state === 'planned'),
        priority: 5,
      };
    case 'SetHospitalSupplies':
      return {
        type,
        zoneId: e
          .with(C.Zone)
          .find(
            (id) => e.get(id, C.Zone)?.type === game.registry.table('zoneTypes').index('hospital'),
          ),
        wants: { cloth: 1 },
      };
    // T-554: a deterministic target; the random candidates move whenever the catalog gains a command.
    case 'SetZoneSetting':
      return {
        type,
        zoneId: e
          .with(C.Zone)
          .find(
            (id) => e.get(id, C.Zone)?.type === game.registry.table('zoneTypes').index('barracks'),
          ),
        key: 'squad',
        value: 0,
      };
    case 'SetStockpileArtifacts':
      return {
        type,
        zoneId: e
          .with(C.Zone)
          .find(
            (id) => e.get(id, C.Zone)?.type === game.registry.table('zoneTypes').index('stockpile'),
          ),
        artifacts: 'only',
      };
    case 'SetSanctumApprentices':
      return {
        type,
        zoneId: e
          .with(C.Zone)
          .find(
            (id) => e.get(id, C.Zone)?.type === game.registry.table('zoneTypes').index('sanctum'),
          ),
        dwarfIds: e.with(C.Labors).slice(0, 1),
      };
    case 'TradeCancel':
      return { type };
    case 'TradeOffer':
      return {
        type,
        give: [{ itemId: game.world.readers.of<TradeReader>('20').depotItems()[0], count: 1 }],
        take: [],
      };

    case 'DesignateHarvest':
      return { type, tiles: [e.get(ready, C.Crop)!.tile] };
    case 'AssignPasture':
      return {
        type,
        animalId: animal,
        zoneId: e
          .with(C.Zone)
          .find(
            (id) => e.get(id, C.Zone)?.type === game.registry.table('zoneTypes').index('pasture'),
          ),
      };
    case 'TameCaged':
      return { type, cageId: cage };
    case 'ReleaseCaged':
      return { type, cageId: cage };
    case 'UnlinkMechanism':
      return { type, sourceId: b.byType('lever')[0], targetId: b.byType('door')[0] };
    case 'SetDoorMode':
      return { type, buildingId: b.byType('door')[0], mode: 'locked' };
    case 'SetHatchMode':
      return { type, buildingId: b.byType('hatch')[0], mode: 'open' };
    case 'ReleaseCage':
      return { type, cageBuildingId: b.byType('cage_building')[0] };
    case 'AssignCoffin':
      return { type, coffinId: b.byType('coffin')[0], dwarfId: dwarf };
    case 'BuryRemains':
      return { type, itemId: e.with(C.Item).find((id) => b.isRemains(id)) };
    case 'NameSlab':
      return { type, itemId: e.with(C.Item).find((id) => e.get(id, C.Item)?.type === game.registry.table('items').index('memorial_slab')), dwarfId: 999_999 };
    case 'ReturnGraveGood':
      return { type, itemId: e.with(C.Item).find((id) => e.get(id, C.Item)?.graveOf !== undefined) };
    case 'AnswerMidwinter':
    case 'AnswerHarvest':
    case 'AnswerTraveller':
    case 'AnswerGuest':
      return { type, answer: 'yes' };
    case 'AnswerRaiders':
      return { type, partyId: e.with(C.Party)[0], answer: 'yes' };
    case 'FetchDead':
      return { type, dwarfId: game.world.readers.of<JobsReader>('11').deathPlaces()[0]?.id, how: 'leave' };
    case 'KeepOutOfCavern':
      return { type, cavern: 1, on: !game.world.readers.of<ThreatsReader>('18').keptOutOf().includes(1) };
    case 'AnswerInspiration':
      return { type, inspirationId: 1, answer: 'yes' };
    case 'SetTrapMode':
      return { type, trapId: b.byType('stone_fall_trap')[0], mode: 'all' };
    case 'ReleaseHeld':
      return { type, buildingId: b.byType('bed')[0] };
    case 'SetRackDrying':
      return { type, buildingId: b.byType('drying_rack')[0], rows: ['dry_peat', 'dry_meat'] };
    case 'UseKeptCloth':
      return { type, buildingId: e.with(C.Building).find((id) => e.get(id, C.Building)?.type === game.registry.table('buildings').index('pallet')), on: true };
    case 'ChangePlannedBeds':
      return { type, from: 'pallet', to: 'stone_bed', count: 1 };
    case 'PlanRoom': {
      const at = game.world.map.index(82, 60, Z);
      return { type, zoneType: 'bedroom', tiles: [at, at + 1], digs: [], pieces: [{ buildingType: 'bed', origin: at, orientation: 0 }], priority: 5 };
    }
    case 'CancelRoomPlan':
      return { type, planId: b.roomPlans()[0]?.id };
    case 'SendSortie':
      return { type, place: r27.seen()[0]?.key, way: 'storm', squads: [e.with(C.Squad)[0]], turnBack: 'third' };
    case 'CancelSortie':
      return { type, sortieId: r27.current()?.id };
    case 'PayRansom':
      return { type, dwarfId: r27.held()[0]?.id };
    case 'KeepTale':
      return { type, sortieId: r27.sent()[0]?.id, on: true };
    case 'CallInSortie':
      return { type, sortieId: r27.current()?.id };
    case 'AnswerMuster':
      return { type, sortieId: r27.current()?.id, answer: 'go', without: r27.current()?.muster?.missing.map((m) => m.id) };
    case 'SetBearer':
      return { type, itemId: e.with(C.Item).find((id) => e.get(id, C.Item)?.art !== undefined), dwarfId: dwarf };
    case 'SetSquadStance':
      return { type, squadId: e.with(C.Squad)[0], stance: 'hold' };
    default:
      return null;
  }
}

const FIELDS: Record<string, string[]> = {
  '03': ['tiles', 'kind', 'priority', 'mode', 'x', 'y', 'zTop', 'zBottom'],
  '07': ['zoneId', 'season', 'speciesId', 'tiles'],
  '08': [
    'animalId',
    'zoneId',
    'kind',
    'cageId',
    'dwarfId',
    'chainId',
    'squadId',
    'species',
    'cap',
    'name',
  ],
  '09': ['species', 'on'],
  '10': ['dwarfId', 'title', 'name', 'sleepStartHour', 'inspirationId', 'answer'],
  '11': ['dwarfId', 'labor', 'on', 'priority', 'jobId', 'name'],
  '12': ['workshopId', 'order', 'index', 'patch', 'to', 'from', 'dwarfId', 'on'],
  '13': [
    'itemId',
    'tiles',
    'typeId',
    'on',
    'zoneId',
    'filter',
    'wants',
    'priority',
    'sourceZoneId',
  ],
  '14': [
    'buildingType',
    'origin',
    'orientation',
    'materialChoice',
    'priority',
    'width',
    'height',
    'cageId',
    'buildingId',
    'zoneType',
    'tiles',
    'zoneId',
    'key',
    'value',
    'dwarfId',
    'sourceId',
    'targetId',
    'mode',
    'plateId',
    'trigger',
    'cageBuildingId',
    'coffinId',
    'itemId',
  ],
  '16': [
    'name',
    'squadId',
    'members',
    'leaderId',
    'mode',
    'equipment',
    'tile',
    'tiles',
    'order',
    'level',
  ],
  '17': ['zoneId', 'wants'],
  '19': ['trapId', 'mode', 'leverId'],
  '20': ['itemIds', 'depotId', 'give', 'take', 'civ', 'entries'],
  '21': ['n', 'answer'],
  core: ['name'],
};
/** The documented fields of each command, so the single-field sweep starts from the right shape. */
const OWN: Record<string, string[]> = {
  Designate: ['tiles', 'kind', 'priority'],
  UndoDesignation: ['tiles'],
  SetDesignationPriority: ['tiles', 'priority'],
  SetTraffic: ['tiles', 'mode'],
  DesignateStairwell: ['x', 'y', 'zTop', 'zBottom'],
  DesignateHarvest: ['tiles'],
  ConfirmDeepsilver: [],
  ConfirmIgnite: [],
  ConfirmBarrow: [],
  SetPlotCrop: ['zoneId', 'season', 'speciesId'],
  AssignPasture: ['animalId', 'zoneId'],
  MarkSlaughter: ['animalId'],
  UnmarkSlaughter: ['animalId'],
  SellAnimal: ['animalId', 'on'],
  TrainAnimal: ['animalId', 'kind'],
  TameCaged: ['cageId'],
  AssignAnimal: ['animalId', 'dwarfId', 'chainId', 'squadId'],
  SetBreedingCap: ['species', 'cap'],
  ReleaseCaged: ['cageId'],
  SetHuntable: ['species', 'on'],
  SetLabor: ['dwarfId', 'labor', 'on'],
  SetLaborPriority: ['labor', 'priority'],
  CancelJob: ['jobId'],
  SetJobPriority: ['jobId', 'priority'],
  SetStandingOrder: ['name', 'on'],
  AssignTitle: ['dwarfId', 'title'],
  RenameDwarf: ['dwarfId', 'name'],
  SetSchedule: ['dwarfId', 'sleepStartHour'],
  AnswerInspiration: ['inspirationId', 'answer'],
  AnswerTraveller: ['answer'],
  AnswerGuest: ['answer'],
  AnswerRaiders: ['partyId', 'answer'],
  FetchDead: ['dwarfId', 'how'],
  KeepOutOfCavern: ['cavern', 'on'],
  AddWorkOrder: ['workshopId', 'order'],
  EditWorkOrder: ['workshopId', 'index', 'patch'],
  RemoveWorkOrder: ['workshopId', 'index'],
  ReorderWorkOrder: ['workshopId', 'index', 'to', 'from'],
  SetWorkshopWorker: ['workshopId', 'dwarfId'],
  SuspendWorkshop: ['workshopId', 'on'],
  ForbidItem: ['itemId', 'tiles', 'typeId', 'on'],
  ClaimItem: ['itemId', 'tiles', 'typeId', 'on'],
  DumpItem: ['itemId', 'tiles', 'typeId', 'on'],
  MeltItem: ['itemId', 'tiles', 'typeId', 'on'],
  SetStockpileFilter: ['zoneId', 'filter'],
  SetStockpileContainers: ['zoneId', 'wants'],
  SetStockpilePriority: ['zoneId', 'priority'],
  LinkStockpile: ['zoneId', 'sourceZoneId', 'on'],
  SetStockpileArtifacts: ['zoneId', 'artifacts'],
  PlaceBuilding: [
    'buildingType',
    'origin',
    'orientation',
    'materialChoice',
    'priority',
    'width',
    'height',
    'cageId',
  ],
  CancelBuilding: ['buildingId'],
  DeconstructBuilding: ['buildingId'],
  SetBuildingPriority: ['buildingId', 'priority'],
  UseKeptCloth: ['buildingId', 'on'],
  ChangePlannedBeds: ['from', 'to', 'count'],
  CreateZone: ['zoneType', 'tiles'],
  ResizeZone: ['zoneId', 'tiles'],
  RemoveZone: ['zoneId'],
  SetZoneSetting: ['zoneId', 'key', 'value'],
  AssignRoom: ['zoneId', 'dwarfId'],
  PlanRoom: ['zoneType', 'tiles', 'digs', 'pieces', 'priority'],
  CancelRoomPlan: ['planId'],
  LinkMechanism: ['sourceId', 'targetId'],
  UnlinkMechanism: ['sourceId', 'targetId'],
  SetDoorMode: ['buildingId', 'mode'],
  SetHatchMode: ['buildingId', 'mode'],
  SetPlateTrigger: ['plateId', 'trigger'],
  ReleaseCage: ['cageBuildingId'],
  AssignCoffin: ['coffinId', 'dwarfId'],
  BuryRemains: ['itemId', 'cancel'],
  NameSlab: ['itemId', 'dwarfId'],
  ReturnGraveGood: ['itemId', 'cancel'],
  ReleaseHeld: ['buildingId'],
  SetRackDrying: ['buildingId', 'rows'],
  CreateSquad: ['name'],
  DisbandSquad: ['squadId'],
  SetSquadMembers: ['squadId', 'members'],
  SetSquadLeader: ['squadId', 'leaderId'],
  SetSquadMode: ['squadId', 'mode'],
  SetSquadEquipment: ['squadId', 'equipment'],
  SetSquadStation: ['squadId', 'tile'],
  SetSquadPatrol: ['squadId', 'tiles'],
  SquadOrder: ['squadId', 'order'],
  SetAlert: ['level'],
  SetHospitalSupplies: ['zoneId', 'wants'],
  SetSanctumApprentices: ['zoneId', 'dwarfIds'],
  SetTrapMode: ['trapId', 'mode'],
  PullLever: ['leverId'],
  MoveToDepot: ['itemIds'],
  RemoveFromDepot: ['itemIds'],
  TradeOpen: ['depotId'],
  TradeOffer: ['give', 'take'],
  TradeCancel: [],
  SetRequests: ['civ', 'entries'],
  SetPopulationCap: ['n'],
  NameAnimal: ['animalId', 'name'],
  RenameSquad: ['squadId', 'name'],
  RenameFortress: ['name'],
  SetSquadStance: ['squadId', 'stance'],
  SetBearer: ['itemId', 'dwarfId'],
  SendSortie: ['place', 'way', 'squads', 'members', 'hands', 'beasts', 'first', 'turnBack', 'confirmed'],
  CancelSortie: ['sortieId'],
  PayRansom: ['dwarfId'],
  KeepTale: ['sortieId', 'on'],
  AnswerMuster: ['sortieId', 'answer', 'without'],
  CallInSortie: ['sortieId'],
};

let seed = 987654321;
const rnd = (): number => {
  seed ^= seed << 13;
  seed >>>= 0;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  seed >>>= 0;
  return seed / 0x100000000;
};
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)] as T;

function buildWorld(): TestWorld {
  const w = new TestWorld({ seed: 't176-fuzz', world: 'flat-test', embark: 'default' });
  prepareBusyFortress(w);
  w.zone('farm_plot', [w.index(20, 70, Z), w.index(21, 70, Z)]);
  const grass = [w.index(24, 70, Z), w.index(25, 70, Z)];
  for (const tile of grass) w.map.setFlag(tile, TileFlag.Grass, true);
  w.zone('pasture', grass);
  w.spawnTame('cow', w.index(24, 71, Z));
  w.spawnTame('dog', w.index(26, 71, Z));
  for (const [type, x, y, material] of [
    ['carpenter', 15, 15, 'oak'],
    ['forge', 15, 22, 'granite'],
    ['kennel', 15, 29, 'oak'],
    ['stone_fall_trap', 65, 65, 'granite'],
    ['cage_trap', 63, 65, 'iron'],
    ['lever', 67, 65, 'granite'],
    ['pressure_plate', 69, 65, 'granite'],
    ['wall', 71, 64, 'granite'],
    ['wall', 71, 66, 'granite'],
    ['door', 71, 65, 'granite'],
    ['coffin', 75, 65, 'granite'],
    ['chain_post', 77, 65, 'granite'],
    ['bed', 60, 70, 'pine'],
    ['trade_depot', 45, 8, 'granite'],
  ] as const)
    w.build(type, w.index(x, y, Z), material);
  w.game.world.services.terrain.setKind(
    w.index(73, 65, Z),
    TileKind.StairsDown,
    w.map.materialAt(w.index(73, 65, Z)),
  );
  w.build('hatch', w.index(73, 65, Z), 'granite');
  // T-551: the bed holds its bedding, so ReleaseHeld has something to take out.
  const bed = w.readers.of<BuildingsReader>('14').byType('bed')[0] as number;
  const bedding = w.spawnItem('bedding', 'flax_cloth', w.index(60, 70, Z), 1, 2);
  w.game.world.services.items?.install?.(bedding);
  w.game.world.entities.add(bed, C.Building, { ...w.game.world.entities.get(bed, C.Building)!, held: [bedding] });
  // T-552: a drying rack for SetRackDrying, set to peat, which the fortress has none of, so no hauler
  // walks the embark's meat to it while the mechanic links the lever.
  const rack = w.build('drying_rack', w.index(64, 72, Z), 'pine');
  w.game.world.applyCommand({ type: 'SetRackDrying', buildingId: rack, rows: ['dry_peat'] });
  // T-1778: a pallet planned where nobody can reach it, for UseKeptCloth.
  expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'pallet', origin: w.index(90, 60, Z) } as never)).toMatchObject({ ok: true });
  // A room planned over rock nobody can reach, for CancelRoomPlan.
  const rock = w.index(90, 60, Z - 2);
  expect(w.game.world.applyCommand({ type: 'Designate', tiles: [rock], kind: 'dig', priority: 5 })).toMatchObject({ ok: true });
  expect(w.game.world.applyCommand({ type: 'PlanRoom', zoneType: 'bedroom', tiles: [rock], digs: [rock], pieces: [] })).toEqual({ ok: true });
  w.zone('bedroom', [w.index(60, 70, Z), w.index(61, 70, Z)]);
  w.zone('hospital', [w.index(70, 70, Z)]);
  w.zone('dump', [w.index(72, 70, Z)]);
  w.zone('barracks', [w.index(74, 70, Z), w.index(75, 70, Z)]);
  w.zone('sanctum', [w.index(77, 70, Z)]);
  w.spawnItem('axe', 'iron', w.index(18, 17, Z));
  w.spawnItem('bar', 'iron', w.index(19, 17, Z), 10);
  w.spawnItem('mechanism', 'granite', w.index(20, 17, Z), 4);
  w.step(1);
  expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Fuzz Guard' })).toEqual({
    ok: true,
  });
  const dwarves = w.game.world.entities.with(C.Labors);
  expect(
    w.game.world.applyCommand({
      type: 'SetSquadMembers',
      squadId: w.game.world.entities.with(C.Squad)[0],
      members: dwarves.slice(0, 2),
    }),
  ).toEqual({ ok: true });
  expect(
    w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: dwarves[2], title: 'broker' }),
  ).toEqual({ ok: true });
  for (const workshopId of w.game.world.entities.with(C.Workshop))
    for (const recipe of ['make_bed', 'make_barrel', 'forge_battle_axe', 'forge_pick'])
      w.game.world.applyCommand({
        type: 'AddWorkOrder',
        workshopId,
        order: { recipeId: recipe, mode: 'once', remaining: 2, threshold: 0, priority: 5 },
      });
  const ctx: TickContext = {
    world: w.game.world,
    registry: w.game.registry,
    readers: w.readers,
    tick: w.tick,
    rng: w.game.world.rngFor('20'),
    register: new Registrations(),
    terrain: w.game.world.services.terrain,
    jobs: w.game.world.services.jobs,
    spawn: w.game.world.services.spawn,
    emit: (e) => w.game.world.emit(e),
  };
  const caravan = spawnCaravan(ctx, 'wildwood', 'n', 0, false, 50, [], ctx.rng);
  caravan.state = 'atDepot';
  caravan.depotId = w.readers.of<BuildingsReader>('14').depots()[0]!;
  const trade = w.game.world.scheduler.byId('20') as TradeSystem;
  trade.deserialize({ ...trade.serialize(), activeCaravan: caravan }, ctx);
  completeTargets(w);
  w.step(2);
  const depot = caravan.depotId;
  const depotTile = w.readers.of<BuildingsReader>('14').get(depot)!.origin;
  for (const merchant of caravan.merchants) w.movement.teleport(merchant, depotTile);
  if (!w.game.world.entities.has(depot, C.Container))
    w.game.world.entities.add(depot, C.Container, {
      contents: [],
      capacity: Number.MAX_SAFE_INTEGER,
      classId: 'wagon',
    });
  const gift = w.spawnItem('bar', 'iron', depotTile, 10);
  w.game.world.services.items!.putIn(gift, depot);
  w.game.world.services.items!.setFlag(gift, ItemFlag.AtDepot, true);
  expect(w.game.world.applyCommand({ type: 'TradeOpen', depotId: depot })).toEqual({ ok: true });
  w.until(() => w.readers.of<TradeReader>('20').sessionOpen(), 1200);
  expect(w.readers.of<ItemsReader>('13').get(gift)?.containerId).toBe(depot);
  // Keep a planned construction available to the two commands that require that state.
  expect(
    w.game.world.applyCommand({
      type: 'PlaceBuilding',
      buildingType: 'wall',
      origin: w.index(90, 90, Z),
      orientation: 0,
      materialChoice: 0,
    }),
  ).toEqual({ ok: true });
  w.step(1);
  // One more, placed with no tick to spare: a builder may have claimed the first.
  expect(
    w.game.world.applyCommand({
      type: 'PlaceBuilding',
      buildingType: 'wall',
      origin: w.index(92, 90, Z),
      orientation: 0,
      materialChoice: 0,
    }),
  ).toEqual({ ok: true });
  // T-223: stage the harvest command's same ready crop after setup waits; ordinary farmers may harvest it during TradeOpen.
  const crop = w.plantCrop(w.index(20, 70, Z), 'barley', 3);
  const data = w.game.world.entities.get(crop, C.Crop)!;
  const plant = w.game.registry.table<PlantRow>('plants').byId('barley')!;
  w.game.world.entities.add(crop, C.Crop, { ...data, growth: stageLength(plant) });
  return w;
}

interface Pools {
  goodCount: Record<string, number>;
  ids: unknown[];
  tiles: unknown[];
  tileLists: unknown[];
  byField: Record<string, unknown[]>;
  garbage: unknown[];
}

function pools(game: HeadlessGame): Pools {
  const e = game.world.entities;
  const map = game.map;
  const reg = game.registry;
  const ids = (name: string): string[] => [...reg.table(name).ids()];
  const firstN = (xs: number[], n = 3): number[] => xs.slice(0, n);
  const dead = game.world.services.spawn.item(
    reg.table('items').index('raw_stone'),
    reg.table('materials').index('granite'),
    map.index(30, 40, Z),
    1,
    1,
  );
  (game.world.services.items as unknown as { destroy(id: number, reason: string): void }).destroy(
    dead,
    'test',
  );
  const jobs = game.world.readers
    .of<{ list(): { id: number }[] }>('11')
    .list()
    .map((j) => j.id);
  const real: number[] = [
    ...firstN(e.with(C.Labors), 4),
    ...firstN(e.with(C.Tame), 3),
    ...firstN(e.with(C.Hostile), 2),
    ...firstN(e.with(C.Item), 4),
    ...firstN(e.with(C.Container), 2),
    ...e.with(C.Building),
    ...e.with(C.Zone),
    ...e.with(C.Squad),
    ...firstN(e.with(C.Party), 2),
    ...firstN(e.with(C.Merchant), 2),
    ...firstN(jobs, 4),
    ...firstN(jobs.slice(-3), 3),
    ...firstN(
      e.with(C.Item).filter((id) => ((e.get(id, C.Item)?.flags ?? 0) & 64) !== 0),
      3,
    ),
  ];
  const badIds: unknown[] = [
    0,
    -1,
    1,
    2 ** 31 - 1,
    2 ** 32,
    16777216 + 999999,
    dead,
    NaN,
    Infinity,
    1.5,
    '5',
    null,
    undefined,
    {},
    [],
    true,
    'x',
  ];
  const t = (x: number, y: number, z: number): number => map.index(x, y, z);
  const goodTiles = [
    t(30, 30, Z),
    t(31, 30, Z),
    t(50, 50, Z),
    t(60, 70, Z),
    t(45, 8, Z),
    t(24, 70, Z),
    t(0, 0, Z),
    t(95, 95, Z),
    t(40, 40, Z - 1),
    t(40, 40, 5),
    t(40, 40, Z + 1),
    t(40, 40, 63),
    t(40, 40, 0),
  ];
  const badTiles: unknown[] = [
    -1,
    map.tileCount,
    map.tileCount + 5,
    1e12,
    NaN,
    Infinity,
    1.5,
    '7',
    null,
    undefined,
    {},
    [],
    true,
  ];
  const big: number[] = [];
  for (let k = 0; k < 60000; k += 1) big.push(t(k % 96, Math.floor(k / 96) % 96, Z));
  const tileLists: unknown[] = [
    [],
    [goodTiles[0]],
    goodTiles.slice(0, 4),
    [goodTiles[0], goodTiles[0], goodTiles[0]],
    [-1],
    [map.tileCount],
    [NaN],
    [1.5],
    ['a'],
    [null],
    [goodTiles[0], -1],
    [goodTiles[0], map.tileCount + 1],
    big,
    'tiles',
    7,
    null,
    undefined,
    {},
    { length: 3 },
    [[1, 2]],
    goodTiles.slice(8, 13),
    [t(40, 40, Z - 1), t(41, 40, Z - 1)],
  ];
  const numbers: unknown[] = [
    -1,
    0,
    1,
    2,
    3,
    4,
    5,
    9,
    10,
    23,
    24,
    63,
    64,
    95,
    96,
    100,
    200,
    201,
    999,
    1000,
    1e9,
    -1e9,
    NaN,
    Infinity,
    -Infinity,
    1.5,
    '3',
    null,
    undefined,
    true,
    {},
    [],
  ];
  const strings: unknown[] = [
    '',
    'x',
    '__proto__',
    'constructor',
    'toString',
    'hasOwnProperty',
    'a'.repeat(24),
    'a'.repeat(25),
    'a'.repeat(32),
    'a'.repeat(33),
    'a'.repeat(10000),
    ' ',
    '\n',
    '\u0000',
    '🙂'.repeat(20),
    0,
    1,
    null,
    undefined,
    {},
    [],
    true,
  ];
  const bools: unknown[] = [true, false, 0, 1, 'true', 'false', null, undefined, {}];
  const idPool = [...real, ...badIds];
  const bt = reg.table<{ id: string }>('buildings');
  const allB = e.with(C.Building);
  const ofType = (...names: string[]): number[] =>
    allB.filter((id) => names.includes(bt.byIndex(e.get(id, C.Building)?.type ?? -1)?.id ?? ''));
  const planned = allB.filter((id) => e.get(id, C.Building)?.state !== 'built');
  const front = (xs: number[]): number[] => [...xs, ...allB.filter((b) => !xs.includes(b))];
  const blds = front(planned);
  const idsFor: Record<string, number[]> = {
    zoneId: e.with(C.Zone),
    sourceZoneId: e.with(C.Zone),
    squadId: e.with(C.Squad),
    workshopId: [...e.with(C.Workshop), 0],
    buildingId: [...planned.slice(0, 2), ...ofType('door'), ...ofType('carpenter'), ...blds],
    sourceId: front(ofType('lever', 'pressure_plate')),
    targetId: front(ofType('door', 'cage_trap', 'stone_fall_trap', 'hatch')),
    plateId: front(ofType('pressure_plate')),
    cageBuildingId: front(ofType('cage_trap', 'cage_building')),
    coffinId: front(ofType('coffin')),
    trapId: front(ofType('stone_fall_trap', 'cage_trap')),
    leverId: front(ofType('lever')),
    depotId: front(ofType('trade_depot')),
    chainId: front(ofType('chain_post')),
    cageId: front(ofType('cage_trap', 'cage_building')),
    dwarfId: firstN(e.with(C.Labors), 5),
    leaderId: firstN(e.with(C.Labors), 5),
    animalId: firstN(e.with(C.Tame), 4),
    itemId: firstN(e.with(C.Item), 6),
    jobId: firstN(jobs, 8),
  };
  const recipes = ids('recipes');
  const orders: unknown[] = [
    { recipeId: 'make_bed', mode: 'once', remaining: 1, threshold: 0, priority: 5 },
    { recipeId: 'make_bed', mode: 'maintain', remaining: 0, threshold: 5, priority: 5 },
    { recipeId: 'make_bed', mode: 'once', remaining: 0, priority: 5 },
    { recipeId: 'make_bed', mode: 'once', remaining: 1000, priority: 5 },
    { recipeId: 'make_bed', mode: 'once', remaining: -1, priority: 5 },
    { recipeId: 'make_bed', mode: 'once', remaining: NaN, priority: 5 },
    { recipeId: 'make_bed', mode: 'once', remaining: 1.5, priority: 5 },
    { recipeId: 'make_bed', mode: 'once', remaining: 1, priority: 0 },
    { recipeId: 'make_bed', mode: 'once', remaining: 1, priority: 10 },
    { recipeId: 'make_bed', mode: 'once', remaining: 1, priority: NaN },
    { recipeId: 'make_bed', mode: 'maintain', remaining: 1, threshold: 1000, priority: 5 },
    { recipeId: 'make_bed', mode: 'maintain', remaining: 1, threshold: NaN, priority: 5 },
    { recipeId: 'make_bed', mode: 'forever', remaining: 1, priority: 5 },
    { recipeId: 'nope', mode: 'once', remaining: 1, priority: 5 },
    { recipeId: '__proto__', mode: 'once', remaining: 1, priority: 5 },
    {
      recipeId: 'forge_battle_axe',
      mode: 'once',
      remaining: 1,
      priority: 5,
      materialFilter: 'nope',
    },
    {
      recipeId: 'forge_battle_axe',
      mode: 'once',
      remaining: 1,
      priority: 5,
      materialFilter: 999999,
    },
    { recipeId: 'forge_battle_axe', mode: 'once', remaining: 1, priority: 5, materialFilter: {} },
    {
      recipeId: 'make_memorial_slab',
      mode: 'once',
      remaining: 1,
      priority: 5,
      memorialDwarfId: 12345,
    },
    { recipeId: 'make_bed', mode: 'once', remaining: 1, priority: 5, memorialDwarfId: 1 },
    { recipeId: pick(recipes), mode: 'once', remaining: 999, priority: 1 },
    {},
    null,
    undefined,
    'make_bed',
    5,
    [],
    { recipe: 1 },
    { recipeId: 1, mode: 1, remaining: '3', priority: '5' },
  ];
  const patches: unknown[] = [
    { priority: 3 },
    { priority: 0 },
    { priority: 10 },
    { priority: NaN },
    { remaining: 0 },
    { remaining: -5 },
    { remaining: 1e9 },
    { remaining: NaN },
    { mode: 'maintain' },
    { mode: 'x' },
    { threshold: 0 },
    { threshold: 1e9 },
    { recipeId: 'brew' },
    { recipe: 99999 },
    { materialFilter: 'x' },
    { materialFilter: null },
    {},
    null,
    undefined,
    5,
    'x',
    [],
    { __proto__: { priority: 3 } },
  ];
  const filters: unknown[] = [
    {
      categories: ['stone'],
      materialClasses: 'any',
      minQuality: 0,
      maxQuality: 5,
      allowRot: false,
    },
    { categories: [], materialClasses: 'any', minQuality: 0, maxQuality: 5, allowRot: false },
    { categories: ['nope'], materialClasses: 'any', minQuality: 0, maxQuality: 5, allowRot: false },
    {
      categories: ['stone'],
      materialClasses: ['nope'],
      minQuality: 0,
      maxQuality: 5,
      allowRot: false,
    },
    {
      categories: ['stone'],
      materialClasses: 'any',
      minQuality: 5,
      maxQuality: 0,
      allowRot: false,
    },
    {
      categories: ['stone'],
      materialClasses: 'any',
      minQuality: -1,
      maxQuality: 99,
      allowRot: false,
    },
    {
      categories: ['stone'],
      materialClasses: 'any',
      minQuality: NaN,
      maxQuality: NaN,
      allowRot: 'x',
    },
    { categories: 'stone' },
    { categories: [1, null, {}] },
    {},
    null,
    undefined,
    'all',
    'food',
    'none',
    5,
    [],
    { categories: ['food', 'food', 'food'] },
  ];
  const wants: unknown[] = [
    { barrel: 1, bag: 1, bin: 1 },
    { barrel: -1, bag: 0, bin: 0 },
    { barrel: 1e9, bag: 0, bin: 0 },
    { barrel: NaN, bag: NaN, bin: NaN },
    { barrel: 1.5 },
    { cloth: 5, thread: 5 },
    { cloth: -5, thread: 1e9 },
    { cloth: NaN },
    { nope: 1 },
    { __proto__: 1 },
    {},
    null,
    undefined,
    5,
    'x',
    [],
  ];
  const triggers: unknown[] = [
    { kind: 'creatures', minSize: 0, includeFortress: false },
    { kind: 'creatures', minSize: -1, includeFortress: true },
    { kind: 'creatures', minSize: NaN, includeFortress: 'x' },
    { kind: 'water', level: 1 },
    { kind: 'water', level: 0 },
    { kind: 'water', level: 8 },
    { kind: 'magma', level: 7 },
    { kind: 'magma', level: NaN },
    { kind: 'magma', level: 1.5 },
    { kind: 'x' },
    { kind: 'creatures' },
    {},
    null,
    undefined,
    'water',
    5,
    [],
  ];
  const equipment: unknown[] = [
    { weaponClass: 'any', armor: 'any', ranged: false },
    { weaponClass: 'axe', armor: 'metal', ranged: true },
    { weaponClass: 'nope', armor: 'nope', ranged: 'x' },
    { weaponClass: 5 },
    {},
    null,
    undefined,
    'any',
    5,
    [],
  ];
  const squadOrders: unknown[] = [
    { kind: 'station', tile: goodTiles[0] },
    { kind: 'station', tile: -1 },
    { kind: 'station', tile: map.tileCount },
    { kind: 'station', tile: NaN },
    { kind: 'station', tile: t(40, 40, 5) },
    { kind: 'station' },
    { kind: 'kill', targetId: e.with(C.Hostile)[0] ?? 0 },
    { kind: 'kill', targetId: e.with(C.Labors)[0] ?? 0 },
    { kind: 'kill', targetId: dead },
    { kind: 'kill', targetId: 0 },
    { kind: 'kill', targetId: e.with(C.Item)[0] ?? 0 },
    { kind: 'kill', targetId: e.with(C.Zone)[0] ?? 0 },
    { kind: 'kill' },
    { kind: 'patrol', tiles: goodTiles.slice(0, 3) },
    { kind: 'patrol', tiles: [] },
    { kind: 'patrol', tiles: [-1, NaN] },
    { kind: 'patrol', tiles: big },
    { kind: 'patrol' },
    { kind: 'follow', dwarfId: e.with(C.Labors)[0] ?? 0 },
    { kind: 'follow', dwarfId: dead },
    { kind: 'follow', dwarfId: e.with(C.Hostile)[0] ?? 0 },
    { kind: 'cancel' },
    { kind: 'nope' },
    {},
    null,
    undefined,
    'kill',
    5,
    [],
  ];
  const anItem = e.with(C.Item)[0] ?? 0;
  const merchantItem =
    e.with(C.Item).find((id) => ((e.get(id, C.Item)?.flags ?? 0) & 64) !== 0) ?? 0;
  const depotItems = e.with(C.Item).filter((id) => ((e.get(id, C.Item)?.flags ?? 0) & 32) !== 0);
  const lines: unknown[] = [
    [],
    [{ itemId: anItem, count: 1 }],
    [{ itemId: merchantItem, count: 1 }],
    [{ itemId: merchantItem, count: 0 }],
    [{ itemId: merchantItem, count: -1 }],
    [{ itemId: merchantItem, count: 1e9 }],
    [{ itemId: merchantItem, count: NaN }],
    [{ itemId: merchantItem, count: 1.5 }],
    [
      { itemId: merchantItem, count: 1 },
      { itemId: merchantItem, count: 1 },
    ],
    [{ itemId: depotItems[0] ?? 0, count: 1 }],
    [
      { itemId: depotItems[0] ?? 0, count: 1 },
      { itemId: depotItems[0] ?? 0, count: 1 },
    ],
    [{ itemId: dead, count: 1 }],
    [{ itemId: 0, count: 1 }],
    [{ itemId: e.with(C.Labors)[0] ?? 0, count: 1 }],
    [{ itemId: e.with(C.Merchant)[0] ?? 0, count: 1 }],
    [{}],
    [null],
    [5],
    'x',
    5,
    null,
    undefined,
    {},
  ];
  const entries: unknown[] = [
    [],
    [{ itemType: 'anvil', priority: 1 }],
    [{ category: 'metal', priority: 1 }],
    [{ typeId: 'anvil' }],
    [{ itemType: 'nope' }],
    [{}],
    [null],
    new Array(50).fill({ itemType: 'anvil', priority: 1 }),
    ['anvil'],
    [5],
    'x',
    5,
    null,
    undefined,
    {},
    [{ itemType: '__proto__' }],
  ];
  const values: unknown[] = [
    ...numbers.slice(0, 12),
    ...strings.slice(0, 8),
    true,
    false,
    {},
    [],
    null,
    undefined,
    e.with(C.Labors)[0] ?? 0,
    e.with(C.Squad)[0] ?? 0,
    dead,
    'any',
    'metal',
  ];
  const goodCount: Record<string, number> = {};
  const byField: Record<string, unknown[]> = {
    kind: [
      'dig',
      'channel',
      'ramp',
      'stairs_up',
      'stairs_down',
      'stairs_updown',
      'remove',
      'chop',
      'smooth',
      'engrave',
      'gather',
      'war',
      'hunting',
      'none',
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      10,
      11,
      12,
      99,
      -1,
      ...strings,
    ],
    mode: [
      'normal',
      'low',
      'high',
      'restricted',
      'open',
      'locked',
      'lock_on_alert',
      'pet_passable',
      'forbidden',
      'off',
      'train',
      'active',
      'armed',
      'disarmed',
      'safe',
      ...strings,
    ],
    level: ['calm', 'watchful', 'hearth', ...strings],
    title: ['none', 'thane', 'warden', 'broker', 'chief_medic', ...strings],
    labor: [...ids('labors'), 0, 1, 2, 99, -1, NaN, ...strings],
    name: [
      'Urist',
      'haul_refuse',
      'auto_butcher',
      'auto_collect_webs',
      ...Object.keys({}),
      ...strings,
    ],
    species: [
      ...ids('creatures').slice(0, 12),
      ...ids('plants').slice(0, 4),
      0,
      1,
      2,
      999,
      -1,
      NaN,
      ...strings,
    ],
    speciesId: [...ids('plants'), 0, 1, 2, 3, 999, -1, NaN, ...strings.slice(0, 6)],
    zoneType: ['stockpile', 'meeting_area', 'dump', ...ids('zoneTypes'), 0, 1, 99, ...strings],
    buildingType: [
      'wall',
      'floor',
      'door',
      'bed',
      'carpenter',
      'well',
      ...ids('buildings'),
      0,
      1,
      99,
      ...strings,
    ],
    civ: ['mountainhome', 'hillfolk', 'wildwood', 'gloam', ...strings],
    key: [
      'squad',
      'owner',
      'crop per season',
      'desired supplies',
      'priority',
      'crop_per_season',
      'desired_supplies',
      'name',
      'ownerId',
      'squadId',
      'allowPets',
      'target',
      'targets',
      'capacity',
      'pets',
      'species',
      'crops',
      'wants',
      'filter',
      'type',
      'tiles',
      'settings',
      ...strings,
    ],
    value: values,
    typeId: [...ids('items').slice(0, 10), 0, 1, 2, 9999, -1, NaN, ...strings.slice(0, 8)],
    materialChoice: [
      0,
      'granite',
      'pine',
      ...ids('materials').slice(0, 8),
      1,
      2,
      9999,
      -1,
      NaN,
      1.5,
      ...strings.slice(0, 6),
    ],
    on: bools,
    order: [...orders, ...squadOrders],
    patch: patches,
    filter: filters,
    wants,
    trigger: triggers,
    equipment,
    entries,
    give: lines,
    take: lines,
    tiles: tileLists,
    tile: [...goodTiles, ...badTiles],
    origin: [...goodTiles, ...badTiles],
    members: [
      [],
      e.with(C.Labors).slice(0, 2),
      e.with(C.Labors),
      [dead],
      [0],
      [-1],
      [NaN],
      [e.with(C.Hostile)[0] ?? 0],
      [e.with(C.Tame)[0] ?? 0],
      [e.with(C.Labors)[0] ?? 0, e.with(C.Labors)[0] ?? 0],
      new Array(40).fill(e.with(C.Labors)[0] ?? 0),
      'x',
      5,
      null,
      undefined,
      {},
      [e.with(C.Item)[0] ?? 0],
    ],
    itemIds: [
      [],
      [anItem],
      [anItem, anItem],
      [dead],
      [0],
      [-1, NaN],
      [merchantItem],
      depotItems.slice(0, 2),
      e.with(C.Item).slice(0, 200),
      [e.with(C.Labors)[0] ?? 0],
      [e.with(C.Building)[0] ?? 0],
      'x',
      5,
      null,
      undefined,
      {},
    ],
  };
  for (const [f, good] of Object.entries(idsFor)) {
    byField[f] = [...good, ...idPool];
    goodCount[f] = Math.max(1, good.length);
  }
  const goodNumbers: Record<string, unknown[]> = {
    priority: [5, 1, 9],
    cap: [10, 0, 100],
    n: [50, 20, 200],
    season: [0, 1, 2, 3],
    sleepStartHour: [20, 0, 23],
    orientation: [0, 1, 2, 3],
    width: [undefined],
    height: [undefined],
    x: [30, 31],
    y: [30, 31],
    zTop: [32],
    zBottom: [30, 31],
    index: [0, 1],
    from: [0, 1],
    to: [1, 0],
  };
  for (const [f, good] of Object.entries(goodNumbers)) {
    byField[f] = [...good, ...numbers];
    goodCount[f] = good.length;
  }
  goodCount['materialChoice'] = 3;
  goodCount['on'] = 2;
  goodCount['origin'] = 6;
  goodCount['tile'] = 6;
  goodCount['tiles'] = 4;
  goodCount['order'] = 2;
  goodCount['patch'] = 1;
  goodCount['filter'] = 2;
  goodCount['wants'] = 1;
  goodCount['trigger'] = 1;
  goodCount['equipment'] = 2;
  goodCount['members'] = 3;
  goodCount['itemIds'] = 2;
  goodCount['entries'] = 2;
  goodCount['civ'] = 3;
  goodCount['level'] = 3;
  goodCount['title'] = 5;
  return {
    ids: idPool,
    tiles: [...goodTiles, ...badTiles],
    tileLists,
    byField,
    goodCount,
    garbage: [...numbers, ...strings, ...bools, [], {}, [[]], [{}], () => 0],
  };
}

function poolFor(field: string, p: Pools): unknown[] {
  if (p.byField[field]) return p.byField[field] as unknown[];
  if (/Id$/.test(field)) return p.ids;
  return p.garbage;
}

function show(v: unknown): string {
  const s = JSON.stringify(v, (_k, x) =>
    typeof x === 'number' && !Number.isFinite(x)
      ? `#${String(x)}`
      : x === undefined
        ? '#undefined'
        : typeof x === 'function'
          ? '#fn'
          : Array.isArray(x) && x.length > 12
            ? `#array(${x.length})`
            : typeof x === 'string' && x.length > 40
              ? `#string(${x.length})`
              : x,
  );
  return s === undefined ? '#undefined' : s.length > 300 ? `${s.slice(0, 300)}…` : s;
}

export {
  worldsFor,
  validTarget,
  pools,
  FIELDS,
  OWN,
  poolFor,
  rnd,
  pick,
  show,
  N,
  previouslyUnaccepted,
};
