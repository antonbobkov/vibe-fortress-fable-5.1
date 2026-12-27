/**
 * T-1782: a season beside an open cavern with the way in at random, over all the pieces that lakes and rock cut its ground
 * into, and not at the largest as T-1762 measured. A measurement, not a gate. Runs as a `cases` suite of measure.yml.
 *
 *   T1782=season T1782_HALLS=new:<seed>:<folk>:<peril>,<save> T1782_ARMS=neither,late,squad,live T1782_N=2
 *   T1782=ways T1782_SEEDS=24     what lies in the hall's piece at 60 random ways in, on newly made maps
 *
 * `new:` a hall dug beside a random place of the cavern of a newly made map: a common room, two dormitories, `folk` dwarves,
 * and for every eight of them two soldiers in iron with a little training. A save is a hall somebody played; its peril is its own.
 * Arms: `none`: no way in. `neither`: no door, and nobody ever answers. `late`: no door, and the Hearth alert and the squads on
 * the landing after the first death. `squad`: a door and the squads behind it. `live`: a door, the squads at the foot of the
 * stair, and gatherers and woodcutters at work in the cavern. No raid, siege or beast comes, and nobody starves.
 * One JSON row a game goes to `out/t1782.jsonl`.
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { describe, it } from 'vitest';
import { loadGame } from '@app/game-save';
import { regionSpec, type HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { RngStream } from '@core/rng';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsSystem } from '@systems/buildings';
import { CAVERN_BANDS, cavernOver, type TerrainCore } from '@systems/terrain/api';
import { cavernGround } from '@systems/terrain/cavern-way';
import { layingTiles, spawnInitialCavernMonsters, type CavernMonsterInfo } from '@systems/threats/caverns';
import { TestWorld } from '../scenarios/test-world';
import { equip, makeSquad } from '../scenarios/wild-squad-arena';

const env = (key: string, or: string): string => process.env[key] ?? or;
const list = (key: string, or: string): string[] => env(key, or).split(',').filter((s) => s !== '');
const PART = env('T1782', '');
const N = Number(env('T1782_N', '1'));
const FROM = Number(env('T1782_FROM', '0'));
const DAYS = Number(env('T1782_DAYS', '28'));
const CAVERN = Number(env('T1782_CAVERN', '1'));
const LOW = (CAVERN_BANDS[CAVERN] as readonly [number, number])[0] - 1;
const HALL = LOW + Number(env('T1782_ABOVE', '8'));
const SPECIES = CAVERN === 1 ? 'cave_crawler' : 'blind_stalker';

type Threats = { rng: RngStream; peril: number; schedule: Map<string, { nextTick: number; pendingSpawnTick: number }>; pendingArrivals: unknown[]; monsterInfo: Map<EntityId, CavernMonsterInfo>; webs: Map<TileIndex, EntityId>; beasts: { nextTick: number } | null };
const write = (row: unknown): void => { mkdirSync('out', { recursive: true }); appendFileSync('out/t1782.jsonl', `${JSON.stringify(row)}\n`); };
const threatsOf = (g: HeadlessGame): Threats => g.world.scheduler.byId('18') as unknown as Threats;
const coreOf = (g: HeadlessGame): TerrainCore => (g.world.scheduler.byId('03') as unknown as { core: TerrainCore }).core;
function dice(seed: number): (n: number) => number {
  let r = (seed * 7919 + 17) % 2147483647;
  for (let k = 0; k < 9; k += 1) r = (r * 48271) % 2147483647;
  return (n) => { r = (r * 48271) % 2147483647; return r % n; };
}

interface Site { landing: TileIndex; door: TileIndex; mid: TileIndex; shaft: TileIndex; foot: TileIndex; tunnel: TileIndex[]; piece: number; pieces: Map<number, number> }

/** The ways out of the cavern's ground: tiles of rock at its level, each with the next tile on the way and the piece it leads to. */
function waysOut(g: HeadlessGame): { next: Map<TileIndex, TileIndex>; piece: Map<TileIndex, number>; ground: TileIndex[]; pieces: Map<number, number>; solid: (t: TileIndex) => boolean; dry: (t: TileIndex) => boolean } {
  const { map } = g.world;
  const { pathing } = g.world.readers;
  const pieces = new Map(cavernGround(map, pathing, CAVERN));
  const ground = layingTiles(map, pathing, CAVERN, SPECIES);
  const next = new Map<TileIndex, TileIndex>();
  const piece = new Map<TileIndex, number>(ground.map((t) => [t, pathing.labelOf(t, 'walker')]));
  const far = new Map<TileIndex, number>(ground.map((t) => [t, 0]));
  const solid = (t: TileIndex): boolean => map.validIndex(t) && map.kindAt(t) === TileKind.Wall;
  const dry = (t: TileIndex): boolean => [0, 1, -1, map.w, -map.w].every((d) => map.fluidLevelAt(t + d) === 0);
  for (const t of far.keys()) {
    const d = far.get(t) as number;
    if (d >= 8 || map.zOf(t) !== LOW) continue;
    for (const s of [1, -1, map.w, -map.w]) {
      const to = t + s;
      if (!solid(to) || !dry(to) || far.has(to) || map.xOf(to) < 2 || map.xOf(to) > map.w - 3) continue;
      far.set(to, d + 1); next.set(to, t); piece.set(to, piece.get(t) as number);
    }
  }
  return { next, piece, ground, pieces, solid, dry };
}

