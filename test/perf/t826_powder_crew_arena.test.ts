/**
 * T-826: the powder crew arena (18 § Siege breakers, the powder crew). A peril-4 raid's core (a
 * captain, three archers and six warriors, gear tier 3) with a blaster and its porter (one keg; a
 * siege's porter two, a great charge) comes from the north edge of the flat test map to a hearth in
 * a yard dug into a block of granite five tiles thick, over granite. Its gatehouse is a corridor one
 * wide through the north side, three deep, its iron gate locked at the inner end; no rock in the
 * block is thin enough for a charge, so the gate is the crew's face, and it packs from the corridor's
 * last tile. A civilian stands at the hearth.
 *
 * - `none`: the locked gate alone.
 * - `marks`: two Skilled marksdwarves with crossbows and iron bolts in helms and mail shirts in a
 *   gallery cut into the rock east of the corridor's last three tiles, behind arrow slits
 *   (fortifications) across a ditch one tile wide from it: the gate's fortifications, which see where
 *   the crew must stand. They shoot breakers first (16 § Targeting).
 * - `siege+marks`: as `marks`, the crew a siege's, with two kegs: a great charge, packed a day and a half.
 * - `marks+fire`: as `marks`, with fire bolts (`fire_tipped`): a hit on the porter sets off the keg it
 *   carries where it stands (T-840).
 * - `moat`: the corridor's last tile, before the gate, is a channel: the crew has nowhere to stand.
 * - `wet`: a puddle (water at level 1, kept so) in the yard inside the gate, beside the face: the charge drowns.
 * - `moat+bridge` (T-870): as `moat`, the gate a raised granite drawbridge of one by two tiles hinged
 *   on the gate's tile, spanning the channel, in place of the door: the crew packs against the span's
 *   outer tile from the corridor; the blast takes the bridge, and its floor reaches round the channel.
 * - `moat2+bridge` (T-870): the corridor's last two tiles a channel, the bridge one by three: the blast
 *   takes the bridge and the channel's first tile's sides, and the gate holds.
 *
 * A wall tile here blocks by its kind alone, so a tile a blast left floor is ground.
 *
 * The crew's misfire roll is by the blaster's id, so each trial first makes `seed` empty entities.
 * A measurement, not a gate: it runs only with `T826_ARENA=1` and writes one JSON row a trial to
 * `T826_OUT` (default `.vite/t826-powder-arena.jsonl`). `T826_N` trials a variant (default 24, seeds
 * 0 to N-1); `T826_KINDS` the variants (default all of the above).
 *
 *   T826_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t826_powder_crew_arena.test.ts
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { BREAKER_HOLD_DAYS, LOITER_DAYS_SIEGE } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../scenarios/test-world';
import { equip, makeSquad, standing } from '../scenarios/wild-squad-arena';

const RUN = process.env['T826_ARENA'] === '1';
const OUT = process.env['T826_OUT'] ?? '.vite/t826-powder-arena.jsonl';
const N = Number(process.env['T826_N'] ?? 24);
const KINDS = (process.env['T826_KINDS'] ?? 'none,marks,siege+marks,marks+fire,moat,wet,moat+bridge,moat2+bridge').split(',');
const Z = FLAT_TEST_SURFACE_Z;
/** The longest a siege stays: its loiter and the most breaker work may add, with a day to spare. */
const STAY = (LOITER_DAYS_SIEGE + BREAKER_HOLD_DAYS + 1) * TICKS_PER_DAY;
/** The gate, and the corridor's last tile before it, where the crew stands. */
const GATE = { x: 24, y: 24 };

interface Trial {
  kind: string; seed: number; fireBlasts: number; packStart: number | null; lit: number | null; blown: number | null; misfired: number | null;
  slab: boolean | null; caught: number | null; drowned: number | null; face: string | null; gateOpen: boolean;
  blaster: string; porter: string; packerHits: number; kegLoot: number; raidersDead: number; marksDead: number;
  civilianDead: boolean; outcome: string; ticks: number;
}

function set(w: TestWorld, t: TileIndex, kind: TileKind, material?: string): void {
  w.carve(t, kind, material === undefined ? undefined : w.game.registry.table('materials').index(material));
  w.setBuildingBlock(t, kind === TileKind.Fortification);
}

