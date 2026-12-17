/**
 * T-832: the vault kinds arena (`03-terrain-and-mining.md` § Sealed vaults; 18 § Cavern monsters, a
 * king's tomb's guardian, and § The Deep, a Hollow vault). A measurement, not a gate: it runs only
 * with `T832_ARENA=1`, writes one JSON row a trial to `T832_OUT` (default
 * `.vite/t832-vault-kinds-arena.jsonl`) and prints a summary a variant. `T832_N` trials a variant
 * (default 24), `T832_VARIANTS` the variants (comma-separated; default all).
 *
 * The flat test map through the real tick loop: a 5 × 5 vault laid by hand at z 24–27 (its floor at
 * 25) of the kind, holding what stage 10a's rules make of a treasure drawn for the trial, and a
 * corridor dug to its west face at z 25, 10 tiles long, a dead end.
 *   `<way>-<kind>`: a miner opens it, `way` one of
 *     `pick` — digging the face with a deepsilver pick;
 *     `keg`  — a miner of mining skill 5 packing one keg against the face;
 *     `rune` — a miner setting a burst rune in the face, facing east;
 *   then 1,500 ticks: what was laid, the miner's fate, the guardian's, the water's reach, the Hollow.
 *   `roof-drowned`: a drowned vault opened from a room on its roof (its middle roof tile dug away).
 *   `fight-<guardian>-<n>`: a tomb of that guardian opened by hand with `n` proficient (10) soldiers in
 *     steel (spear, helm, mail shirt, greaves) stationed in the corridor; up to 3,000 ticks.
 *
 *   T832_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t832_vault_kinds_arena.test.ts
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { RngStream } from '@core/rng';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { isCraftCategory, itemValue } from '@systems/items/value';
import { vaultState, type TerrainSystem } from '@systems/terrain';
import { drawTreasure, kindContents, type VaultContent, type VaultKind } from '@systems/terrain/generate/vaults';
import type { ThreatsReader } from '@systems/threats';
import { TestWorld } from '../scenarios/test-world';
import { equip, makeSquad, standing } from '../scenarios/wild-squad-arena';

const RUN = process.env['T832_ARENA'] === '1';
const OUT = process.env['T832_OUT'] ?? '.vite/t832-vault-kinds-arena.jsonl';
const N = Number(process.env['T832_N'] ?? 24);
const KINDS: VaultKind[] = ['treasure', 'tomb', 'drowned', 'hollow'];
const ALL = [...['pick', 'keg', 'rune'].flatMap((way) => KINDS.map((k) => `${way}-${k}`)), 'roof-drowned',
  'fight-blind_stalker-3', 'fight-vault_warden-3', 'fight-vault_warden-6'];
const VARIANTS = (process.env['T832_VARIANTS'] ?? ALL.join(',')).split(',');
const Z = 25;
const registry = contentRegistry();
const materials = registry.table<{ id: string; value: number }>('materials');
const items = registry.table<{ id: string; mult: number; quality: boolean; category: string }>('items');
const species = registry.table<{ id: string }>('creatures');
const WARD = materials.index('wardstone');
const [X0, Y0, Z0, X1, Y1, Z1] = [50, 40, Z - 1, 56, 46, Z + 2];
const CENTRE = { x: 53, y: 43 };

function worth(contents: readonly VaultContent[]): number {
  return contents.reduce((sum, c) => {
    const row = items.byId(c.type)!;
    return sum + itemValue(materials.byId(c.material)!.value, row.mult, c.quality, row.quality, c.count, 0, isCraftCategory(row.category));
  }, 0);
}

/** The vault of `kind` and the corridor west of it (x 40–49 at y 43, a dead end). */
function vaultWorld(seed: string, kind: VaultKind, guardian?: string): { w: TestWorld; face: TileIndex; contents: VaultContent[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const floors: TileIndex[] = [];
  for (let z = Z0; z <= Z1; z += 1) for (let y = Y0; y <= Y1; y += 1) for (let x = X0; x <= X1; x += 1) {
    const shell = x === X0 || x === X1 || y === Y0 || y === Y1 || z === Z0 || z === Z1;
    const i = w.index(x, y, z);
    w.carve(i, shell ? TileKind.Wall : z === Z0 + 1 ? TileKind.Floor : TileKind.Open, shell || z === Z0 + 1 ? WARD : 0);
    if (!shell && z === Z0 + 1) floors.push(i);
  }
  const st = new RngStream(seed.length * 7919 + seed.charCodeAt(seed.length - 1) * 31 + seed.charCodeAt(seed.length - 2));
  const box = { x0: X0, y0: Y0, z0: Z0, x1: X1, y1: Y1 };
  const contents = kindContents(w.map, registry, st, kind, drawTreasure(registry, st, floors), floors, box);
  const g = guardian ?? (kind === 'tomb' ? 'blind_stalker' : undefined);
  (w.game.world.scheduler.byId('03') as TerrainSystem).core.vaults.push(vaultState({ kind, x0: X0, y0: Y0, z0: Z0, x1: X1, y1: Y1, z1: Z1, contents, ...(g === undefined ? {} : { guardian: g }) }));
  w.digRoom(40, 43, Z, 10, 1);
  for (let x = 40; x < 50; x += 1) w.discover(w.index(x, 43, Z));
  return { w, face: w.index(X0, 43, Z), contents };
}

function fate(w: TestWorld, id: EntityId): string {
  const ent = w.game.world.entities;
  if (!ent.alive(id) || ent.get(id, C.Creature) === undefined) return 'dead';
  if (ent.get(id, C.Position) === undefined) return 'dead';
  return standing(w, id) ? 'standing' : 'down';
}

/** What lies in the chamber or the corridor, not raw stone, and its worth. */
function laid(w: TestWorld): { n: number; worth: number; relic: boolean } {
  let n = 0;
  let total = 0;
  let relic = false;
  for (const id of w.game.world.entities.with(C.Item, C.Position)) {
    const p = w.game.world.entities.get(id, C.Position)!;
    if (p.x < 40 || p.x > 55 || p.y < 41 || p.y > 45 || p.z < Z - 2 || p.z > Z + 1) continue;
    const it = w.game.world.entities.get(id, C.Item)!;
    const row = items.byIndex(it.type)!;
    if (row.id === 'raw_stone' || row.id === 'pick' || row.id === 'powder_keg') continue;
    if (it.carriedBy !== 0) continue;
    n += it.count;
    total += itemValue(materials.byIndex(it.material)!.value, row.mult, it.quality, row.quality, it.count, 0, isCraftCategory(row.category));
    if (it.name !== undefined) relic = true;
  }
  return { n, worth: total, relic };
}

function water(w: TestWorld): { corridor: number; chamber: number; reach: number; below: number } {
  let corridor = 0;
  let reach = 50;
  for (let x = 40; x < 50; x += 1) {
    const l = w.map.fluidLevelAt(w.index(x, 43, Z));
    corridor += l;
    if (l > 0) reach = Math.min(reach, x);
  }
  let chamber = 0;
  for (let z = Z; z <= Z + 1; z += 1) for (let y = 41; y <= 45; y += 1) for (let x = 51; x <= 55; x += 1) chamber += w.map.fluidLevelAt(w.index(x, y, z));
  let below = 0;
  for (let y = 40; y <= 46; y += 1) for (let x = 40; x <= 56; x += 1) below += w.map.fluidLevelAt(w.index(x, y, Z - 1)) + w.map.fluidLevelAt(w.index(x, y, Z - 2));
  return { corridor, chamber, reach: 50 - reach, below };
}

function guardianOf(w: TestWorld, sp: string): EntityId {
  const s = species.index(sp);
  return w.game.world.entities.with(C.Creature).find((id) => w.game.world.entities.get(id, C.Creature)!.species === s && w.game.world.entities.alive(id)) ?? 0;
}

function opening(way: string, kind: VaultKind, i: number): Record<string, unknown> {
  const seed = `t832-arena-${way}-${kind}-${i}`;
  const { w, face, contents } = vaultWorld(seed, kind);
  const at = w.index(42, 43, Z);
  const miner = w.spawnDwarf({ at, skills: { mining: way === 'pick' ? 0 : 5 } });
  for (const name of registry.table('labors').ids()) w.setLabor(miner, name, name === 'mining');
  for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const) w.setNeed(miner, need, 100);
  if (way === 'pick') {
    const pick = w.spawnItem('pick', 'deepsilver', at);
    w.game.world.services.items!.attachToCarrier(pick, miner);
    w.game.world.entities.add(miner, C.Worker, { ...w.game.world.entities.get(miner, C.Worker)!, toolId: pick });
  } else if (way === 'keg') {
    w.spawnItem('powder_keg', 'blasting_powder', w.index(41, 43, Z));
  } else {
    w.spawnItem('burst_rune', 'granite', w.index(41, 43, Z));
  }
  w.step(1);
  const threats = w.readers.of<ThreatsReader>('18');
  const pressure0 = threats.deepPressure();
  const cmd = way === 'pick' ? { type: 'Designate', kind: 'dig', tiles: [face], priority: 5 }
    : way === 'keg' ? { type: 'Designate', tiles: [face], kind: 'blast', priority: 3, kegs: 1 }
      : { type: 'Designate', tiles: [face], kind: 'blast', priority: 3, charge: 'rune', direction: 'e' };
  if (!w.game.world.applyCommand(cmd as never).ok) throw new Error(`designate ${way}`);
  const start = w.tick;
  for (let t = 0; t < 6000 && w.events('VaultOpened').length === 0 && w.events('ChargeMisfired').length === 0; t += 1) w.step(1);
  const openedAt = w.events('VaultOpened').length > 0 ? w.tick : -1;
  w.step(3);
  const got0 = laid(w);
  const water0 = water(w);
  const guardianId = kind === 'tomb' ? guardianOf(w, 'blind_stalker') : 0;
  w.step(1500);
  const got = laid(w);
  const wet = water(w);
  const born = threats.hollowBorn();
  return {
    // A misfire may open it anyway: opened is any opening by the end.
    variant: `${way}-${kind}`, trial: i, opened: w.events('VaultOpened').length > 0, openedByMisfire: openedAt < 0 && w.events('VaultOpened').length > 0,
    minerCause: String(w.events('CreatureDied').find((e) => e['id'] === miner)?.['cause'] ?? ''), misfired: w.events('ChargeMisfired').length > 0, ticks: openedAt < 0 ? -1 : openedAt - start,
    drawnWorth: worth(contents), laidWorth: got0.worth, laidAfter: got.worth, relic: got0.relic, miner: fate(w, miner),
    minerHurtBy: w.events('AttackResolved').filter((e) => e['defenderId'] === miner && e['outcome'] === 'hit').length,
    guardian: guardianId === 0 ? null : fate(w, guardianId),
    water0: water0.chamber, corridor: wet.corridor, reach: wet.reach, chamberLeft: wet.chamber, below: wet.below,
    pressure: threats.deepPressure() - pressure0, emerged: w.events('MonsterEmerged').length, hollowBorn: born.length,
    stirred: w.events('DeepStirred').length,
  };
}

