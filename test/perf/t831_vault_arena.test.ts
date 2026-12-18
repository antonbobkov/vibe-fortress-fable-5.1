/**
 * T-831: the vault arena (`03-terrain-and-mining.md` § Sealed vaults). A measurement, not a gate: it
 * runs only with `T831_ARENA=1`, writes one JSON row a trial to `T831_OUT` (default
 * `.vite/t831-vault-arena.jsonl`) and prints a summary a variant.
 *
 * `placement`: maps generated at every wealth and five deepnesses, `T831_MAPS` seeds each: how many
 * vaults, their size, depth, the clearance each found and what each holds (its worth in marks).
 * The rest run the flat test map through the real tick loop, `T831_N` trials each (default 24): a
 * 5 × 5 vault laid by hand at z 24–27 with a treasure drawn by stage 10a's own rule, a corridor dug to
 * its west face at z 25, and
 *   `pick`    a miner with a deepsilver pick digging the face;
 *   `iron`    a miner with an iron pick and no other pick: the dig must wait;
 *   `keg`     a miner of mining skill 5 packing one keg against the face;
 *   `read3`   an engraver of skill 3 beside the found vault, `read2` one of skill 2.
 *
 *   T831_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t831_vault_arena.test.ts
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { FLAT_TEST_SPEC } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { RngStream } from '@core/rng';
import { TileKind, type Map3D } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { isCraftCategory, itemValue } from '@systems/items/value';
import { vaultState, type TerrainSystem } from '@systems/terrain';
import { generateLocalMap } from '@systems/terrain/generate';
import { drawTreasure, type VaultContent, type VaultRecord } from '@systems/terrain/generate/vaults';
import type { JobsReader } from '@systems/jobs';
import type { ThreatsSystem } from '@systems/threats';
import { TestWorld } from '../scenarios/test-world';

const RUN = process.env['T831_ARENA'] === '1';
const OUT = process.env['T831_OUT'] ?? '.vite/t831-vault-arena.jsonl';
const N = Number(process.env['T831_N'] ?? 24);
const MAPS = Number(process.env['T831_MAPS'] ?? 4);
const VARIANTS = (process.env['T831_VARIANTS'] ?? 'placement,pick,iron,keg,read3,read2').split(',');
const Z = 25;
const registry = contentRegistry();
const materials = registry.table<{ id: string; value: number }>('materials');
const items = registry.table<{ id: string; mult: number; quality: boolean; category: string }>('items');
const WARD = materials.index('wardstone');

/** What a vault's contents are worth, in marks (13 § Value). */
function worth(contents: readonly VaultContent[]): number {
  return contents.reduce((sum, c) => {
    const row = items.byId(c.type)!;
    return sum + itemValue(materials.byId(c.material)!.value, row.mult, c.quality, row.quality, c.count, 0, isCraftCategory(row.category));
  }, 0);
}

/** The widest clearance (3 at most) of natural dry rock round a vault's shell. */
function clearance(map: Map3D, v: VaultRecord): number {
  for (let c = 3; c >= 1; c -= 1) {
    let ok = true;
    for (let z = v.z0 - c; z <= v.z1 + c && ok; z += 1) for (let y = v.y0 - c; y <= v.y1 + c && ok; y += 1) for (let x = v.x0 - c; x <= v.x1 + c && ok; x += 1) {
      if (x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1 && z >= v.z0 && z <= v.z1) continue;
      const i = map.index(x, y, z);
      if (map.kindAt(i) !== TileKind.Wall || map.fluidLevelAt(i) > 0) ok = false;
    }
    if (ok) return c;
  }
  return 0;
}

