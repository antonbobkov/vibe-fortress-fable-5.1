/**
 * T-1762: a season with cavern one open, played on from a hall of Year 2, by what stands at its way in. A measurement, not a gate.
 *
 *   T1762_SAVES=<save>,<save> T1762_ARMS=none,squad,door,neither,wall,live T1762_N=2 \
 *     npx vitest run -c vitest.perf.config.ts test/perf/t1762_open_cavern.test.ts
 *
 * A stair is cut from a passage of the hall down to the cavern's ground, and the cavern's creatures are laid anew as a new map has them.
 * `late`: no door, the squads off duty until the first is killed, and then the Hearth alert and the squads on the landing.
 * `none`: no stair. `squad`: a door on the landing and the squads behind it. `foot`: a door, and the squads at the foot of the stair.
 * `open`: the squads on the landing, no door. `door`: a locked door and no squads. `neither`. `wall`: no door, and on the fourth day a wall.
 * `live`: a door, the squads at the foot, and gatherers and woodcutters at work in the cavern. No raid, siege or beast comes.
 * `alert`: as `live` without squads, and the Hearth alert from the fourth day. `forbid`: as that, with the way forbidden to traffic.
 * The numbers to try: `T1762_SEEK` (tiles), and `T1762_ROWS`, rows of the cavern monsters' table in place of or beside its own,
 * `cavern:species:initial:cap:daily` joined by `+` (an initial of "1 packs of 2–3" with `_` for its spaces). `T1762_CAVERN` (1) is the cavern opened.
 * One JSON row a game goes to `T1762_OUT` (default `out/t1762.jsonl`).
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { describe, it, vi } from 'vitest';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { RngStream } from '@core/rng';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsSystem } from '@systems/buildings';
import { layingTiles, spawnInitialCavernMonsters, type CavernMonsterInfo } from '@systems/threats/caverns';
import type { TerrainReader } from '@systems/terrain';
import { CAVERN_BANDS, cavernOver, type TerrainCore } from '@systems/terrain/api';

vi.mock('@systems/threats/constants', async (original) => {
  const real = await original<typeof import('@systems/threats/constants')>();
  return { ...real, CAVE_SEEK_RADIUS: Number(process.env['T1762_SEEK'] ?? real.CAVE_SEEK_RADIUS) };
});

vi.mock('../../src/content/cavernSpawns.json', async (original) => {
  const { default: rows } = await original<{ default: readonly Row[] }>();
  const tried = (process.env['T1762_ROWS'] ?? '').split('+').filter((r) => r !== '').map((r): Row => {
    const [tier, species, initial, cap, daily] = r.split(':') as [string, string, string, string, string];
    return { tier: Number(tier), species, initial: initial.replace(/_/g, ' '), cap: Number(cap), respawnPermille: Number(daily) };
  });
  return { default: [...rows.filter((r) => !tried.some((t) => t.tier === r.tier && t.species === r.species)), ...tried] };
});

const list = (key: string, or: string): string[] => (process.env[key] ?? or).split(',').filter((s) => s !== '');
const SAVES = list('T1762_SAVES', '');
const ARMS = list('T1762_ARMS', 'none,squad,door,neither,wall,live');
const N = Number(process.env['T1762_N'] ?? 1);
const FROM = Number(process.env['T1762_FROM'] ?? 0);
const DAYS = Number(process.env['T1762_DAYS'] ?? 28);
const OUT = process.env['T1762_OUT'] ?? 'out/t1762.jsonl';
const CAVERN = Number(process.env['T1762_CAVERN'] ?? 1);
/** The level of its ground. */
const LOW = (CAVERN_BANDS[CAVERN] as readonly [number, number])[0] - 1;

interface Row { tier: number; species: string; initial?: string; cap: number; respawnPermille: number }
type Threats = { rng: RngStream; schedule: Map<string, { nextTick: number; pendingSpawnTick: number }>; pendingArrivals: unknown[]; monsterInfo: Map<EntityId, CavernMonsterInfo>; webs: Map<TileIndex, EntityId>; beasts: { nextTick: number } | null };

