/**
 * T-829: the blast arena (`03-terrain-and-mining.md` § Blasting). A measurement, not a gate: it runs
 * only with `T829_ARENA=1` and writes one JSON row a trial to `T829_OUT` (default
 * `.vite/t829-blast-arena.jsonl`), then prints a summary a variant.
 *
 * Each trial is the flat test map through the real tick loop: a room at z 25, a miner of the
 * variant's mining skill with the charge's kegs at the far wall, a second dwarf idle near the face,
 * and a `blast` designated on the room's east wall. It runs until the blast (a charge's or a
 * misfire's), then a day more with no medic, and records the misfire, the packing and fuse times,
 * the dwarves' wounds and the tiles cleared. `T829_N` trials a variant (default 24).
 *
 *   T829_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t829_blast_arena.test.ts
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { fuseZone } from '@systems/terrain';
import { TestWorld } from '../scenarios/test-world';

const RUN = process.env['T829_ARENA'] === '1';
const OUT = process.env['T829_OUT'] ?? '.vite/t829-blast-arena.jsonl';
const N = Number(process.env['T829_N'] ?? 24);
const VARIANTS = (process.env['T829_VARIANTS'] ?? 'skill0:1,skill5:1,skill10:1,skill0:2,skill10:4').split(',');
const Z = 25;
const registry = contentRegistry();

interface Row {
  readonly variant: string;
  readonly trial: number;
  readonly skill: number;
  readonly kegs: number;
  readonly misfired: boolean;
  readonly slab: boolean;
  readonly packTicks: number;
  readonly waitTicks: number;
  readonly cleared: number;
  readonly minerDead: boolean;
  readonly minerDown: boolean;
  readonly minerHits: number;
  readonly bystanderHits: number;
  readonly bystanderDead: boolean;
  readonly inZoneAtLight: number;
  readonly stone: number;
  readonly collapsed: number;
  readonly minerCause: string;
  readonly minerDiedAfter: number;
  readonly minerDownAfter: number;
}

function trial(variant: string, skill: number, kegs: number, i: number): Row {
  const w = new TestWorld({ seed: `t829-arena-${variant}-${i}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(30, 40, Z, 18, 9);
  for (let x = 30; x < 48; x += 1) for (let y = 40; y < 49; y += 1) w.discover(w.index(x, y, Z));
  const miner = w.spawnDwarf({ at: w.index(32, 44, Z), skills: { mining: skill } });
  w.setLabor(miner, 'mining');
  const bystander = w.spawnDwarf({ at: w.index(45, 46, Z) });
  w.setLabor(bystander, 'mining', false);
  for (let k = 0; k < kegs; k += 1) w.spawnItem('powder_keg', 'blasting_powder', w.index(31, 41 + k, Z));
  const face = w.index(48, 44, Z);
  // A built wall on the rock two levels above the face, on a pillar the blast takes away.
  const pillarTop = w.index(48, 44, Z + 3);
  w.carve(pillarTop, TileKind.Open, 0);
  for (const n of w.map.neighbors6(pillarTop)) if (n !== w.index(48, 44, Z + 2)) w.carve(n, TileKind.Open, 0);
  const terrain = w.game.world.services.terrain;
  terrain.setKind(pillarTop, TileKind.Wall, registry.table('materials').index('granite'));
  terrain.setFlag(pillarTop, TileFlag.Constructed, true);
  w.step(1);
  const before = w.tick;
  if (!w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 2, kegs }).ok) throw new Error('designate');
  const zone = new Set(fuseZone(w.map, face, kegs));
  let packedAt = -1;
  let litAt = -1;
  let inZoneAtLight = 0;
  w.until((v) => {
    if (packedAt < 0 && v.events('ChargePacked').length > 0) packedAt = v.tick;
    if (litAt < 0 && v.events('FuseLit').length > 0) {
      litAt = v.tick;
      for (const id of [miner, bystander]) if (zone.has(v.movement.tileOf(id))) inZoneAtLight += 1;
    }
    return v.events('Blasted').length > 0;
  }, 6000);
  const blasted = w.events('Blasted')[0];
  const misfire = w.events('ChargeMisfired')[0];
  const stone = w.game.world.entities.with(C.Item).filter((id) => w.game.world.entities.get(id, C.Item)?.type === registry.table('items').index('raw_stone')).length;
  const health = w.readers.of<{ isConscious(id: EntityId): boolean }>('17');
  const blastTick = w.tick;
  let downAt = -1;
  let deadAt = -1;
  for (let t = 0; t < TICKS_PER_DAY; t += 10) {
    w.step(10);
    if (deadAt < 0 && !w.game.world.entities.alive(miner)) deadAt = w.tick - blastTick;
    if (downAt < 0 && deadAt < 0 && !health.isConscious(miner)) downAt = w.tick - blastTick;
  }
  const hits = (id: EntityId): number => w.events('DamageDealt').filter((e) => e['defenderId'] === id).length;
  return {
    variant, trial: i, skill, kegs,
    misfired: misfire !== undefined,
    slab: misfire?.['slab'] === true,
    packTicks: packedAt < 0 ? -1 : packedAt - before,
    waitTicks: packedAt >= 0 && litAt >= 0 ? litAt - packedAt : -1,
    cleared: Array.isArray(blasted?.['tiles']) ? (blasted['tiles'] as TileIndex[]).length : 0,
    minerDead: !w.game.world.entities.alive(miner),
    minerDown: w.game.world.entities.alive(miner) && !health.isConscious(miner),
    minerHits: hits(miner),
    bystanderHits: hits(bystander),
    bystanderDead: !w.game.world.entities.alive(bystander),
    inZoneAtLight,
    stone,
    collapsed: w.events('ConstructionCollapsed').length,
    minerCause: String(w.events('CreatureDied').find((e) => e['id'] === miner)?.['cause'] ?? ''),
    minerDiedAfter: deadAt,
    minerDownAfter: downAt,
  };
}

describe.skipIf(!RUN)('T-829 the blast arena', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    const summary: string[] = [];
    for (const v of VARIANTS) {
      const [name, kegsText] = v.split(':') as [string, string];
      const skill = Number(name.replace('skill', ''));
      const kegs = Number(kegsText);
      const rows: Row[] = [];
      for (let i = 0; i < N; i += 1) {
        const r = trial(`${name}-k${kegs}`, skill, kegs, i);
        rows.push(r);
        appendFileSync(OUT, JSON.stringify(r) + '\n');
      }
      const n = rows.length;
      const sum = (f: (r: Row) => number): number => rows.reduce((a, r) => a + f(r), 0);
      const ok = rows.filter((r) => !r.misfired);
      summary.push([
        `${name} kegs ${kegs}:`,
        `misfires ${sum((r) => (r.misfired ? 1 : 0))}/${n} (slab ${sum((r) => (r.slab ? 1 : 0))})`,
        `miner dead ${sum((r) => (r.minerDead ? 1 : 0))}, down ${sum((r) => (r.minerDown ? 1 : 0))}, hit in ${sum((r) => (r.minerHits > 0 ? 1 : 0))}`,
        `bystander hit ${sum((r) => (r.bystanderHits > 0 ? 1 : 0))}, dead ${sum((r) => (r.bystanderDead ? 1 : 0))}`,
        `pack ${ok.length === 0 ? '-' : Math.round(ok.reduce((a, r) => a + r.packTicks, 0) / ok.length)} ticks, wait to light ${ok.length === 0 ? '-' : Math.round(ok.reduce((a, r) => a + r.waitTicks, 0) / ok.length)}`,
        `in zone at light ${sum((r) => r.inZoneAtLight)}`,
        `cleared ${ok.length === 0 ? '-' : ok.reduce((a, r) => a + r.cleared, 0) / ok.length}, stone ${ok.length === 0 ? '-' : (ok.reduce((a, r) => a + r.stone, 0) / ok.length).toFixed(2)}`,
        `collapsed ${sum((r) => (r.collapsed > 0 ? 1 : 0))}`,
      ].join(' | '));
    }
    console.log(summary.join('\n'));
  }, 14_400_000);
});