function placement(rows: Record<string, unknown>[]): string {
  const lines: string[] = [];
  for (const wealth of [0, 1, 2, 3, 4]) for (const deepness of [0, 64, 128, 192, 255]) for (let s = 0; s < MAPS; s += 1) {
    const spec = { ...FLAT_TEST_SPEC, seed: `t831-arena-map-${wealth}-${deepness}-${s}`, wealth, deepness };
    const { map, result } = generateLocalMap(spec, registry);
    for (const v of result.vaults) {
      rows.push({ variant: 'placement', wealth, deepness, seed: s, vaults: result.vaults.length, sx: v.x1 - v.x0 - 1, sy: v.y1 - v.y0 - 1, z0: v.z0,
        clearance: clearance(map, v), nearSea: v.z0 - 3 <= 6, worth: worth(v.contents), bars: v.contents.some((c) => c.type === 'bar') });
    }
    if (result.vaults.length === 0) rows.push({ variant: 'placement', wealth, deepness, seed: s, vaults: 0 });
  }
  const vaults = rows.filter((r) => r['sx'] !== undefined);
  for (const wealth of [0, 1, 2, 3, 4]) {
    const maps = rows.filter((r) => r['wealth'] === wealth);
    const per = new Map<string, number>();
    for (const r of maps) per.set(`${String(r['deepness'])}-${String(r['seed'])}`, r['vaults'] as number);
    lines.push(`wealth ${wealth}: vaults a map ${[...per.values()].join(',')}`);
  }
  const by = (f: (r: Record<string, unknown>) => string): string => {
    const m = new Map<string, number>();
    for (const r of vaults) m.set(f(r), (m.get(f(r)) ?? 0) + 1);
    return [...m].sort().map(([k, n]) => `${k}:${n}`).join(' ');
  };
  lines.push(`sizes ${by((r) => `${String(r['sx'])}x${String(r['sy'])}`)}`);
  lines.push(`z0 ${by((r) => String(r['z0']))}`);
  lines.push(`clearance ${by((r) => String(r['clearance']))}`);
  for (const d of [0, 64, 128, 192, 255]) lines.push(`deepness ${d} clearance ${by((r) => (r['deepness'] === d ? String(r['clearance']) : 'x'))}`);
  lines.push(`near the Sea of Fire ${vaults.filter((r) => r['nearSea'] === true).length}/${vaults.length}`);
  const worths = vaults.map((r) => r['worth'] as number).sort((a, b) => a - b);
  const barWorth = vaults.filter((r) => r['bars'] === true).map((r) => r['worth'] as number);
  const itemWorth = vaults.filter((r) => r['bars'] !== true).map((r) => r['worth'] as number);
  const mean = (a: number[]): number => Math.round(a.reduce((x, y) => x + y, 0) / Math.max(1, a.length));
  lines.push(`worth min ${worths[0]} median ${worths[worths.length >> 1]} max ${worths[worths.length - 1]}; with bars ${mean(barWorth)} (${barWorth.length}), with items ${mean(itemWorth)} (${itemWorth.length})`);
  return lines.join('\n');
}

/** The flat test world with a 5 × 5 vault at (50–56, 40–46, z 24–27) holding a treasure drawn for `seed`, a corridor to its west face. */
function vaultWorld(seed: string, corridor = true): { w: TestWorld; face: TileIndex; contents: VaultContent[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const [x0, y0, z0, x1, y1, z1] = [50, 40, Z - 1, 56, 46, Z + 2];
  const floors: TileIndex[] = [];
  for (let z = z0; z <= z1; z += 1) for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
    const shell = x === x0 || x === x1 || y === y0 || y === y1 || z === z0 || z === z1;
    const i = w.index(x, y, z);
    w.carve(i, shell ? TileKind.Wall : z === z0 + 1 ? TileKind.Floor : TileKind.Open, shell || z === z0 + 1 ? WARD : 0);
    if (!shell && z === z0 + 1) floors.push(i);
  }
  const contents = drawTreasure(registry, new RngStream(seed.length * 7919 + seed.charCodeAt(seed.length - 1)), floors);
  (w.game.world.scheduler.byId('03') as TerrainSystem).core.vaults.push(vaultState({ kind: 'treasure', x0, y0, z0, x1, y1, z1, contents }));
  if (corridor) {
    w.digRoom(36, 40, Z, 14, 7);
    for (let x = 36; x < 50; x += 1) for (let y = 40; y < 47; y += 1) w.discover(w.index(x, y, Z));
  }
  return { w, face: w.index(50, 43, Z), contents };
}

function miner(w: TestWorld, metal: string | null, skill = 0): EntityId {
  const at = w.index(38, 43, Z);
  const dwarf = w.spawnDwarf({ at, skills: { mining: skill } });
  for (const name of registry.table('labors').ids()) w.setLabor(dwarf, name, name === 'mining');
  if (metal !== null) {
    const pick = w.spawnItem('pick', metal, at);
    w.game.world.services.items!.attachToCarrier(pick, dwarf);
    w.game.world.entities.add(dwarf, C.Worker, { ...w.game.world.entities.get(dwarf, C.Worker)!, toolId: pick });
  }
  return dwarf;
}

/** What lies in the vault's chamber now, and its worth. */
function laid(w: TestWorld): { n: number; worth: number } {
  let n = 0;
  let total = 0;
  for (const id of w.game.world.entities.with(C.Item, C.Position)) {
    const p = w.game.world.entities.get(id, C.Position)!;
    if (p.x < 51 || p.x > 55 || p.y < 41 || p.y > 45) continue;
    const it = w.game.world.entities.get(id, C.Item)!;
    const row = items.byIndex(it.type)!;
    // A blast's stone scattered into the chamber is not the treasure.
    if (row.id === 'raw_stone') continue;
    n += it.count;
    total += itemValue(materials.byIndex(it.material)!.value, row.mult, it.quality, row.quality, it.count, 0, isCraftCategory(row.category));
  }
  return { n, worth: total };
}