/** The sites of a hall that stands: a passage of it, two tiles into its wall, and a shaft down beside the cavern. One at random. */
function siteOf(g: HeadlessGame, hall: number, roll: (n: number) => number): Site | null {
  const { map } = g.world;
  const { pathing } = g.world.readers;
  const level = map.w * map.h;
  const { next, piece, pieces, solid, dry } = waysOut(g);
  const sites: Site[] = [];
  for (let t = (LOW + 6) * level; t < 40 * level; t += 1) {
    if (map.kindAt(t) !== TileKind.Floor || map.hasFlag(t, TileFlag.Outdoor) || pathing.labelOf(t, 'walker') !== hall) continue;
    for (const s of [1, -1, map.w, -map.w]) {
      const side = Math.abs(s) === 1 ? map.w : 1;
      const [door, mid, shaft] = [t + s, t + 2 * s, t + 3 * s] as [TileIndex, TileIndex, TileIndex];
      if (![door, mid, shaft, door + side, door - side, mid + side, mid - side].every(solid)) continue;
      const foot = shaft - (map.zOf(t) - LOW) * level;
      if (!next.has(foot)) continue;
      let ok = true;
      for (let c = foot; c <= shaft; c += level) if (!solid(c) || !dry(c)) ok = false;
      if (!ok) continue;
      const tunnel: TileIndex[] = [];
      for (let c = next.get(foot) as TileIndex; next.has(c); c = next.get(c) as TileIndex) tunnel.push(c);
      sites.push({ landing: t, door, mid, shaft, foot, tunnel, piece: piece.get(foot) as number, pieces });
    }
  }
  return sites.length === 0 ? null : sites[roll(sites.length)] as Site;
}

const open = (g: HeadlessGame, t: TileIndex, kind: TileKind): void => { g.map.setKind(t, kind, g.map.materialAt(t)); g.map.setFlag(t, TileFlag.Discovered, true); };