function roof(i: number): Record<string, unknown> {
  const { w } = vaultWorld(`t832-arena-roof-${i}`, 'drowned');
  // A room on the vault's roof, its middle roof tile dug away (a channel's work).
  w.digRoom(50, 40, Z + 3, 7, 7);
  for (let y = 40; y <= 46; y += 1) for (let x = 50; x <= 56; x += 1) w.discover(w.index(x, y, Z + 3));
  const dwarf = w.spawnDwarf({ at: w.index(51, 41, Z + 3) });
  w.step(1);
  const hole = w.index(CENTRE.x, CENTRE.y, Z + 2);
  const core = (w.game.world.scheduler.byId('03') as TerrainSystem).core;
  core.setKind(hole, TileKind.Open, 0);
  core.discoverAround(hole);
  w.step(1503);
  let room = 0;
  for (let y = 40; y <= 46; y += 1) for (let x = 50; x <= 56; x += 1) room += w.map.fluidLevelAt(w.index(x, y, Z + 3)) + w.map.fluidLevelAt(w.index(x, y, Z + 2));
  return { variant: 'roof-drowned', trial: i, opened: w.events('VaultOpened').length > 0, roomWater: room, chamberLeft: water(w).chamber, dwarf: fate(w, dwarf) };
}

function fight(guardian: string, n: number, i: number): Record<string, unknown> {
  const { w, face } = vaultWorld(`t832-arena-fight-${guardian}-${n}-${i}`, 'tomb', guardian);
  const L = 10;
  const soldiers: EntityId[] = [];
  for (let k = 0; k < n; k += 1) soldiers.push(w.spawnDwarf({ at: w.index(43 + (k % 6), 43, Z), skills: { spear: L, shield: L, dodge: L, armor_use: L } }));
  makeSquad(w, 'Tomb guard', soldiers, false, w.index(46, 43, Z));
  w.step(1);
  for (const id of soldiers) {
    const p = w.game.world.entities.get(id, C.Position)!;
    equip(w, id, w.index(p.x, p.y, p.z), { weapon: ['spear', 'steel'], head: ['helm', 'steel'], body: ['mail_shirt', 'steel'], legs: ['greaves', 'steel'] });
  }
  for (const id of soldiers) for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const) w.setNeed(id, need, 100);
  w.carve(face, TileKind.Floor, WARD);
  (w.game.world.scheduler.byId('03') as TerrainSystem).core.discoverAround(face);
  w.step(3);
  const g = guardianOf(w, guardian);
  const start = w.tick;
  let killedAt = -1;
  for (let t = 0; t < 3000; t += 1) {
    w.step(1);
    if (killedAt < 0 && fate(w, g) !== 'standing') { killedAt = w.tick; break; }
    if (soldiers.every((s) => fate(w, s) !== 'standing')) break;
  }
  w.step(100);
  return {
    variant: `fight-${guardian}-${n}`, trial: i, guardian: fate(w, g), ticks: killedAt < 0 ? -1 : killedAt - start,
    dead: soldiers.filter((s) => fate(w, s) === 'dead').length, down: soldiers.filter((s) => fate(w, s) === 'down').length,
  };
}

