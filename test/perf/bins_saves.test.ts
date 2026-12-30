/**
 * T-1864 way 2 on play-test 63's full hall (branch t-bins-measure-arm only). B_GAMES: `<save>:<arm>:<luck>`, comma-separated, each in a
 * process of its own, four at once. Arms: `asis`; `bins` (every stockpile that takes small goods may have bins, and the carpenter keeps
 * as many empty as there are such stockpiles); `room` and `roombins` (40 tiles of Everything more, without and with them). The number of bins and the packing are BINS_TILES and
 * BINS_PACK, set by the arm's ending: `bins-4`, `bins-4p`, `bins-1p`, `rule-4` (no order at the carpenter's).
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import { compressor } from '@platform/compress';
import { binsNow, watchLosses } from './bins_watch';

const GAMES = (process.env['B_GAMES'] ?? '').split(',').filter((g) => g !== '');
const ONE = process.env['B_ONE'] ?? '';
const DAYS = Number(process.env['B_DAYS'] ?? 10);
const OUT = resolve('out');
const FILE = 'test/perf/bins_saves.test.ts';

async function play(one: string): Promise<void> {
  const [save = '', arm = '', luck = '0'] = one.split(':');
  const { game } = await loadGame(new Uint8Array(readFileSync(`test/perf/bins-saves/${save}.deepholm`)), { compress: compressor });
  const { world, map } = game;
  const { entities } = world;
  for (let k = 0; k < Number(luck) * 7; k += 1) for (const s of ['10', '16', '11']) world.rngFor(s).nextU32();
  const give = (cmd: Record<string, unknown>): { ok: boolean; reason?: string } => world.applyCommand(cmd as never) as never;
  const notes: string[] = [];
  const say = (cmd: Record<string, unknown>): boolean => { const r = give(cmd); if (!r.ok) notes.push(`${String(cmd['type'])}: ${String(r.reason)}`); return r.ok; };
  type Store = { all(): number[]; stockpile(id: number): { filter: unknown; containersWanted: { bin: number } } | undefined; tilesOf(id: number): readonly number[]; defaultBins(f: unknown, n: number): number; containersPresent(id: number, cls: string): number; containerSlot(id: number, cls: string): unknown; isHospital(id: number): boolean; isCompost(id: number): boolean };
  const { stockpiles } = world.scheduler.byId('13') as unknown as { stockpiles: Store };
  const start = game.tick;
  if (arm.startsWith('room')) {
    // Near the hall's largest Everything stockpile, on whatever tiles qualify.
    const from = stockpiles.all().filter((sp) => (stockpiles.stockpile(sp)?.filter as { categories: string[] }).categories.length > 12).sort((a, b) => stockpiles.tilesOf(b).length - stockpiles.tilesOf(a).length)[0] as number;
    const c = map.unpack(stockpiles.tilesOf(from)[0] as never);
    const zones = world.readers.of<{ zoneAt(t: number): number; zoneTileQualifies(type: string, t: number): boolean }>('14');
    const free: [number, number][] = [];
    for (let y = Math.max(1, c.y - 40); y < Math.min(map.h - 1, c.y + 40); y += 1) for (let x = Math.max(1, c.x - 40); x < Math.min(map.w - 1, c.x + 40); x += 1) {
      const t = map.index(x, y, c.z);
      if (map.kindAt(t) === TileKind.Floor && zones.zoneAt(t) === 0 && zones.zoneTileQualifies('stockpile', t) && !entities.with(C.Building).some((b) => entities.get(b, C.Building)?.footprint.includes(t as never))) free.push([Math.max(Math.abs(x - c.x), Math.abs(y - c.y)), t]);
    }
    const tiles = free.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 40).map(([, t]) => t).sort((a, b) => a - b);
    const ok = say({ type: 'CreateZone', zoneType: 'stockpile', tiles });
    const zone = (world.scheduler.byId('14') as unknown as { lastCreatedZone: number }).lastCreatedZone;
    if (ok) say({ type: 'SetStockpileFilter', zoneId: zone, filter: 'everything' });
    notes.push(`room: ${tiles.length} tiles on level ${c.z}, bins ${stockpiles.stockpile(zone)?.containersWanted.bin}`);
  }
  // The old save's stockpiles were laid before the rule: they get what a new one has.
  const binned = (): number[] => stockpiles.all().filter((sp) => (stockpiles.stockpile(sp)?.containersWanted.bin ?? 0) > 0);
  for (const sp of stockpiles.all()) {
    if (stockpiles.isHospital(sp) || stockpiles.isCompost(sp)) continue;
    const n = stockpiles.defaultBins(stockpiles.stockpile(sp)?.filter, stockpiles.tilesOf(sp).length);
    if (n > 0 && stockpiles.stockpile(sp)?.containersWanted.bin === 0) say({ type: 'SetStockpileContainers', zoneId: sp, wants: { bin: n } });
  }
  const recipe = game.registry.table<{ id: string }>('recipes').index('make_bin');
  const shops = entities.with(C.Workshop).filter((id) => game.registry.table<{ id: string }>('buildings').byIndex(entities.get(id, C.Building)?.type ?? -1)?.id === 'carpenter' && entities.get(id, C.Building)?.state === 'built');
  const orders = (): readonly { recipe: number; mode: string; threshold: number }[] => entities.get(shops[0] as never, C.Workshop)?.orders ?? [];
  const keep = (): void => {
    if (!arm.includes('bins') || shops.length === 0) return;
    const asking = Math.max(1, binned().filter((sp) => (stockpiles.stockpile(sp)?.containersWanted.bin ?? 0) > stockpiles.containersPresent(sp, 'bin') && stockpiles.containerSlot(sp, 'bin') !== null).length);
    const at = orders().findIndex((o) => o.recipe === recipe && o.mode === 'maintain');
    if (at < 0) {
      if (say({ type: 'AddWorkOrder', workshopId: shops[0], order: { recipeId: 'make_bin', mode: 'maintain', threshold: asking, priority: 5 } }) && orders().length > 1) say({ type: 'ReorderWorkOrder', workshopId: shops[0], from: orders().length - 1, to: 0 });
    } else if (orders()[at]!.threshold !== asking) say({ type: 'EditWorkOrder', workshopId: shops[0], index: at, patch: { threshold: asking } });
  };
  keep();
  const days: Record<string, unknown>[] = [];
  const done: Record<string, number> = {};
  const made: Record<string, number> = {};
  let dead = 0;
  const losses = watchLosses(game, () => 0);
  world.onEvents((batch) => {
    for (const e of batch as unknown as (Record<string, unknown> & { type: string })[]) {
      if (e.type === 'JobCompleted') done[String(e['jobType'])] = (done[String(e['jobType'])] ?? 0) + 1;
      else if (e.type === 'CreatureDied' && e['faction'] === 'fortress' && game.registry.table<{ id: string }>('creatures').byIndex(Number(e['species']))?.id === 'dwarf') dead += 1;
      else if (e.type === 'ItemCrafted') { const t = game.registry.table<{ id: string }>('items').byIndex(entities.get(Number(e['itemId']) as never, C.Item)?.type ?? -1)?.id ?? '?'; made[t] = (made[t] ?? 0) + 1; }
    }
  });
  const adults = (): number[] => world.readers.of<{ adults(): number[] }>('10').adults().filter((id) => entities.get(id as never, C.Creature)?.faction === 'fortress');
  days.push({ day: 0, ...binsNow(game) });
  let idle = 0, folk = 0, ms = 0, bins = 0, stacks = 0, looks = 0;
  for (let day = 1; day <= DAYS; day += 1) {
    keep();
    for (let k = 0; k < TICKS_PER_DAY; k += 1) {
      const t0 = process.hrtime.bigint();
      world.step();
      ms += Number(process.hrtime.bigint() - t0) / 1e6;
      if (game.tick % 50 !== 0) continue;
      for (const id of adults()) { folk += 1; if (entities.get(id as never, C.Brain)?.behavior === 'idle') idle += 1; }
      const now = looks % 6 === 0 ? binsNow(game) : null;
      looks += 1;
      if (now !== null) { bins += now.carried; stacks += now.carriedStacks; }
    }
    if (day % 2 !== 0) continue;
    days.push({ day, idle: Math.round(idle / (2 * TICKS_PER_DAY / 50) * 10) / 10, folk: Math.round(folk / (2 * TICKS_PER_DAY / 50)), ms: Math.round(ms / (2 * TICKS_PER_DAY) * 100) / 100, dead, hauls: done['haul_to_stockpile'] ?? 0, ...binsNow(game), carriedLooks: bins, carriedStackLooks: stacks, done: { ...done }, made: { ...made } });
    idle = 0; folk = 0; ms = 0;
  }
  /** Where each bin stands at the end: the stockpile (its number among them, tiles, most bins), and what it holds by type. */
  const where = entities.with(C.Item).filter((id) => entities.get(id, C.Container)?.classId === 'bin').map((id) => {
    const at = (stockpiles as unknown as { stockpileAt(t: number): number }).stockpileAt((world.scheduler.byId('13') as unknown as { core: { tileOf(id: number): number } }).core.tileOf(id));
    const held: Record<string, number> = {};
    for (const x of entities.get(id, C.Container)?.contents ?? []) { const t = game.registry.table<{ id: string }>('items').byIndex(entities.get(x, C.Item)?.type ?? -1)?.id ?? '?'; held[t] = (held[t] ?? 0) + 1; }
    return [at === 0 ? '-' : `${at % 100000}: ${stockpiles.tilesOf(at).length} tiles, most ${stockpiles.stockpile(at)?.containersWanted.bin}`, held];
  });
  writeFileSync(`${OUT}/bins_${one.replaceAll(':', '_')}.json`, JSON.stringify({ game: one, tiles: process.env['BINS_TILES'], pack: process.env['BINS_PACK'], start, notes, binned: binned().map((sp) => [stockpiles.tilesOf(sp).length, stockpiles.stockpile(sp)?.containersWanted.bin]), shops: shops.length, losses: losses[0] ?? {}, where, days }));
}