/** A newly made map, and a hall of `folk` dug beside a random place of its cavern. */
function newHall(seed: string, folk: number, peril: number, n: number): HeadlessGame | null {
  const geology = (['igneous', 'sedimentary', 'metamorphic'] as const)[dice(n + folk)(3)] as never;
  const w = new TestWorld({ seed: `${seed}-${n}`, world: 'local', embark: 'none', spec: regionSpec(`${seed}-${n}`, { wealth: 3, peril, geology }) });
  const { map } = w;
  const roll = dice(n * 31 + folk);
  const level = map.w * map.h;
  const { next, piece, ground, solid, dry } = waysOut(w.game);
  const RX = 13;
  const RY = 9;
  const boxes = (shaft: TileIndex): TileIndex | null => {
    // The common room east of the shaft: shaft, mid, door, then the room, with a dormitory north and south of it.
    const [x, y] = [map.xOf(shaft) + 3, map.yOf(shaft)];
    if (x + RX + 2 >= map.w || y - 14 < 2 || y + 14 >= map.h - 2) return null;
    for (let yy = y - 14; yy <= y + 14; yy += 1) for (let xx = x - 3; xx <= x + RX; xx += 1) if (!solid(map.index(xx, yy, HALL)) || !solid(map.index(xx, yy, HALL + 1))) return null;
    return map.index(x, y, HALL);
  };
  const feet = [...next.keys()].filter((f) => { for (let z = LOW; z <= HALL; z += 1) if (!solid(f + (z - LOW) * level) || !dry(f + (z - LOW) * level)) return false; return boxes(f + (HALL - LOW) * level) !== null; });
  if (feet.length === 0) return null;
  // At random over the ground: a tile of it, and a way out of its piece.
  let foot = -1;
  for (let k = 0; k < 200 && foot < 0; k += 1) {
    const want = piece.get(ground[roll(ground.length)] as TileIndex);
    const own = feet.filter((f) => piece.get(f) === want);
    if (own.length > 0) foot = own[roll(own.length)] as TileIndex;
  }
  if (foot < 0) return null;
  const at = boxes(foot + (HALL - LOW) * level) as TileIndex;
  const [x, y] = [map.xOf(at), map.yOf(at)];
  w.digRoom(x, y - 4, HALL, RX, RY);
  w.digRoom(x + 2, y - 13, HALL, RX - 3, 7);
  w.digRoom(x + 2, y + 7, HALL, RX - 3, 7);
  for (const d of [5, 6]) { w.carve(map.index(x + 6, y - d, HALL), TileKind.Floor); w.carve(map.index(x + 6, y + d, HALL), TileKind.Floor); }
  w.step(1);
  const rooms: TileIndex[] = [];
  for (let yy = y - 13; yy <= y + 13; yy += 1) for (let xx = x + 1; xx < x + RX; xx += 1) if (map.kindAt(map.index(xx, yy, HALL)) === TileKind.Floor) rooms.push(map.index(xx, yy, HALL));
  const dwarves: EntityId[] = [];
  const soldiers = Math.max(3, Math.floor(folk / 4));
  for (let k = 0; k < folk; k += 1) dwarves.push(w.spawnDwarf({ at: rooms[roll(rooms.length)] as TileIndex, ageYears: 40, ...(k < soldiers ? { skills: { sword: 2, shield: 1, dodge: 1 } } : {}) }));
  for (let k = 0; k < soldiers; k += 1) equip(w, dwarves[k] as EntityId, at, { weapon: ['short_sword', 'iron'], shield: ['shield', 'iron'], ...(k % 2 === 0 ? { body: ['mail_shirt', 'iron'] } : {}) });
  for (let k = 0; k < soldiers; k += 6) makeSquad(w, `squad ${k}`, dwarves.slice(k, Math.min(soldiers, k + 6)), false, at);
  w.step(1);
  return w.game;
}

