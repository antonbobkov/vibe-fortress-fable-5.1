/**
 * T-832: T-802's six-year probe at peril 2, opening a vault in Year 4 (design "Deep Powder and Sealed
 * Vaults" § 7). A measurement, not a gate: it runs only with `T832_PROBE=1`.
 *
 * The three-year script for six years on `T832_SEED` (default `playtest-1126-p2`) at peril
 * `T832_PERIL` (default 2). On the first day of Year 4 (`T832_OPEN_DAY`, default 337) the map's first
 * vault is made a vault of `T832_KIND` (treasure, tomb, drowned or hollow; its contents drawn by stage
 * 10a's rules on a stream of the seed, its guardian by its depth) and a stair shaft is cut from the
 * ground above its middle down into its chamber, through the terrain API, so it opens. With
 * `T832_KIND=none` (the base) the same shaft stops on the vault's roof: everything the shaft brings
 * but the vault. Each year's threats, dwarf deaths, living and renown go to `out/t832/<seed>-<kind>.json`.
 *
 *   T832_PROBE=1 T832_KIND=tomb npx vitest run -c vitest.perf.config.ts test/perf/t832_vault_probe.test.ts
 */
import { describe, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import { RngStream } from '@core/rng';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { TerrainSystem } from '@systems/terrain';
import { drawTreasure, guardianOf, kindContents, type VaultKind } from '@systems/terrain/generate/vaults';
import type { ThreatsReader } from '@systems/threats/reader';
import type { TestWorld } from '../scenarios/test-world';
import { playThreeYears, setupThreeYearsFortress, threeYearsWorld, checkFortressWorkOrders, checkFortressRooms,
  checkFortressCaveFarm, checkFortressDefense } from '../scenarios/three_years_fortress';

const RUN = process.env['T832_PROBE'] === '1';
const SEED = process.env['T832_SEED'] ?? 'playtest-1126-p2';
const PERIL = Number(process.env['T832_PERIL'] ?? 2);
const KIND = (process.env['T832_KIND'] ?? 'none') as VaultKind | 'none';
const OPEN_DAY = Number(process.env['T832_OPEN_DAY'] ?? 3 * DAYS_PER_YEAR + 1);
const DAYS = Number(process.env['T832_DAYS'] ?? 6 * DAYS_PER_YEAR);
const OUT = 'out/t832';

interface YearRow {
  year: number; raids: number; sieges: number; siegeSizes: number[]; raidSizes: number[]; dwarfDeaths: number; living: number;
  renownEnd: number; renownMax: number; schedulePeril: number; deepPressure: number; hollowBorn: number; emergences: number;
  killedByVault: number; drowned: number;
}

/** The vault made `kind` and the shaft cut; returns what was done, for the log. */
function openVault(w: TestWorld, kind: VaultKind | 'none'): Record<string, unknown> {
  const core = (w.game.world.scheduler.byId('03') as TerrainSystem).core;
  const v = core.vaults[0];
  if (v === undefined) return { vault: 'none on this map' };
  const map = w.map;
  const cx = (v.x0 + v.x1) >> 1;
  const cy = (v.y0 + v.y1) >> 1;
  if (kind !== 'none') {
    const floors: TileIndex[] = [];
    for (let y = v.y0 + 1; y < v.y1; y += 1) for (let x = v.x0 + 1; x < v.x1; x += 1) floors.push(map.index(x, y, v.z0 + 1));
    const st = new RngStream(SEED.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 832));
    v.kind = kind;
    v.contents = kindContents(map, w.game.registry, st, kind, drawTreasure(w.game.registry, st, floors), floors, v);
    if (kind === 'tomb') v.guardian = guardianOf(v.z0);
    else delete v.guardian;
  }
  let ground = map.d - 1;
  while (ground > 0 && map.kindAt(map.index(cx, cy, ground)) === TileKind.Open) ground -= 1;
  const bottom = kind === 'none' ? v.z1 + 1 : v.z0 + 1;
  for (let z = ground; z >= bottom; z -= 1) {
    const i = map.index(cx, cy, z);
    core.setKind(i, z === ground ? TileKind.StairsDown : z === bottom ? TileKind.StairsUp : TileKind.StairsUpDown, map.materialAt(i));
    core.discoverAround(i);
  }
  return { vault: [v.x0, v.y0, v.z0, v.x1, v.y1, v.z1], kind: v.kind, guardian: v.guardian ?? null, ground, bottom, contents: v.contents.length };
}