describe('a full hall and its bins', () => {
  it.skipIf(ONE === '')('plays B_ONE', async () => { mkdirSync(OUT, { recursive: true }); await play(ONE); }, 18_000_000);

  it.skipIf(GAMES.length === 0 || ONE !== '')('plays the games of B_GAMES', async () => {
    const queue = [...GAMES];
    const failed: string[] = [];
    await Promise.all(Array.from({ length: Number(process.env['B_AT_ONCE'] ?? 4) }, async () => {
      for (let one = queue.shift(); one !== undefined; one = queue.shift()) {
        const end = /-(\d+)(p?)$/.exec(one.split(':')[1] ?? '');
        const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', FILE, '-t', 'plays B_ONE'], { env: { ...process.env, B_ONE: one, BINS_TILES: end?.[1] ?? '0', BINS_PACK: end?.[2] === 'p' ? '1' : '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
        let tail = '';
        child.stdout.on('data', (x: Buffer) => { tail = (tail + x.toString()).slice(-3000); });
        child.stderr.on('data', (x: Buffer) => { tail = (tail + x.toString()).slice(-3000); });
        const code = await new Promise<number | null>((ok) => { child.on('close', ok); });
        console.log(`[bins] ${one} ${String(code)}`);
        if (code !== 0) { failed.push(one); console.log(tail); }
      }
    }));
    expect(failed).toEqual([]);
  }, 18_000_000);

  it.skipIf(GAMES.length > 0 || ONE !== '')('has games to play', () => { expect(GAMES).toEqual([]); });
});