async function played(save: string, arm: string, n: number): Promise<Record<string, unknown>> {
  const { game } = await loadGame(new Uint8Array(readFileSync(save)), { now: () => 0 });
  const { world } = game;
  const { entities: ent, map } = world;
  const { pathing } = world.readers;
  const threats = world.scheduler.byId('18') as unknown as Threats;
  const terrain = (world.scheduler.byId('03') as unknown as { core: TerrainCore }).core;
  const at = (id: EntityId): TileIndex => { const p = ent.get(id, C.Position); return p === undefined ? -1 : map.index(p.x, p.y, p.z); };
  const folk = (): EntityId[] => ent.with(C.Labors).filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress');
  const quiet = (): void => {
    threats.pendingArrivals.length = 0;
    for (const e of threats.schedule.values()) { e.nextTick = Number.MAX_SAFE_INTEGER; e.pendingSpawnTick = 0; }
    if (threats.beasts) threats.beasts.nextTick = Number.MAX_SAFE_INTEGER;
  };
  quiet();
  for (let k = 0; k < n * 7; k += 1) threats.rng.int(0, 1000);
  game.step();
  // Cavern one's own creatures as a new map has them.
  for (const [id, info] of [...threats.monsterInfo]) if (info.tier === CAVERN) { ent.destroy(id); threats.monsterInfo.delete(id); }
  // No raid already on the map.
  for (const id of [...ent.with(C.Hostile)]) if (ent.get(id, C.Hostile)?.partyId !== 0) ent.destroy(id);
  const fresh = new Map<EntityId, CavernMonsterInfo>();
  spawnInitialCavernMonsters(world, game.registry, threats.rng, fresh, threats.webs, pathing);
  const own = new Set(folk().map((id) => pathing.labelOf(at(id), 'walker')));
  // None on a shelf the hall has long broken into: its spider was met before.
  for (const [id, info] of fresh) if (info.tier === CAVERN && !own.has(pathing.labelOf(at(id), 'walker'))) threats.monsterInfo.set(id, info); else ent.destroy(id);
  const beasts = new Set<EntityId>([...threats.monsterInfo].filter(([, i]) => i.tier === CAVERN).map(([id]) => id));
  const start = world.calendar.tick;
  const row: Record<string, unknown> = { save: basename(save).slice(0, 14), arm, n, dwarves: folk().length, monsters: [...threats.monsterInfo.values()].filter((i) => i.tier === CAVERN).length };
  const hour = (): number => Math.round(((world.calendar.tick - start) / TICKS_PER_HOUR) * 10) / 10;

  // The way in: a passage of the hall, two tiles into its wall, and a shaft of stairs beside the cavern to a short tunnel at its ground.
  const level = map.w * map.h;
  const count = new Map<number, number>();
  for (const id of folk()) { const l = pathing.labelOf(at(id), 'walker'); if (l !== 0) count.set(l, (count.get(l) ?? 0) + 1); }
  const hall = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const steps: readonly TileIndex[] = [1, -1, map.w, -map.w];
  const solid = (t: TileIndex): boolean => map.validIndex(t) && map.kindAt(t) === TileKind.Wall;
  const dry = (t: TileIndex): boolean => [0, 1, -1, map.w, -map.w].every((d) => map.fluidLevelAt(t + d) === 0);
  // Its largest piece of ground.
  const pieces = new Map<number, TileIndex[]>();
  for (const t of layingTiles(map, pathing, CAVERN, 'cave_crawler')) { const l = pathing.labelOf(t, 'walker'); pieces.set(l, [...pieces.get(l) ?? [], t]); }
  const ground = [...pieces.values()].sort((a, b) => b.length - a.length)[0] ?? [];
  row['ground'] = [ground.length, [...pieces.values()].reduce((n, p) => n + p.length, 0)];
  const from = new Map<TileIndex, TileIndex>(ground.map((t) => [t, -1]));
  const far = new Map<TileIndex, number>(ground.map((t) => [t, 0]));
  for (const t of far.keys()) {
    const d = far.get(t) as number;
    if (d < 8) for (const s of steps) { const to = t + s; if (map.zOf(t) === LOW && solid(to) && dry(to) && !far.has(to) && map.xOf(to) > 1 && map.xOf(to) < map.w - 2) { far.set(to, d + 1); from.set(to, t); } }
  }
  const sites: { cost: number; landing: TileIndex; door: TileIndex; mid: TileIndex; shaft: TileIndex; z: number }[] = [];
  for (let t = (LOW + 6) * level; t < 40 * level; t += 1) {
    if (map.kindAt(t) !== TileKind.Floor || map.hasFlag(t, TileFlag.Outdoor) || pathing.labelOf(t, 'walker') !== hall) continue;
    for (const s of steps) {
      const side = Math.abs(s) === 1 ? map.w : 1;
      const [door, mid, shaft] = [t + s, t + 2 * s, t + 3 * s] as [TileIndex, TileIndex, TileIndex];
      if (![door, mid, shaft, door + side, door - side, mid + side, mid - side].every(solid)) continue;
      const foot = shaft - (map.zOf(t) - LOW) * level;
      const cost = far.get(foot);
      if (cost === undefined || cost === 0) continue;
      let ok = true;
      for (let c = foot; c <= shaft; c += level) if (!solid(c) || !dry(c)) ok = false;
      if (ok) sites.push({ cost: cost + map.zOf(t) - LOW, landing: t, door, mid, shaft, z: map.zOf(t) });
    }
  }
  sites.sort((a, b) => a.cost - b.cost || a.landing - b.landing);
  if (sites.length === 0) return { ...row, failed: 'no site' };
  const site = sites[Math.floor((sites.length * (n % 5)) / 8)] as (typeof sites)[number];
  const foot = site.shaft - (site.z - LOW) * level;
  let mouth = foot;
  const open = (t: TileIndex, kind: TileKind): void => { map.setKind(t, kind, map.materialAt(t)); map.setFlag(t, TileFlag.Discovered, true); };
  const buildings = world.scheduler.byId('14') as BuildingsSystem;
  const squads = ent.with(C.Squad);
  const armed = squads.flatMap((q) => ent.get(q, C.Squad)?.members ?? []);
  row['soldiers'] = armed.length;
  if (arm !== 'none') {
    for (let c = foot; c <= site.shaft; c += level) open(c, c === foot ? TileKind.StairsUp : c === site.shaft ? TileKind.StairsDown : TileKind.StairsUpDown);
    open(site.mid, TileKind.Floor);
    open(site.door, TileKind.Floor);
    const tunnel: TileIndex[] = [];
    for (let t = from.get(foot) as TileIndex; t >= 0 && (from.get(t) as TileIndex) >= 0; t = from.get(t) as TileIndex) tunnel.push(t);
    for (const t of tunnel) open(t, TileKind.Floor);
    mouth = from.get(tunnel[tunnel.length - 1] ?? foot) as TileIndex;
    game.step();
    if (['squad', 'foot', 'door', 'live', 'alert', 'forbid'].includes(arm)) {
      const m = game.registry.table('materials').index('oak');
      const r = world.applyCommand({ type: 'PlaceBuilding', buildingType: 'door', origin: site.door, orientation: 0, materialChoice: m } as never);
      if (!r.ok) return { ...row, failed: `door ${String(r.reason)}` };
      buildings.completeNow(buildings.lastPlacedBuilding, m, 0);
      if (arm === 'door') world.applyCommand({ type: 'SetDoorMode', buildingId: buildings.lastPlacedBuilding, mode: 'locked' } as never);
    }
    if (['door', 'neither', 'wall'].includes(arm)) for (const squadId of squads) world.applyCommand({ type: 'DisbandSquad', squadId } as never);
    else if (arm === 'late') for (const squadId of squads) world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'off' } as never);
    else if (arm === 'alert' || arm === 'forbid') for (const squadId of squads) world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'off' } as never);
    else for (const squadId of squads) {
      world.applyCommand({ type: 'SetSquadStation', squadId, tile: arm === 'foot' || arm === 'live' ? mouth : site.landing } as never);
      world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' } as never);
    }
    const joint = tunnel[tunnel.length - 1] ?? foot;
    if (world.readers.of<TerrainReader>('03').cavernBreached(CAVERN)) {
      // The breach of a cavern seen long ago is played again, for its creatures.
      world.emit({ type: 'CavernBreached', cavern: CAVERN, tile: joint, open: true });
    } else terrain.checkBreach(joint);
    if (arm === 'forbid') world.applyCommand({ type: 'SetTraffic', tiles: [site.mid], mode: 'forbidden' } as never);
    if (['live', 'alert', 'forbid'].includes(arm)) {
      const green: TileIndex[] = [];
      const wood: TileIndex[] = [];
      for (let t = (LOW - 1) * level; t < (LOW + 6) * level; t += 1) {
        if (Math.max(Math.abs(map.xOf(t) - map.xOf(mouth)), Math.abs(map.yOf(t) - map.yOf(mouth))) > 30 || cavernOver(map, t) !== CAVERN) continue;
        if (map.kindAt(t) === TileKind.Shrub) green.push(t);
        if (map.kindAt(t) === TileKind.Tree) wood.push(t);
        map.setFlag(t, TileFlag.Discovered, true);
      }
      row['asked'] = [green.length, wood.length];
      if (green.length > 0) world.applyCommand({ type: 'Designate', kind: 'gather', tiles: green } as never);
      if (wood.length > 0) world.applyCommand({ type: 'Designate', kind: 'chop', tiles: wood } as never);
    }
  }
  const first = folk();
  const deaths: string[] = [];
  let slain = 0;
  let hits = 0;
  let blows = 0;
  let work = 0;
  const came = new Map<EntityId, number>();
  const inside = new Map<EntityId, number>();
  let warned = -1;
  let meetings = 0;
  let near = false;
  let below = 0;
  const foe = (id: number): boolean => beasts.has(id) || threats.monsterInfo.get(id)?.tier === CAVERN;
  let turned = -1;
  const killer = new Map<EntityId, string>();
  world.onEvents((events) => {
    for (const e of events) {
      if ((e.type === 'CavernBreached' || e.type === 'CavernOpened') && warned < 0) warned = hour();
      if (e.type === 'AttackResolved' && e['outcome'] === 'hit' && foe(Number(e['attackerId'])) && first.includes(Number(e['defenderId']))) { hits += 1; killer.set(Number(e['defenderId']), String(game.registry.table<{ id: string }>('creatures').byIndex(ent.get(Number(e['attackerId']), C.Creature)?.species ?? -1)?.id)); }
      if (e.type === 'AttackResolved' && foe(Number(e['attackerId']))) blows += 1;
      if (e.type === 'CreatureDied') {
        const id = Number(e['id']);
        if (first.includes(id)) deaths.push(`${Math.floor(hour() / 24)}:${String(e['cause'])}${killer.has(id) ? `<${killer.get(id)}` : ''}${armed.includes(id) ? '*' : ''}`);
        else if (foe(id)) slain += 1;
        // `late`: the first death turns the squads out.
        if (arm === 'late' && turned < 0 && first.includes(id) && killer.has(id)) turned = hour();
      }
      if (e.type === 'JobCompleted' && Number(e['target'] ?? -1) >= 0 && cavernOver(map, Number(e['target'])) === CAVERN) work += 1;
    }
  });
  let most = 0;
  let still = 0;
  let rung = false;
  let late = 0;
  let out = false;
  while (hour() < DAYS * 24) {
    for (let t = 0; t < 10; t += 1) game.step();
    quiet();
    if (arm === 'wall' && hour() >= 72 && still === 0 && ![...ent.with(C.Position)].some((id) => at(id) === site.mid)) { open(site.mid, TileKind.Wall); still = hour(); }
    for (const [id, i] of threats.monsterInfo) if (i.tier === CAVERN) beasts.add(id);
    for (const id of folk()) for (const need of ['hunger', 'thirst']) (world.scheduler.byId('10') as unknown as { setNeed(id: number, need: string, value: number): void }).setNeed(id, need, 0);
    if (turned >= 0 && !out) {
      out = true;
      world.applyCommand({ type: 'SetAlert', level: 'hearth' });
      for (const squadId of squads) {
        world.applyCommand({ type: 'SetSquadStation', squadId, tile: site.landing } as never);
        world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' } as never);
      }
    }
    let there = false;
    const down = folk().filter((id) => cavernOver(map, at(id)) === CAVERN && map.zOf(at(id)) <= LOW + 1);
    below += down.length;
    if (arm === 'alert' && hour() >= 72 && !rung) { rung = true; row['belowAtAlert'] = down.length; world.applyCommand({ type: 'SetAlert', level: 'hearth' }); }
    if (rung && hour() >= 80) late += down.length;
    let on = 0;
    for (const [id, info] of threats.monsterInfo) {
      if (info.tier !== CAVERN || !ent.alive(id)) continue;
      const t = at(id);
      if (t < 0) continue;
      if (map.zOf(t) > LOW + 1 && cavernOver(map, t) === 0 && !came.has(id)) came.set(id, hour());
      const past = pathing.labelOf(t, 'walker') === pathing.labelOf(site.landing, 'walker') && map.zOf(t) === site.z && t !== site.shaft && t !== site.mid && t !== site.door;
      if ((past || (map.zOf(t) > LOW && cavernOver(map, t) === 0 && t % level !== site.shaft % level && t !== site.mid && t !== site.door)) && !inside.has(id)) inside.set(id, hour());
      if (inside.has(id)) on += 1;
      if (down.some((d) => Math.max(Math.abs(map.xOf(at(d)) - map.xOf(t)), Math.abs(map.yOf(at(d)) - map.yOf(t))) <= 12 && pathing.labelOf(at(d), 'walker') === pathing.labelOf(t, 'walker'))) there = true;
    }
    most = Math.max(most, on);
    if (there && !near) meetings += 1;
    near = there;
    if (folk().length === 0) break;
  }
  const byDay = (m: Map<EntityId, number>): string => [...m.values()].map((h) => Math.floor(h / 24)).join(' ');
  return { ...row, warned, turned, late, byFoe: deaths.filter((d) => d.includes('<')).length, came: byDay(came), inside: byDay(inside), firstIn: [...inside.values()][0] ?? null, most, slain, blows, hits, work, meetings, below: Math.round(below / 5), deaths: deaths.join(' '),
    dead: first.filter((id) => !ent.alive(id)).length, living: folk().length, left: [...threats.monsterInfo].filter(([id, i]) => i.tier === CAVERN && ent.alive(id)).length };
}

describe.skipIf(SAVES.length === 0)('T-1762 a season with the cavern open', () => {
  it('plays them', async () => {
    mkdirSync(dirname(OUT), { recursive: true });
    for (const save of SAVES) for (const arm of ARMS) for (let n = FROM; n < FROM + N; n += 1) {
      const t0 = Date.now();
      let out: Record<string, unknown>;
      try { out = await played(save, arm, n); } catch (error) { out = { save: basename(save), arm, n, failed: String((error as Error).stack).slice(0, 400) }; }
      appendFileSync(OUT, `${JSON.stringify({ ...out, seek: process.env['T1762_SEEK'], cavern: CAVERN, rows: process.env['T1762_ROWS'], s: Math.round((Date.now() - t0) / 1000) })}\n`);
    }
  }, 18_000_000);
});