function renownEarned(w: TestWorld): number {
  return (w.game.world.scheduler.byId('18') as ThreatsSystem).serialize().renownEarned ?? 0;
}

function trial(variant: string, i: number): Record<string, unknown> {
  const seed = `t831-arena-${variant}-${i}`;
  if (variant === 'pick' || variant === 'iron') {
    const { w, face, contents } = vaultWorld(seed);
    miner(w, variant === 'pick' ? 'deepsilver' : 'iron');
    w.step(1);
    if (!w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [face], priority: 5 }).ok) throw new Error('designate');
    const jobs = w.readers.of<JobsReader>('11');
    let worked = 0;
    const start = w.tick;
    for (let t = 0; t < 4000 && w.events('VaultOpened').length === 0; t += 1) {
      w.step(1);
      if (jobs.list().find((j) => j.target.ref === face)?.state === 'working') worked += 1;
    }
    const job = jobs.list().find((j) => j.target.ref === face);
    const got = laid(w);
    return { variant, trial: i, opened: w.events('VaultOpened').length, found: w.events('VaultFound').length, ticks: w.tick - start, worked,
      blocked: job?.blockedReason ?? null, dug: w.map.kindAt(face) !== TileKind.Wall, drawn: contents.reduce((s, c) => s + c.count, 0),
      laid: got.n, drawnWorth: worth(contents), laidWorth: got.worth, renownEarned: renownEarned(w) };
  }
  if (variant === 'keg') {
    const { w, face, contents } = vaultWorld(seed);
    miner(w, null, 5);
    w.spawnItem('powder_keg', 'blasting_powder', w.index(37, 41, Z));
    w.step(1);
    if (!w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3, kegs: 1 }).ok) throw new Error('designate');
    const start = w.tick;
    for (let t = 0; t < 6000 && w.events('VaultOpened').length === 0 && w.events('ChargeMisfired').length === 0; t += 1) w.step(1);
    w.step(2);
    const got = laid(w);
    return { variant, trial: i, opened: w.events('VaultOpened').length, misfired: w.events('ChargeMisfired').length, ticks: w.tick - start,
      drawn: contents.reduce((s, c) => s + c.count, 0), laid: got.n, drawnWorth: worth(contents), laidWorth: got.worth, renownEarned: renownEarned(w) };
  }
  // read3, read2: an engraver in a pocket beside the west face.
  const level = Number(variant.replace('read', ''));
  const { w } = vaultWorld(seed, false);
  const pocket = w.index(49, 43, Z);
  w.carve(pocket, TileKind.Floor);
  w.spawnDwarf({ at: pocket, skills: { engraving: level } });
  const start = w.tick;
  for (let t = 0; t < 600 && w.events('VaultCarvingRead').length === 0; t += 1) w.step(1);
  return { variant, trial: i, found: w.events('VaultFound').length, read: w.events('VaultCarvingRead').length, ticks: w.tick - start };
}

function summarise(variant: string, rows: Record<string, unknown>[]): string {
  const n = rows.length;
  const count = (k: string): number => rows.filter((r) => (r[k] as number) > 0 || r[k] === true).length;
  const mean = (k: string): number => Math.round(rows.reduce((s, r) => s + (r[k] as number), 0) / Math.max(1, n));
  if (variant === 'pick' || variant === 'iron') {
    return `${variant}: opened ${count('opened')}/${n}, dug ${count('dug')}, blocked no_tool ${rows.filter((r) => r['blocked'] === 'no_tool').length}, ` +
      `worked ${mean('worked')} ticks (to open ${mean('ticks')}), laid ${mean('laid')} of ${mean('drawn')} items, worth ${mean('laidWorth')} of ${mean('drawnWorth')}, renown earned ${mean('renownEarned')}`;
  }
  if (variant === 'keg') {
    return `keg: opened ${count('opened')}/${n}, misfired ${count('misfired')}, to open ${mean('ticks')} ticks, laid ${mean('laid')} of ${mean('drawn')} items, ` +
      `worth ${mean('laidWorth')} of ${mean('drawnWorth')}, renown earned ${mean('renownEarned')}`;
  }
  return `${variant}: found ${count('found')}/${n}, read ${count('read')}/${n}, in ${mean('ticks')} ticks`;
}

describe.skipIf(!RUN)('T-831 the vault arena', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    const summary: string[] = [];
    for (const v of VARIANTS) {
      const rows: Record<string, unknown>[] = [];
      if (v === 'placement') {
        summary.push(placement(rows));
      } else {
        for (let i = 0; i < N; i += 1) rows.push(trial(v, i));
        summary.push(summarise(v, rows));
      }
      for (const r of rows) appendFileSync(OUT, JSON.stringify(r) + '\n');
    }
    console.log(summary.join('\n'));
  }, 14_400_000);
});
