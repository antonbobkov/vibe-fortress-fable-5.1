/**
 * T-1495: the restless dead who stand where they rose (18 § Party composition, The dead who rise): how
 * many of a night's dead reach the hall in the first autumn, as it is and in variants, and what each
 * costs in dwarves, on Old Battlefield sites.
 *
 * Each site is the `old_battlefield` region nearest the centre of a standard world, with the default
 * embark and seven dwarves. The start is a plain one: from the first day a stair by the wagon leads four
 * levels down to a hall and a dormitory with a bed for everyone, with no door, no squad and no alert;
 * the hall is stocked with food and drink each week, and each week some trees near the wagon are marked
 * for felling and some rock for digging, so the dwarves have work out of doors and in. It plays from
 * day 1 to autumn's last dawn (`T1495_DAYS`, 85), with migrants and animals as they come. No party comes:
 * with no door and no squad an ambush kills everyone in the first autumn, dead or no dead (`T1495_PARTIES=1`
 * lets them come). A death is laid to the last that hit the dwarf. A site with no ground for the hall is passed over.
 *
 * Variants (`T1495_VARIANTS`):
 *  - `asis`: the game as it is;
 *  - `none`: no dead rise (the trait is taken from 18 on the first day);
 *  - `walk`: a restless dead with nobody to fight walks to the nearest dwarf, as the revenant does (`prowl`);
 *  - `careful`: as it is, for a careful start: a closed door between the stair and the hall, which a dwarf
 *    goes through and the dead do not, and two of the party with axe 2 on duty behind it, each with an iron
 *    axe and helm and a wooden shield. `careful-none`: that with no dead; `careful-old`: that with walks as
 *    before T-1503; `careful-in`: and everyone called in (the hearth alert) from 18:00 to 7:00 in autumn;
 *    `careful-letgo`: a restless dead lets go of a quarry out of its sight, or more than `LEASH` tiles from
 *    where it rose, and stands.
 *
 * `T1495_STAND=1`; `T1495_SITES=0,1,2` the sites; `T1495_OUT` the JSON lines. Not part of `npm test`.
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1495_standing_dead_probe.test.ts -f perf_env="T1495_STAND=1 T1495_SITES=0,1"
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR, WORLD_SIZE_STANDARD } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { localMapSpec } from '@systems/embark/spec';
import { prowl, type RevenantState } from '@systems/threats/revenant';
import { generate } from '@systems/worldgen';
import { equip, makeSquad } from '../scenarios/wild-squad-arena';
import { TestWorld } from '../scenarios/test-world';

const SITES = (process.env['T1495_SITES'] ?? '0').split(',').map(Number);
const VARIANTS = (process.env['T1495_VARIANTS'] ?? 'asis,none,walk').split(',');
const DAYS = Number(process.env['T1495_DAYS'] ?? 85);
const OUT = process.env['T1495_OUT'] ?? 'out/t1495-standing-dead.jsonl';
const PARTIES = process.env['T1495_PARTIES'] === '1';
const DEPTH = 4;
/** `-letgo`: a quarry this far from where the dead rose is let go. */
const LEASH = 14;
/** A dead within this of the stair's head, or below ground, has come to the hall. */
const AT_HALL = 2;

interface Site { seed: string; region: number; biome: string; peril: number; spec: ReturnType<typeof localMapSpec> }

function siteOf(n: number): Site {
  const registry = contentRegistry();
  for (let k = 0; ; k += 1) {
    const seed = `t1495-dead-${n}${k === 0 ? '' : `-${k}`}`;
    const world = generate(seed, WORLD_SIZE_STANDARD, registry);
    const mid = world.size / 2;
    const far = (id: number): number => Math.max(Math.abs((id % world.size) - mid), Math.abs(Math.floor(id / world.size) - mid));
    const region = world.regions.filter((r) => r.traits.includes('old_battlefield')).sort((a, b) => far(a.id) - far(b.id) || a.id - b.id)[0];
    if (region !== undefined) return { seed, region: region.id, biome: region.biome, peril: region.peril, spec: localMapSpec(world, region.id, registry) };
  }
}

