/**
 * Save audit probe (2026-12-22, reports/audits/2026-12-22-save-load.md): three-year seeds saved and
 * loaded at many points, each load run beside the unbroken game (`test/scenarios/save-shadow.ts`).
 *
 * Every SAVE_AUDIT_GRID_DAYS days, and at the first moments of each situation the audit asks about
 * (the wagon still being unloaded, a party of raiders or a siege on the map, a charge's fuse lit, a
 * caravan trading, a patient in hospital, a fight, water moving), the game is saved and loaded in
 * memory and the load is stepped beside it for SAVE_AUDIT_TICKS ticks with the script's commands,
 * its hash compared every 100 ticks (every tick for the first 20). Results go to
 * out/save-audit/<seed>.jsonl and the log.
 *
 *   SAVE_AUDIT_SEEDS=p4-3,p2-4 npx vitest run -c vitest.perf.config.ts test/perf/save_audit_probe.test.ts
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/save_audit_probe.test.ts -f perf_env="SAVE_AUDIT_SEEDS=p4-3"
 *
 * The small test (`SAVE_AUDIT_SMALL=1`) runs the busy flat-test fortress of core_save_roundtrip for
 * a quick check of the tools.
 */
import { mkdirSync, appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import type { ThreatsReader } from '@systems/threats/reader';
import type { TradeReader } from '@systems/trade';
import type { CombatReader } from '@systems/combat/reader';
import type { FluidsReader } from '@systems/fluids/reader';
import type { TerrainReader } from '@systems/terrain/reader';
import {
  playThreeYears,
  setupThreeYearsFortress,
  checkFortressWorkOrders,
  checkFortressRooms,
  checkFortressCaveFarm,
  checkFortressDefense,
  threeYearsWorld,
} from '../scenarios/three_years_fortress';
import { TestWorld } from '../scenarios/test-world';
import { prepareBusyFortress } from '../scenarios/core_save_roundtrip.scenario';
import { groupDiffs, startShadow, type Shadow, type ShadowResult } from '../scenarios/save-shadow';
import { gameHeader, gameSections, loadGame, saveGame } from '@app/game-save';
import { writeSave } from '@app/save-manager';
import { compressor, noCompressor } from '@platform/compress';
import type { HeadlessGame } from '@app/headless';

/** 4: the size of a big save and the time to write and read it (`persistence.md` § Autosave: serialize under 1 s). */
async function measureSave(game: HeadlessGame, label: string): Promise<Record<string, unknown>> {
  const ms = (t: bigint): number => Math.round(Number(process.hrtime.bigint() - t) / 1e4) / 100;
  let t = process.hrtime.bigint();
  const sections = gameSections(game);
  const serializeMs = ms(t);
  t = process.hrtime.bigint();
  const header = gameHeader(game, 'manual');
  const compressed = await writeSave(header, sections, compressor);
  const writeMs = ms(t);
  const raw = await saveGame(game, { kind: 'manual', compress: noCompressor });
  const bySection = sections.map((s) => ({ name: s.name, bytes: s.bytes.byteLength })).sort((a, b) => b.bytes - a.bytes);
  t = process.hrtime.bigint();
  const loaded = await loadGame(compressed, { registry: game.registry, compress: compressor });
  const loadMs = ms(t);
  const hashEqual = loaded.game.hash() === game.hash();
  const entities = game.world.entities.allIds().length;
  const out = { label, tick: game.tick, entities, compressed: compressor.available, compressedBytes: compressed.byteLength, rawBytes: raw.byteLength,
    serializeMs, writeMs, loadMs, hashEqual, sections: bySection.slice(0, 12) };
  console.log(`[save-audit] size ${JSON.stringify(out)}`);
  return out;
}

const SEEDS = (process.env['SAVE_AUDIT_SEEDS'] ?? '').split(',').filter((s) => s !== '');
const TICKS = Number(process.env['SAVE_AUDIT_TICKS'] ?? 2400);
const GRID_DAYS = Number(process.env['SAVE_AUDIT_GRID_DAYS'] ?? 14);
const YEARS = Number(process.env['SAVE_AUDIT_YEARS'] ?? 3);
/** Most saves of one situation per seed, and the fewest days between two. */
const PER_KIND = Number(process.env['SAVE_AUDIT_PER_KIND'] ?? 4);
const KIND_GAP_DAYS = 6;
const OUT = process.env['SAVE_AUDIT_OUT'] ?? 'out/save-audit';

function perilOf(seed: string): number {
  const m = /^p(\d)-/.exec(seed);
  return m === null ? 0 : Number(m[1]);
}

function summary(r: ShadowResult, objects: boolean): string {
  const head = `[save-audit] ${r.label} saved@${r.savedAt} ran ${r.ticks} roundTrip ${r.roundTripMs.toFixed(0)} ms: ` +
    (r.divergedAt === null ? 'EQUAL' : `DIVERGED at ${r.divergedAt} (last equal ${r.lastEqual})`) +
    (r.loadHashDiffers ? ' LOAD-HASH-DIFFERS' : '') + (r.commandMismatch === null ? '' : ` COMMAND ${r.commandMismatch}`);
  const lines = [head];
  if (r.divergedAt !== null) for (const d of r.diff.slice(0, 25)) lines.push(`    diff ${d.path}: ${d.what}`);
  const after = groupDiffs(r.unrestoredAfterTick);
  if (after.length > 0 && (objects || r.divergedAt !== null)) {
    lines.push(`    objects differing after one tick: ${after.length} fields`);
    for (const g of after.slice(0, 120)) lines.push(`      ${g.count}x ${g.example}`);
  }
  return lines.join('\n');
}

const SIZE_FILES = (process.env['SAVE_AUDIT_SIZE_FILES'] ?? '').split(',').filter((s) => s !== '');

describe('save audit probe', () => {
  it.skipIf(SIZE_FILES.length === 0)('the size and time of big saves (fixtures loaded, then saved and loaded again)', async () => {
    for (const file of SIZE_FILES) {
      const loaded = await loadGame(new Uint8Array(readFileSync(file)), { compress: compressor });
      // Twice: the first save and load pay for the code's warm-up.
      await measureSave(loaded.game, `${file} (cold)`);
      const out = await measureSave(loaded.game, file);
      expect(out['hashEqual']).toBe(true);
    }
  }, 600_000);

  it.skipIf(process.env['SAVE_AUDIT_SMALL'] !== '1')('the busy flat-test fortress: loads run beside it', () => {
    const w = new TestWorld({ seed: 'save-audit-small', world: 'flat-test', embark: 'default' });
    prepareBusyFortress(w);
    const results: ShadowResult[] = [];
    for (let k = 0; k < 3; k += 1) {
      w.step(300);
      let shadow: Shadow | null = startShadow(w.game, { label: `small-${k}`, ticks: 600, onDone: (r) => { results.push(r); console.log(summary(r, true)); } });
      while (!shadow.done) w.step(1);
      shadow = null;
    }
    expect(results.length).toBe(3);
  }, 600_000);

  for (const seed of SEEDS) {
    it(`three-years-${seed}: saved and loaded at many points`, async () => {
      mkdirSync(OUT, { recursive: true });
      const file = `${OUT}/${seed}.jsonl`;
      writeFileSync(file, '');
      const w = threeYearsWorld(`three-years-${seed}`, perilOf(seed));
      const state = setupThreeYearsFortress(w);
      let shadow: Shadow | null = null;
      const results: ShadowResult[] = [];
      const lastOfKind = new Map<string, number>();
      const objectPaths = new Map<string, { saves: number; example: string }>();
      const countOfKind = new Map<string, number>();
      let nextGrid = GRID_DAYS * TICKS_PER_DAY;
      const wagonTicks = [600, 1800, 3600];

      const start = (kind: string): void => {
        const label = `${seed}:${kind}@${w.tick}`;
        countOfKind.set(kind, (countOfKind.get(kind) ?? 0) + 1);
        lastOfKind.set(kind, w.tick);
        shadow = startShadow(w.game, {
          label, ticks: TICKS, onDone: (r) => {
            results.push(r);
            console.log(summary(r, results.length === 1));
            for (const g of groupDiffs(r.unrestoredAfterTick)) {
              const seen = objectPaths.get(g.path);
              if (seen === undefined) objectPaths.set(g.path, { saves: 1, example: g.example });
              else seen.saves += 1;
            }
            appendFileSync(file, JSON.stringify({ ...r, unrestored: groupDiffs(r.unrestored), unrestoredAfterTick: groupDiffs(r.unrestoredAfterTick) }) + '\n');
          },
        });
      };
      const wants = (kind: string): boolean => {
        if ((countOfKind.get(kind) ?? 0) >= PER_KIND) return false;
        const last = lastOfKind.get(kind);
        return last === undefined || w.tick - last >= KIND_GAP_DAYS * TICKS_PER_DAY;
      };
      /** The situation the game is in now, the rarest first; null when none is wanted. */
      const situation = (): string | null => {
        const r = w.readers;
        const terrain = r.of<TerrainReader>('03');
        if (wants('fuse') && terrain.charges().some((c) => c.litAt >= 0)) return 'fuse';
        if (wants('fuse-packed') && terrain.charges().length > 0) return 'fuse-packed';
        const trade = r.of<TradeReader>('20');
        if (wants('trade-session') && trade.session() !== null) return 'trade-session';
        const threats = r.of<ThreatsReader>('18');
        if (wants('raid') && threats.activeParties().length > 0) return 'raid';
        const entities = w.game.world.entities;
        if (wants('patient') && entities.with(C.Patient).length > 0) return 'patient';
        const combat = r.of<CombatReader>('16');
        if (wants('fight') && entities.with(C.Creature).some((id) => combat.targetOf(id) !== 0)) return 'fight';
        if (wants('caravan') && trade.activeCaravan() !== null) return 'caravan';
        if (wants('water') && r.of<FluidsReader>('04').activeCount() > 150) return 'water';
        return null;
      };
      const watch = (): void => {
        if (shadow !== null && !(shadow as Shadow).done) return;
        shadow = null;
        if (wagonTicks.length > 0 && w.tick >= (wagonTicks[0] as number)) {
          wagonTicks.shift();
          start('wagon');
          return;
        }
        if (w.tick >= nextGrid) {
          nextGrid += GRID_DAYS * TICKS_PER_DAY;
          start('grid');
          return;
        }
        const kind = situation();
        if (kind !== null) start(kind);
      };

      const bootstrap = 20 * TICKS_PER_DAY;
      while (w.tick < bootstrap) {
        playThreeYears(w, state, Math.min(100, bootstrap - w.tick), watch);
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
      }
      const total = YEARS * DAYS_PER_YEAR * TICKS_PER_DAY;
      while (w.tick < total) {
        playThreeYears(w, state, Math.min(300, total - w.tick), watch);
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
      }
      const open = shadow as Shadow | null;
      if (open !== null && !open.done) open.stop();
      writeFileSync(`${OUT}/${seed}-objects.txt`, [...objectPaths.entries()].sort((x, y) => y[1].saves - x[1].saves)
        .map(([path, g]) => `${g.saves}/${results.length} ${path}  e.g. ${g.example}`).join('\n') + '\n');
      writeFileSync(`${OUT}/${seed}-size.json`, JSON.stringify(await measureSave(w.game, seed), null, 2) + '\n');
      const diverged = results.filter((r) => r.divergedAt !== null || r.commandMismatch !== null);
      const kinds = [...countOfKind.entries()].map(([k, n]) => `${k}:${n}`).join(' ');
      console.log(`[save-audit] ${seed}: ${results.length} saves (${kinds}), ${diverged.length} diverged: ${diverged.map((r) => r.label).join(', ')}`);
      expect(results.length).toBeGreaterThan(0);
    }, 7_000_000);
  }
});