async function played(hallName: string, arm: string, n: number): Promise<Record<string, unknown>> {
  const [kind, seed = '', folkSize = '12', perilText = '1'] = hallName.split(':');
  // A map with no room for the hall beside this cavern gives way to the next.
  const dug = (): HeadlessGame | null => { for (let k = 0; k < 10; k += 1) { const g = newHall(seed, Number(folkSize), Number(perilText), n + 100 * k); if (g !== null) return g; } return null; };
  const made = kind === 'new' ? dug() : (await loadGame(new Uint8Array(readFileSync(hallName)), { now: () => 0 })).game;
  if (made === null) return { hall: hallName, arm, n, failed: 'no place' };
  const game = made;
  const { world } = game;
  const { entities: ent, map } = world;
  const { pathing } = world.readers;
  const threats = threatsOf(game);
  const level = map.w * map.h;
  const roll = dice(n * 13 + 5);
  const at = (id: EntityId): TileIndex => { const p = ent.get(id, C.Position); return p === undefined ? -1 : map.index(p.x, p.y, p.z); };
  const walk = (id: EntityId): number => { const t = at(id); return t < 0 ? 0 : pathing.labelOf(t, 'walker'); };
  const folk = (): EntityId[] => ent.with(C.Labors).filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress');
  const quiet = (): void => {
    threats.pendingArrivals.length = 0;
    for (const e of threats.schedule.values()) { e.nextTick = Number.MAX_SAFE_INTEGER; e.pendingSpawnTick = 0; }
    if (threats.beasts) threats.beasts.nextTick = Number.MAX_SAFE_INTEGER;
  };
  quiet();
  for (let k = 0; k < n * 7; k += 1) threats.rng.int(0, 1000);
  game.step();
  const row: Record<string, unknown> = { hall: basename(hallName), arm, n, peril: threats.peril, dwarves: folk().length };
  const count = new Map<number, number>();
  for (const id of folk()) if (walk(id) !== 0) count.set(walk(id), (count.get(walk(id)) ?? 0) + 1);
  const hall = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  if (kind !== 'new') {
    // Its cavern's creatures as a new map has them, and no raid on the map.
    for (const [id, info] of [...threats.monsterInfo]) if (info.tier === CAVERN) { ent.destroy(id); threats.monsterInfo.delete(id); }
    for (const id of [...ent.with(C.Hostile)]) if (ent.get(id, C.Hostile)?.partyId !== 0) ent.destroy(id);
    const fresh = new Map<EntityId, CavernMonsterInfo>();
    spawnInitialCavernMonsters(world, game.registry, threats.rng, fresh, threats.webs, pathing);
    for (const [id, info] of fresh) if (info.tier === CAVERN && walk(id) !== hall) threats.monsterInfo.set(id, info); else ent.destroy(id);
  }
  const site = siteOf(game, hall, roll);
  if (site === null) return { ...row, failed: 'no site' };
  row['piece'] = [site.pieces.get(site.piece) ?? 0, [...site.pieces.values()].reduce((a, b) => a + b, 0), site.pieces.size];
  const squads = ent.with(C.Squad);
  const armed = squads.flatMap((q) => ent.get(q, C.Squad)?.members ?? []);
  row['soldiers'] = armed.length;
  const start = world.calendar.tick;
  const hour = (): number => Math.round(((world.calendar.tick - start) / TICKS_PER_HOUR) * 10) / 10;
  const order = (squadId: EntityId, tile: TileIndex): void => { world.applyCommand({ type: 'SetSquadStation', squadId, tile } as never); world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' } as never); };
  if (arm !== 'none') {
    for (let c = site.foot; c <= site.shaft; c += level) open(game, c, c === site.foot ? TileKind.StairsUp : c === site.shaft ? TileKind.StairsDown : TileKind.StairsUpDown);
    for (const t of [site.mid, site.door, ...site.tunnel]) open(game, t, TileKind.Floor);
    const joint = site.tunnel[site.tunnel.length - 1] ?? site.foot;
    game.step();
    if (arm === 'squad' || arm === 'live') {
      const oak = game.registry.table('materials').index('oak');
      const r = world.applyCommand({ type: 'PlaceBuilding', buildingType: 'door', origin: site.door, orientation: 0, materialChoice: oak } as never);
      if (!r.ok) return { ...row, failed: `door ${String(r.reason)}` };
      const buildings = world.scheduler.byId('14') as BuildingsSystem;
      buildings.completeNow(buildings.lastPlacedBuilding, oak, 0);
    }
    for (const squadId of squads) {
      if (arm === 'neither') world.applyCommand({ type: 'DisbandSquad', squadId } as never);
      else if (arm === 'late') world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'off' } as never);
      else order(squadId, arm === 'live' ? joint : site.landing);
    }
    if (coreOf(game).cavernBreached[CAVERN - 1] === true) world.emit({ type: 'CavernBreached', cavern: CAVERN, tile: joint, open: true });
    else coreOf(game).checkBreach(joint);
    if (arm === 'live') {
      const green: TileIndex[] = [];
      const wood: TileIndex[] = [];
      for (let t = (LOW - 1) * level; t < (LOW + 6) * level; t += 1) {
        if (Math.max(Math.abs(map.xOf(t) - map.xOf(joint)), Math.abs(map.yOf(t) - map.yOf(joint))) > 30 || cavernOver(map, t) !== CAVERN) continue;
        if (map.kindAt(t) === TileKind.Shrub) green.push(t);
        if (map.kindAt(t) === TileKind.Tree) wood.push(t);
        map.setFlag(t, TileFlag.Discovered, true);
      }
      if (green.length > 0) world.applyCommand({ type: 'Designate', kind: 'gather', tiles: green } as never);
      if (wood.length > 0) world.applyCommand({ type: 'Designate', kind: 'chop', tiles: wood } as never);
    }
  }
  const first = folk();
  const foe = (id: number): boolean => threats.monsterInfo.get(id)?.tier === CAVERN || foes.has(id);
  const foes = new Set<EntityId>();
  const killer = new Map<EntityId, string>();
  const deaths: string[] = [];
  const met = new Map<EntityId, number>();
  const came = new Map<EntityId, number>();
  const woke: number[] = [];
  let slain = 0;
  let work = 0;
  let turned = -1;
  let out = false;
  world.onEvents((events) => {
    for (const e of events) {
      const [a, d, id] = [Number(e['attackerId']), Number(e['defenderId']), Number(e['id'])];
      if (e.type === 'MonsterSpawned') woke.push(hour());
      if (e.type === 'AttackResolved' && (foe(a) || foe(d))) {
        const beast = foe(a) ? a : d;
        if (first.includes(foe(a) ? d : a) && !met.has(beast)) met.set(beast, hour());
        if (foe(a) && e['outcome'] === 'hit') killer.set(d, threats.monsterInfo.get(a)?.species ?? 'beast');
      }
      if (e.type === 'CreatureDied' && first.includes(id)) {
        deaths.push(`${Math.floor(hour() / 24)}:${String(e['cause'])}${killer.has(id) ? `<${killer.get(id)}` : ''}${armed.includes(id) ? '*' : ''}`);
        if (killer.has(id) && turned < 0) turned = hour();
      } else if (e.type === 'CreatureDied' && foe(id)) slain += 1;
      if (e.type === 'JobCompleted' && Number(e['target'] ?? -1) >= 0 && cavernOver(map, Number(e['target'])) === CAVERN) work += 1;
    }
  });
  const dwarves10 = world.scheduler.byId('10') as unknown as { setNeed(id: number, need: string, value: number): void };
  let reach = 0;
  let looks = 0;
  while (hour() < DAYS * 24 && folk().length > 0) {
    for (let t = 0; t < 10; t += 1) game.step();
    quiet();
    for (const [id, i] of threats.monsterInfo) if (i.tier === CAVERN) foes.add(id);
    for (const id of folk()) for (const need of ['hunger', 'thirst']) dwarves10.setNeed(id, need, 0);
    if (arm === 'late' && turned >= 0 && !out) {
      out = true;
      world.applyCommand({ type: 'SetAlert', level: 'hearth' });
      for (const squadId of squads) order(squadId, site.landing);
    }
    looks += 1;
    let can = false;
    for (const [id, info] of threats.monsterInfo) {
      if (info.tier !== CAVERN || !ent.alive(id)) continue;
      const t = at(id);
      if (t < 0) continue;
      if (pathing.labelOf(t, 'walker') === pathing.labelOf(site.landing, 'walker')) can = true;
      if (map.zOf(t) > LOW + 1 && cavernOver(map, t) === 0 && !came.has(id)) came.set(id, hour());
    }
    if (can) reach += 1;
  }
  const visits = new Map<EntityId, number>([...came, ...met].sort((a, b) => a[1] - b[1]).reverse());
  return { ...row, turned, visits: visits.size, firstVisit: visits.size === 0 ? null : Math.min(...visits.values()), came: came.size, days: [...visits.values()].map((h) => Math.floor(h / 24)).join(' '),
    woke: woke.join(' '), canReach: Math.round((100 * reach) / Math.max(1, looks)), slain, work, byFoe: deaths.filter((d) => d.includes('<')).length, deaths: deaths.join(' '), living: folk().length };
}