interface Hall { stair: TileIndex; x: number; y: number; z: number; floor: number; beds: TileIndex[]; pile: TileIndex }

/** The stair by the wagon, the hall of 7 × 5 at its foot and the dormitory of 7 × 5 beyond it. */
function layHall(w: TestWorld, careful: boolean): Hall | null {
  const wagon = w.game.arrival!.wagon;
  const map = w.map;
  for (let r = 3; r < 20; r += 1) {
    for (let y = wagon.y - r; y <= wagon.y + r; y += 1) for (let x = wagon.x - r; x <= wagon.x + r; x += 1) {
      if (Math.max(Math.abs(x - wagon.x), Math.abs(y - wagon.y)) !== r || x < 4 || y < 4 || x > map.w - 20 || y > map.h - 5) continue;
      const z = map.columnSurfaceZ(x, y);
      if (Math.abs(z - wagon.z) > 1 || map.kindAt(w.index(x, y, z)) !== TileKind.Floor || map.fluidLevelAt(w.index(x, y, z)) > 0) continue;
      let rock = true;
      for (let d = 1; d <= DEPTH + 1 && rock; d += 1) for (let dy = -3; dy <= 3 && rock; dy += 1) for (let dx = -1; dx <= 16; dx += 1) {
        const t = w.index(x + dx, y + dy, z - d);
        if (map.kindAt(t) !== TileKind.Wall || map.columnSurfaceZ(x + dx, y + dy) <= z - DEPTH + 1) { rock = false; break; }
      }
      if (!rock) continue;
      const floor = z - DEPTH;
      // A careful start's stair comes down before a door; the hall begins behind it.
      if (careful) { w.digRoom(x, y, floor, 2, 1); w.digRoom(x + 2, y - 2, floor, 5, 5); } else w.digRoom(x, y - 2, floor, 7, 5);
      w.digRoom(x + 7, y, floor, 1, 1);
      w.digRoom(x + 8, y - 2, floor, 7, 5);
      w.carve(w.index(x, y, z), TileKind.StairsDown);
      for (let d = 1; d < DEPTH; d += 1) w.carve(w.index(x, y, z - d), TileKind.StairsUpDown);
      w.carve(w.index(x, y, floor), TileKind.StairsUp);
      for (let d = 0; d <= DEPTH; d += 1) w.discover(w.index(x, y, z - d));
      for (let dy = -3; dy <= 3; dy += 1) for (let dx = -1; dx <= 15; dx += 1) w.discover(w.index(x + dx, y + dy, floor));
      const beds: TileIndex[] = [];
      for (const dy of [-2, -1, 1, 2]) for (let dx = 8; dx < 15; dx += 1) beds.push(w.index(x + dx, y + dy, floor));
      return { stair: w.index(x, y, z), x, y, z, floor, beds, pile: w.index(x + 5, y + 2, floor) };
    }
  }
  return null;
}

interface DeadRecord {
  night: number; rose: TileIndex; toHall: number; toDwarf: number;
  /** Tiles it ever stood from where it rose; the nearest it came to the stair's head. */
  went: number; nearest: number; reached: boolean;
  /** Went for somebody later than its first hour (each is handed a target as it stands up). */
  target: boolean; hits: number; end: string; since: number;
}

interface Row {
  site: string; region: number; biome: string; peril: number; variant: string;
  popAutumn: number; popEnd: number; nights: number; dead: number;
  /** Of the dead: with a dwarf within 14 tiles where they rose; ever after somebody; gone 3 tiles or more; come to the hall; landed a blow. */
  near: number; targeted: number; walked: number; reached: number; struck: number; felled: number;
  hits: number; deathsAutumn: number; deathsByDead: number; deathsByRevenant: number; deathsOther: Record<string, number>; deathsBefore: number;
  revenantReached: boolean | null; meanToHall: number; minutes: number;
}