function summarise(variant: string, rows: Record<string, unknown>[]): string {
  const n = rows.length;
  const cnt = (f: (r: Record<string, unknown>) => boolean): number => rows.filter(f).length;
  const mean = (k: string, f: (r: Record<string, unknown>) => boolean = () => true): number => {
    const sel = rows.filter(f);
    return Math.round(sel.reduce((s, r) => s + (r[k] as number), 0) / Math.max(1, sel.length));
  };
  if (variant === 'roof-drowned') return `roof-drowned: opened ${cnt((r) => r['opened'] === true)}/${n}, water in the room ${mean('roomWater')}, left in the chamber ${mean('chamberLeft')} of 350, dwarf dead ${cnt((r) => r['dwarf'] === 'dead')}`;
  if (variant.startsWith('fight-')) {
    return `${variant}: guardian down or dead ${cnt((r) => r['guardian'] !== 'standing')}/${n} in ${mean('ticks', (r) => (r['ticks'] as number) >= 0)} ticks; soldiers dead ${mean('dead')}·mean (${cnt((r) => (r['dead'] as number) > 0)} trials with a death), down ${cnt((r) => (r['down'] as number) > 0)} trials`;
  }
  const opened = (r: Record<string, unknown>): boolean => r['opened'] === true;
  const kind = variant.split('-')[1];
  const base = `${variant}: opened ${cnt(opened)}/${n} (misfired ${cnt((r) => r['misfired'] === true)}, of which opened ${cnt((r) => r['openedByMisfire'] === true)}) in ${mean('ticks', (r) => (r['ticks'] as number) >= 0)} ticks; laid ${mean('laidWorth', opened)} of ${mean('drawnWorth', opened)} marks; miner dead ${cnt((r) => r['miner'] === 'dead')} (${[...new Set(rows.map((r) => String(r['minerCause'] ?? '')).filter((c) => c !== ''))].join(', ')}), down ${cnt((r) => r['miner'] === 'down')}`;
  if (kind === 'tomb') return `${base}; relic laid ${cnt((r) => r['relic'] === true)}; guardian standing after 1,500 ticks ${cnt((r) => r['guardian'] === 'standing')}, miner hit ${mean('minerHurtBy', opened)} times`;
  if (kind === 'drowned') return `${base}; water: ${mean('water0', opened)} in the chamber on opening, after 1,500 ticks ${mean('corridor', opened)} in the corridor reaching ${mean('reach', opened)} tiles, ${mean('below', opened)} below, ${mean('chamberLeft', opened)} left`;
  if (kind === 'hollow') return `${base}; pressure +${mean('pressure', opened)}, stirred ${cnt((r) => (r['stirred'] as number) > 0)}, emergences ${mean('emerged', opened)}, Hollow-born living after 1,500 ticks ${mean('hollowBorn', opened)}`;
  return base;
}

describe.skipIf(!RUN)('T-832 the vault kinds arena', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    const summary: string[] = [];
    for (const v of VARIANTS) {
      const rows: Record<string, unknown>[] = [];
      for (let i = 0; i < N; i += 1) {
        if (v === 'roof-drowned') rows.push(roof(i));
        else if (v.startsWith('fight-')) {
          const [, g, k] = v.split('-');
          rows.push(fight(g!, Number(k), i));
        } else {
          const [way, kind] = v.split('-');
          rows.push(opening(way!, kind as VaultKind, i));
        }
        appendFileSync(OUT, JSON.stringify(rows[rows.length - 1]) + '\n');
      }
      summary.push(summarise(v, rows));
      console.log(summary[summary.length - 1]);
    }
    console.log(summary.join('\n'));
  }, 18_000_000);
});