/** At 60 random ways in on each map: whether one can reach the hall after the breach, and how far off it lies. */
function ways(k: number): void {
  const geology = (['igneous', 'sedimentary', 'metamorphic'] as const)[k % 3] as never;
  for (const cavern of [1, 2, 3]) {
    const w = new TestWorld({ seed: `ways-${k}`, world: 'local', embark: 'none', spec: regionSpec(`ways-${k}`, { wealth: 3, peril: 1, geology }) });
    const { map } = w;
    const { pathing } = w.readers;
    const roll = dice(k * 7 + cavern);
    const species = cavern === 1 ? ['cave_crawler'] : ['blind_stalker', 'troll'];
    const ground = layingTiles(map, pathing, cavern, species[0] as string);
    const pieces = cavernGround(map, pathing, cavern);
    let homes = 0;
    let some = 0;
    let all = 0;
    const near: number[] = [];
    const span: number[] = [];
    const threats = threatsOf(w.game);
    const start = [...threats.monsterInfo].map(([id, info]) => ({ id, info, bed: info.lairTile }));
    const dwarf = w.spawnDwarf({ at: ground[0] as TileIndex });
    for (let g = 0; g < 60; g += 1) {
      const way = ground[roll(ground.length)] as TileIndex;
      const label = pathing.labelOf(way, 'walker');
      if ((pieces.get(label) ?? 0) < 60) continue;
      homes += 1;
      for (const m of start) { if (m.info.tier !== cavern) continue; w.movement.teleport(m.id, m.bed); w.game.world.services.combat?.setTarget(m.id, 0); m.info.lairTile = m.bed; const H = w.game.world.entities.get(m.id, C.Hostile); if (H) { H.behaviorState = 'asleep'; delete H.wakesAt; if (m.info.species !== 'magma_wyrm') delete H.wakesNear; } }
      for (const [id] of [...threats.monsterInfo]) if (!start.some((m) => m.id === id)) { w.game.world.entities.destroy(id); threats.monsterInfo.delete(id); }
      // The dwarf stands in the piece, out of sight of every bed: one beside it would be up before the breach is told.
      const free = ground.find((t) => pathing.labelOf(t, 'walker') === label && start.every((m) => Math.max(Math.abs(map.xOf(t) - map.xOf(m.bed)), Math.abs(map.yOf(t) - map.yOf(m.bed))) > 15));
      if (free === undefined) { homes -= 1; continue; }
      w.movement.teleport(dwarf, free);
      const apart = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - map.xOf(way)), Math.abs(map.yOf(t) - map.yOf(way)));
      span.push(Math.max(...ground.filter((t) => pathing.labelOf(t, 'walker') === label).map(apart)));
      w.game.world.emit({ type: 'CavernBreached', cavern, tile: way, open: true });
      w.step(1);
      const here = [...threats.monsterInfo].filter(([id, i]) => i.tier === cavern && i.species !== 'giant_cave_spider' && w.game.world.entities.alive(id) && pathing.labelOf(i.lairTile, 'walker') === label);
      if (here.length > 0) { some += 1; near.push(Math.min(...here.map(([, i]) => apart(i.lairTile)))); }
      if (species.every((s) => here.some(([, i]) => i.species === s))) all += 1;
    }
    const sorted = (a: number[]): number[] => a.slice().sort((p, q) => p - q);
    const q = (a: number[], f: number): number | undefined => sorted(a)[Math.floor((a.length - 1) * f)];
    write({ ways: k, cavern, pieces: sorted([...pieces.values()]).reverse(), homes, some, all, nearest: [0, 0.1, 0.25, 0.5, 0.9].map((f) => q(near, f)), span: [0, 0.1, 0.25, 0.5, 0.9].map((f) => q(span, f)) });
  }
}

describe('T-1782', () => {
  it.skipIf(PART !== 'season')('plays a season beside an open cavern', async () => {
    for (const hall of list('T1782_HALLS', 'new:t1782:25:1')) for (const arm of list('T1782_ARMS', 'neither,late,squad,live')) for (let n = FROM; n < FROM + N; n += 1) {
      const t0 = Date.now();
      let row: Record<string, unknown>;
      try { row = await played(hall, arm, n); } catch (error) { row = { hall, arm, n, failed: String((error as Error).stack).slice(0, 500) }; }
      write({ ...row, cavern: CAVERN, s: Math.round((Date.now() - t0) / 1000) });
    }
  }, 18_000_000);
  it.skipIf(PART !== 'ways')('counts the ways in', () => { for (let k = 0; k < Number(env('T1782_SEEDS', '8')); k += 1) ways(k); }, 18_000_000);
});