function play(site: Site, variant: string): Row | null {
  const w = new TestWorld({ seed: site.seed, world: 'local', spec: site.spec, embark: 'default' });
  const ent = w.game.world.entities;
  const creatures = w.game.registry.table<{ id: string }>('creatures');
  const [dead, revenant, dwarf] = ['restless_dead', 'revenant', 'dwarf'].map((id) => creatures.index(id)) as [number, number, number];
  const map = w.map;
  const careful = variant.startsWith('careful');
  const hall = layHall(w, careful);
  if (hall === null) return null;
  const dwarves = (): EntityId[] => ent.with(C.Labors).filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress');

  const threats = w.game.world.scheduler.byId('18') as unknown as { traits: readonly string[]; revenant: RevenantState | null; tick(ctx: TickContext): void };
  if (!PARTIES) Object.defineProperty(threats, 'pendingArrivals', { get: () => [], set: () => undefined });
  const goals = new Map<EntityId, RevenantState>();
  if (careful) {
    w.build('door', w.index(hall.x + 1, hall.y, hall.floor), 'oak');
    const guards = dwarves().slice(0, 2);
    for (const id of guards) equip(w, id, w.movement.tileOf(id), { weapon: ['axe', 'iron'], shield: ['shield', 'oak'], head: ['helm', 'iron'] });
    makeSquad(w, 'Guard', guards, false, w.index(hall.x + 2, hall.y, hall.floor));
  }
  if (variant.endsWith('-old')) {
    // As before T-1503: a new target drops the walk, and the part of a step with it.
    const walkTo = w.movement.walkTo.bind(w.movement);
    w.movement.walkTo = (id, target, ...rest) => {
      const to = w.movement.walkTarget(id);
      if (to !== undefined && to !== target) w.movement.stopWalking(id);
      return walkTo(id, target, ...rest);
    };
  }
  const combat = w.game.world.scheduler.byId('16') as unknown as { targets: { targetOf(id: EntityId): EntityId; clearTarget(id: EntityId): void }; lineOfSight(from: TileIndex, to: TileIndex): boolean };
  const letGo = (): void => {
    for (const [id, rec] of records) {
      const target = ent.alive(id) && ent.get(id, C.Creature)?.species === dead ? combat.targets.targetOf(id) : 0;
      const [at, to] = [w.movement.tileOf(id), target === 0 ? -1 : w.movement.tileOf(target)];
      if (at < 0 || to < 0 || (apart(to, rec.rose) <= LEASH && combat.lineOfSight(at, to))) continue;
      combat.targets.clearTarget(id);
      w.movement.stopWalking(id);
    }
  };
  const walks = variant === 'walk';
  const tickThreats = threats.tick.bind(threats);
  threats.tick = (ctx: TickContext): void => {
    tickThreats(ctx);
    if (variant.endsWith('-letgo')) letGo();
    if (!walks) return;
    for (const id of records.keys()) {
      if (!ent.alive(id) || ent.get(id, C.Creature)?.species !== dead || ent.get(id, C.Position) === undefined) continue;
      let r = goals.get(id);
      if (r === undefined) { r = { name: '', skullId: 0, home: 0, state: 'unburied', risen: 0, felled: 0, risenYear: 0, walks: id }; goals.set(id, r); }
      prowl(ctx, r);
    }
  };
  const records = new Map<EntityId, DeadRecord>();
  const apart = (a: TileIndex, b: TileIndex): number => Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)), Math.abs(map.zOf(a) - map.zOf(b)));
  const deaths: { day: number; cause: string; killer: string }[] = [];
  /** The species whose blow last wounded each of the fortress's. */
  const lastHit = new Map<EntityId, number>();
  const nights = new Set<number>();
  let revenantNearest = Infinity;
  const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
  w.game.world.onEvents((events) => {
    for (const e of events) {
      if (e.type === 'CreatureDied') {
        const id = Number(e['id']);
        const rec = records.get(id);
        if (rec !== undefined) rec.end = String(e['cause']);
        if (e['species'] === dwarf) {
          const k = lastHit.get(id) ?? Number(e['killerSpecies'] ?? -1);
          deaths.push({ day: day(), cause: String(e['cause']), killer: k > 0 ? creatures.byIndex(k)?.id ?? '?' : 'none' });
        }
      } else if (e.type === 'AttackResolved' && e['outcome'] === 'hit') {
        const rec = records.get(Number(e['attackerId']));
        const struck = Number(e['defenderId']);
        if (ent.get(struck, C.Creature)?.faction !== 'fortress') continue;
        if (rec !== undefined) rec.hits += 1;
        const by = ent.get(Number(e['attackerId']), C.Creature)?.species;
        if (by !== undefined && Number(e['amount'] ?? 0) > 0) lastHit.set(struck, by);
      }
    }
  });

  w.zone('meeting_area', [0, 1, 2].flatMap((dx) => [0, 1].map((dy) => w.index(hall.x + 2 + dx, hall.y - 2 + dy, hall.floor))));
  const stock = w.zone('stockpile', [3, 4, 5, 6].flatMap((dx) => [1, 2].map((dy) => w.index(hall.x + dx, hall.y + dy, hall.floor))));
  w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: stock, filter: 'everything' });
  let bedsBuilt = 0;
  let dug = 0;
  const week = (): void => {
    while (bedsBuilt < Math.min(hall.beds.length, dwarves().length + 2)) { w.build('bed', hall.beds[bedsBuilt]!, 'oak'); bedsBuilt += 1; }
    const n = dwarves().length;
    for (let k = 0; k < Math.ceil(n / 4); k += 1) {
      const barrel = w.spawnItem('barrel', 'oak', hall.pile);
      w.spawnItem('drink', 'ale', { containerId: barrel }, 20);
      const food = w.spawnItem('barrel', 'oak', hall.pile);
      w.spawnItem('lavish_meal', 'boar_meat', { containerId: food }, 20);
    }
    const trees: TileIndex[] = [];
    for (let y = Math.max(0, hall.y - 25); y <= Math.min(map.h - 1, hall.y + 25); y += 1) for (let x = Math.max(0, hall.x - 25); x <= Math.min(map.w - 1, hall.x + 25); x += 1) {
      const z = map.columnSurfaceZ(x, y);
      for (const zz of [z, z + 1]) if (map.inBounds(x, y, zz) && map.kindAt(w.index(x, y, zz)) === TileKind.Tree) trees.push(w.index(x, y, zz));
    }
    trees.sort((a, b) => apart(a, hall.stair) - apart(b, hall.stair) || a - b);
    if (trees.length > 0) w.game.world.applyCommand({ type: 'Designate', kind: 'chop', priority: 4, tiles: trees.slice(0, 8) });
    // A drift off the hall's south wall, a row of eight tiles a week.
    const drift: TileIndex[] = [];
    for (let dx = 0; dx < 7; dx += 1) { const t = w.index(hall.x + dx, Math.min(map.h - 2, hall.y + 3 + dug), hall.floor); if (map.kindAt(t) === TileKind.Wall) drift.push(t); }
    dug += 1;
    if (drift.length > 0) w.game.world.applyCommand({ type: 'Designate', kind: 'dig', priority: 4, tiles: drift });
  };

  let popAutumn = 0;
  const began = Date.now();
  while (w.tick < DAYS * TICKS_PER_DAY) {
    if (w.tick % (7 * TICKS_PER_DAY) === 0) week();
    if (w.tick === TICKS_PER_DAY && variant.endsWith('none')) { threats.traits = threats.traits.filter((t) => t !== 'old_battlefield'); threats.revenant = null; }
    if (variant === 'careful-in' && w.tick >= 56 * TICKS_PER_DAY) {
      const hour = Math.floor((w.tick % TICKS_PER_DAY) / TICKS_PER_HOUR);
      if (w.tick % TICKS_PER_HOUR === 0 && (hour === 18 || hour === 7)) w.game.world.applyCommand({ type: 'SetAlert', level: hour === 18 ? 'hearth' : 'calm' });
    }
    if (w.tick === 56 * TICKS_PER_DAY) popAutumn = dwarves().length;
    w.step(1);
    if (w.tick < 56 * TICKS_PER_DAY) continue;
    for (const id of ent.with(C.Hostile)) {
      const species = ent.get(id, C.Creature)?.species;
      if ((species !== dead && species !== revenant) || !ent.alive(id)) continue;
      const at = w.movement.tileOf(id);
      if (at < 0) continue;
      const toStair = map.zOf(at) < hall.z - 1 && apart(at, hall.stair) <= 20 ? 0 : apart(at, hall.stair);
      if (species === revenant) { revenantNearest = Math.min(revenantNearest, toStair); continue; }
      let rec = records.get(id);
      if (rec === undefined) {
        nights.add(day());
        const near = Math.min(...dwarves().map((d) => { const t = w.movement.tileOf(d); return t < 0 ? 999 : apart(t, at); }));
        rec = { night: day(), rose: at, toHall: apart(at, hall.stair), toDwarf: near, went: 0, nearest: toStair, reached: false, target: false, hits: 0, end: '', since: w.tick };
        records.set(id, rec);
      }
      rec.went = Math.max(rec.went, apart(at, rec.rose));
      rec.nearest = Math.min(rec.nearest, toStair);
      if (toStair <= AT_HALL) rec.reached = true;
      if (w.tick - rec.since > 50 && (w.game.world.services.combat?.targetOf(id) ?? 0) !== 0) rec.target = true;
    }
    if (dwarves().length === 0) break;
  }

  const all = [...records.values()];
  const autumn = deaths.filter((d) => d.day >= 57);
  const other: Record<string, number> = {};
  for (const d of autumn) if (d.killer !== 'restless_dead' && d.killer !== 'revenant') other[`${d.cause}:${d.killer}`] = (other[`${d.cause}:${d.killer}`] ?? 0) + 1;
  const count = (f: (r: DeadRecord) => boolean): number => all.filter(f).length;
  return {
    site: site.seed, region: site.region, biome: site.biome, peril: site.peril, variant,
    popAutumn, popEnd: dwarves().length, nights: nights.size, dead: all.length,
    near: count((r) => r.toDwarf <= 14), targeted: count((r) => r.target), walked: count((r) => r.went >= 3), reached: count((r) => r.reached),
    struck: count((r) => r.hits > 0), felled: count((r) => r.end !== '' && r.end !== 'dawn'),
    hits: all.reduce((a, r) => a + r.hits, 0), deathsAutumn: autumn.length, deathsByDead: autumn.filter((d) => d.killer === 'restless_dead').length,
    deathsByRevenant: autumn.filter((d) => d.killer === 'revenant').length, deathsOther: other, deathsBefore: deaths.length - autumn.length,
    revenantReached: revenantNearest === Infinity ? null : revenantNearest <= AT_HALL,
    meanToHall: Math.round(all.reduce((a, r) => a + r.toHall, 0) / Math.max(1, all.length)), minutes: Math.round((Date.now() - began) / 6000) / 10,
  };
}

describe('T-1495 the standing dead', () => {
  it.runIf(process.env['T1495_STAND'] === '1')('first autumns on old battlefields', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const n of SITES) {
      const site = siteOf(n);
      for (const variant of VARIANTS) {
        const row = play(site, variant);
        if (row === null) { console.log(`[t1495_stand] ${site.seed}: no ground for the hall`); break; }
        console.log(`[t1495_stand] ${JSON.stringify(row)}`);
        appendFileSync(OUT, JSON.stringify(row) + '\n');
      }
    }
  }, 5 * 60 * 60_000);
});
