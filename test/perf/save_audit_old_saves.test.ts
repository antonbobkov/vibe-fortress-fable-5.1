/**
 * Save audit (2026-12-22, reports/audits/2026-12-22-save-load.md), question 3: saves made by older
 * builds, with their own code, loaded by this one. For every `.deepholm` under SAVE_AUDIT_OLD_DIR:
 * the load (header, content match, any error), the fields this build's state has that the save's did
 * not (what the migration filled in, and with what), then SAVE_AUDIT_OLD_TICKS ticks of play with a
 * second load run beside it for the first 2400 (a migrated game must itself be deterministic), the
 * invariants, and a save of the result (a NaN or a class instance left by a migration throws there).
 *
 *   SAVE_AUDIT_OLD_DIR=<dir> npx vitest run -c vitest.perf.config.ts test/perf/save_audit_old_saves.test.ts
 *
 * The saves themselves were made by `save_audit_save_gen.test.ts` copied into a checkout of each older
 * commit (into its test/perf/); they are not kept in the repository.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { loadGame, gameSections, roundTrip } from '@app/game-save';
import { readSave, readJsonSection } from '@app/save-manager';
import { compressor } from '@platform/compress';
import { C } from '@core/components';
import { checkInvariants } from '../scenarios/invariants';
import { startShadow, type ShadowResult, groupDiffs } from '../scenarios/save-shadow';

const DIR = process.env['SAVE_AUDIT_OLD_DIR'] ?? '';
const TICKS = Number(process.env['SAVE_AUDIT_OLD_TICKS'] ?? 12_000);

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (name.endsWith('.deepholm')) out.push(path);
  }
  return out;
}

/** Paths present in `now` and absent in `before`, with the value `now` holds (the migration's default). */
function added(before: unknown, now: unknown, path: string, out: string[]): void {
  if (now === null || typeof now !== 'object' || Array.isArray(now) || ArrayBuffer.isView(now)) return;
  const b = (before !== null && typeof before === 'object' ? before : {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(now as Record<string, unknown>)) {
    if (!(k in b)) out.push(`${path}.${k} = ${JSON.stringify(v)?.slice(0, 80)}`);
    else added(b[k], v, `${path}.${k}`, out);
  }
}

const living = (game: ReturnType<typeof roundTrip>['game']): number =>
  game.world.entities.with(C.Labors).filter((id) => game.world.entities.get(id, C.Creature)?.faction === 'fortress').length;

describe('save audit: older saves', () => {
  it.skipIf(DIR !== '')('needs SAVE_AUDIT_OLD_DIR', () => {});
  for (const file of DIR === '' ? [] : files(DIR)) {
    it(`loads and plays ${file.slice(DIR.length)}`, async () => {
      const blob = new Uint8Array(readFileSync(file));
      const raw = await readSave(blob, compressor);
      const savedSystems = readJsonSection(raw.section('systems')!) as Record<string, { state: unknown }>;
      const loaded = await loadGame(blob, { compress: compressor });
      const game = loaded.game;
      const filled: string[] = [];
      for (const system of game.world.scheduler.inOrder()) added(savedSystems[system.id]?.state, system.serialize(), `systems.${system.id}`, filled);
      const before = living(game);
      let jobsDone = 0;
      game.world.onEvents((events) => { for (const e of events) if (e.type === 'JobCompleted') jobsDone += 1; });
      let shadow: ShadowResult | null = null;
      startShadow(game, { label: file, ticks: 2400, objects: false, onDone: (r) => { shadow = r; } });
      game.step(TICKS);
      const findings = checkInvariants(game);
      let resaveError = '';
      try {
        gameSections(game);
      } catch (error) {
        resaveError = error instanceof Error ? error.message : String(error);
      }
      const r = shadow as ShadowResult | null;
      console.log([
        `[save-audit-old] ${file.slice(DIR.length)}: v${loaded.header.gameVersion} format ${loaded.header.formatVersion} tick ${loaded.header.calendar.tick} content ${loaded.content.match}` +
          (loaded.content.missing.length > 0 ? ` missing ${loaded.content.missing.join(',')}` : ''),
        `    dwarves ${before} -> ${living(game)} after ${TICKS} ticks; jobs completed ${jobsDone}; invariants ${findings.length === 0 ? 'clean' : JSON.stringify(findings).slice(0, 400)}; resave ${resaveError === '' ? 'ok' : resaveError}`,
        `    loaded game run beside its own load: ${r === null ? 'not finished' : r.divergedAt === null ? `equal over ${r.ticks} ticks` : `DIVERGED at ${r.divergedAt}: ${r.diff.slice(0, 8).map((d) => `${d.path} ${d.what}`).join('; ')}`}`,
        `    fields the migration filled (${filled.length}):`,
        ...filled.map((f) => `      ${f}`),
        ...(r === null ? [] : groupDiffs(r.unrestoredAfterTick).map((g) => `      obj ${g.example}`)),
      ].join('\n'));
      expect(resaveError).toBe('');
    }, 1_800_000);
  }
});