function drive(): void {
  mkdirSync(OUT, { recursive: true });
  const w = threeYearsWorld(SEED, PERIL);
  const state = setupThreeYearsFortress(w);
  const rows: YearRow[] = [];
  const blank = (): Omit<YearRow, 'year' | 'living' | 'renownEnd' | 'schedulePeril' | 'deepPressure' | 'hollowBorn'> => ({
    raids: 0, sieges: 0, siegeSizes: [], raidSizes: [], dwarfDeaths: 0, renownMax: 0, emergences: 0, killedByVault: 0, drowned: 0,
  });
  let acc = blank();
  const ent = w.game.world.entities;
  const dwarfSpecies = w.game.registry.table('creatures').index('dwarf');
  const vaultCreatures = new Set<number>();
  let opened: Record<string, unknown> | null = null;
  w.game.world.onEvents((events) => {
    for (const e of events) {
      const r = e as unknown as Record<string, unknown>;
      if (e.type === 'CreatureDied' && r['faction'] === 'fortress' && r['species'] === dwarfSpecies) {
        acc.dwarfDeaths += 1;
        if (vaultCreatures.has(Number(r['killerId'] ?? 0))) acc.killedByVault += 1;
        if (r['cause'] === 'drowned') acc.drowned += 1;
      }
      if (e.type === 'RaidArrived') {
        if (r['kind'] === 'raid') { acc.raids += 1; acc.raidSizes.push(Number(r['size'])); }
        if (r['kind'] === 'siege') { acc.sieges += 1; acc.siegeSizes.push(Number(r['size'])); }
      }
      if (e.type === 'MonsterEmerged') {
        acc.emergences += 1;
        for (const id of (r['ids'] as number[]) ?? []) vaultCreatures.add(id);
      }
      if (e.type === 'VaultOpened' && opened !== null) opened['openedOnDay'] = Math.floor(w.tick / TICKS_PER_DAY);
    }
  });
  const threats = (): ThreatsReader => w.readers.of<ThreatsReader>('18');
  const t0 = Date.now();
  for (let day = 1; day <= DAYS; day++) {
    if (day === OPEN_DAY) {
      opened = openVault(w, KIND);
      console.log(`${SEED} ${KIND} day ${day}: ${JSON.stringify(opened)}`);
    }
    const end = day * TICKS_PER_DAY;
    while (w.tick < end) {
      playThreeYears(w, state, Math.min(day <= 20 ? 100 : 300, end - w.tick));
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }
    // A tomb's guardian is a vault creature too.
    if (opened !== null && KIND === 'tomb') {
      for (const id of ent.with(C.Hostile)) if (ent.get(id, C.Hostile)?.home !== undefined) vaultCreatures.add(id);
    }
    acc.renownMax = Math.max(acc.renownMax, threats().renown());
    if (day % DAYS_PER_YEAR === 0 || day === DAYS) {
      rows.push({
        year: Math.ceil(day / DAYS_PER_YEAR), ...acc,
        living: ent.with(C.Labors).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length,
        renownEnd: +threats().renown().toFixed(1), renownMax: +acc.renownMax.toFixed(1), schedulePeril: threats().schedulePeril(),
        deepPressure: threats().deepPressure(), hollowBorn: threats().hollowBorn().length,
      });
      acc = blank();
      console.log(`${SEED} p${PERIL} ${KIND} ${JSON.stringify(rows[rows.length - 1])} (${Math.round((Date.now() - t0) / 1000)} s)`);
      writeFileSync(`${OUT}/${SEED}-${KIND}.json`, JSON.stringify({ seed: SEED, peril: PERIL, kind: KIND, opened, rows }, null, 1));
    }
  }
}

describe.skipIf(!RUN)('T-832 the six-year vault probe', () => {
  it('six years, a vault opened in Year 4', () => drive(), 18_000_000);
});