function trial(kind: string, seed: number): Trial {
  const w = new TestWorld({ world: 'flat-test', seed: `t826-arena-${kind}-${seed}`, embark: 'none', surfaceWildlife: 'none' });
  const entities = w.game.world.entities;
  for (let k = 0; k < seed; k++) entities.create('party');
  for (let z = Z - 2; z <= Z - 1; z++) for (let y = 10; y <= 46; y++) for (let x = 8; x <= 40; x++) set(w, w.index(x, y, z), w.map.kindAt(w.index(x, y, z)), 'granite');
  // A block of granite from (14, 20) to (34, 40), the yard dug out from (19, 25) to (29, 35).
  for (let x = 14; x <= 34; x++) for (let y = 20; y <= 40; y++) {
    const yard = x >= 19 && x <= 29 && y >= 25 && y <= 35;
    const corridor = x === GATE.x && y >= 20 && y < GATE.y;
    if (!yard && !corridor) set(w, w.index(x, y, Z), TileKind.Wall, 'granite');
  }
  w.build('hearth', w.index(24, 30, Z), 'granite');
  set(w, w.index(GATE.x, GATE.y, Z), TileKind.Floor, 'granite');
  const bridged = kind.endsWith('+bridge');
  if (!bridged) {
    const door = w.build('door', w.index(GATE.x, GATE.y, Z), 'iron');
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
  }
  const channel = kind === 'moat' || kind === 'moat+bridge' ? 1 : kind === 'moat2+bridge' ? 2 : 0;
  for (let k = 1; k <= channel; k++) set(w, w.index(GATE.x, GATE.y - k, Z), TileKind.Open);
  if (bridged) {
    // T-870: a raised drawbridge hinged on the gate's tile, its span over the channel.
    const r = w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'drawbridge', origin: w.index(GATE.x, GATE.y - channel, Z), orientation: 3, materialChoice: 'granite', width: channel + 1, height: 1 } as never);
    if (!r.ok) throw new Error(`drawbridge: ${String(r.reason)}`);
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    const bridge = system.lastPlacedBuilding;
    system.completeNow(bridge, w.game.registry.table('materials').index('granite'), 0);
    system.pendingToggles.push({ id: bridge, on: true, atTick: w.tick });
    w.until(() => w.readers.of<BuildingsReader>('14').mechanismState(bridge) === 'raised', 200);
  }
  // A puddle inside the gate, kept wet (level 1 spreads nowhere): a source floods the corridor and drowns the raid.
  const wet = (): void => { if (kind === 'wet') w.setFluid(w.index(GATE.x, GATE.y + 1, Z), 1, 'water'); };
  wet();
  const civilian = w.spawnDwarf({ at: w.index(24, 31, Z) });
  const marks: EntityId[] = [];
  if (kind.includes('marks')) {
    // A gallery east of the corridor's last three tiles: a ditch one tile wide (x 25), slits (x 26),
    // and the marksdwarves' room behind them (x 27 and 28), closed in the rock.
    for (let y = GATE.y - 3; y < GATE.y; y++) {
      set(w, w.index(GATE.x + 1, y, Z), TileKind.Open);
      set(w, w.index(GATE.x + 2, y, Z), TileKind.Fortification, 'granite');
      for (const dx of [3, 4]) set(w, w.index(GATE.x + dx, y, Z), TileKind.Floor, 'granite');
    }
    for (const y of [GATE.y - 1, GATE.y - 2]) {
      const at = w.index(GATE.x + 3, y, Z);
      const id = w.spawnDwarf({ at, skills: { crossbow: 8, dodge: 8, armor_use: 8 } });
      marks.push(id);
      makeSquad(w, `Bolts ${y}`, [id], true, at);
    }
  }
  w.step(1);
  for (const id of marks) {
    const p = entities.get(id, C.Position)!;
    const tile = w.index(p.x, p.y, p.z);
    equip(w, id, tile, { weapon: ['crossbow', 'oak'], head: ['helm', 'iron'], body: ['mail_shirt', 'iron'] });
    const quiver = w.spawnItem('bolt', 'iron', tile, 40, 1);
    // T-840: fire bolts (`fire_tipped`): a hit on the porter sets its keg off where it stands.
    if (kind.includes('fire')) {
      const it = entities.get(quiver, C.Item)!;
      entities.add(quiver, C.Item, { ...it, enchant: { id: w.game.registry.table('enchants').index('fire_tipped'), tier: 1 } });
    }
    w.items.attachToCarrier(quiver, id);
    w.items.setOwner(quiver, id);
    entities.add(id, C.Equipment, { ...entities.get(id, C.Equipment)!, quiver });
  }
  w.step(1);
  const purpose = kind.startsWith('siege') ? 'siege' : 'raid';
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose, members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 10, morale: 100, breakers: ['powder'],
  });
  const rng = w.game.world.rngFor('18');
  const roster: [string, string][] = [['gloam_captain', 'captain'], ...Array.from({ length: 3 }, (): [string, string] => ['gloam_archer', 'archers']),
    ...Array.from({ length: 6 }, (): [string, string] => ['gloam_warrior', 'warriors']), ['gloam_blaster', 'blaster'], ['gloam_warrior', 'porter']];
  const raiders: EntityId[] = [];
  let blaster = 0;
  let porter = 0;
  roster.forEach(([species, role], i) => {
    const id = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, species, role, w.index(8 + i * 2, 0, Z), role === 'captain' ? 4 : 3, role === 'captain');
    if (role === 'blaster') blaster = id;
    else if (role === 'porter') porter = id;
    raiders.push(id);
  });
  let packerHits = 0;
  const unsub = w.game.world.onEvents((events: readonly GameEvent[]) => {
    for (const e of events) {
      if (process.env['T826_TRACE'] === '1' && (e.type === 'ProjectileFired' || e.type === 'AttackResolved' || e.type === 'CreatureDied' || e.type.startsWith('Powder') || e.type === 'Blasted')) {
        console.log(`t826 ${w.tick - start} ${e.type} ${JSON.stringify(e).slice(0, 200)}`);
      }
      if (e.type !== 'AttackResolved' || e['outcome'] !== 'hit') continue;
      const plan = entities.get(partyId, C.Party)?.breach?.['powder'];
      if (plan?.working === true && Number(e['defenderId']) === plan.packerId) packerHits += 1;
    }
  });
  const start = w.tick;
  const seen: Record<string, number> = {};
  const mark = (type: string): void => { if (seen[type] === undefined && w.events(type as never).length > 0) seen[type] = w.tick - start; };
  while (w.tick - start < STAY) {
    w.step(10);
    wet();
    for (const type of ['PowderPacking', 'PowderFuseLit', 'PowderBlown', 'PowderMisfired', 'PowderDrowned']) mark(type);
    const P = entities.get(partyId, C.Party);
    if (P === undefined || P.state === 'gone') break;
    if (seen['PowderBlown'] !== undefined && w.tick - start - seen['PowderBlown'] > TICKS_PER_DAY) break;
  }
  unsub();
  const P = entities.get(partyId, C.Party);
  const deaths = w.events('CreatureDied');
  const died = new Set(deaths.map((e) => Number(e['id'])));
  const fate = (id: EntityId): string => died.has(id) ? 'dead' : !entities.alive(id) || entities.get(id, C.Position) === undefined ? 'gone'
    : entities.get(id, C.Hostile)?.nerveLost === true ? 'ran' : entities.get(id, C.Body)?.conscious === false ? 'down' : 'standing';
  const keg = w.game.registry.table('items').index('powder_keg');
  const kegLoot = entities.with(C.Item).filter((id) => {
    const it = entities.get(id, C.Item);
    if (it?.type !== keg) return false;
    const carrier = it.carriedBy;
    return carrier === 0 || entities.get(carrier, C.Hostile) === undefined;
  }).length;
  const misfired = w.events('PowderMisfired')[0];
  const packing = w.events('PowderPacking')[0];
  return {
    kind, seed, fireBlasts: w.events('Blasted').filter((e) => e['cause'] === 'fire').length, packStart: seen['PowderPacking'] ?? null, lit: seen['PowderFuseLit'] ?? null, blown: seen['PowderBlown'] ?? null,
    misfired: seen['PowderMisfired'] ?? null, slab: misfired === undefined ? null : misfired['slab'] === true,
    caught: misfired === undefined ? null : Number(misfired['caught']), drowned: seen['PowderDrowned'] ?? null,
    face: packing === undefined ? null : `${String(packing['kind'])}:${String(packing['material'])}`,
    gateOpen: w.readers.pathing.reachable(w.index(24, 15, Z), w.index(22, 32, Z), 'walker'),
    blaster: fate(blaster), porter: fate(porter), packerHits, kegLoot,
    raidersDead: raiders.filter((id) => died.has(id)).length, marksDead: marks.filter((id) => !standing(w, id)).length,
    civilianDead: !standing(w, civilian), outcome: P?.state ?? 'gone', ticks: w.tick - start,
  };
}

describe.skipIf(!RUN)('T-826 the powder crew against archers on a fortification, a moat and a wet face', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const kind of KINDS) {
      for (let i = 0; i < N; i += 1) {
        const t0 = Date.now();
        appendFileSync(OUT, JSON.stringify({ ...trial(kind, i), ms: Date.now() - t0 }) + '\n');
      }
    }
  }, 14_400_000);
});
