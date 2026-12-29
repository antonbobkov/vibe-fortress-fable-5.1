/**
 * What a player would see of a hall played on (reports/audits/2026-12-29-faults-halls.md): a saved hall runs on with the
 * log beside it, and what comes again and again is counted: a job made and dropped, a thing carried to and fro, a line told
 * over, a job that waits for days, a dwarf that stands still. It writes nothing to the world.
 *
 *   HALL_EYES=<dir or saves, comma-separated> HALL_EYES_DAYS=12 npx vitest run -c vitest.perf.config.ts test/perf/hall_eyes_probe.test.ts
 */
import { appendFileSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { loadGame } from '@app/game-save';
import { compressor } from '@platform/compress';
import { C, type Item } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { DwarvesReader } from '@systems/dwarves';
import type { JobsReader } from '@systems/jobs';
import type { ItemsReader } from '@systems/items';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { checkInvariants } from '../scenarios/invariants';
import { keymap, strings } from '../unit/ui/ui-fixture';

const FROM = (process.env['HALL_EYES'] ?? '').split(',').filter((f) => f !== '');
const DAYS = Number(process.env['HALL_EYES_DAYS'] ?? 12);
const OUT = process.env['HALL_EYES_OUT'] ?? '';
const files = FROM.flatMap((f) => (statSync(f).isDirectory() ? readdirSync(f).filter((n) => n.endsWith('.deepholm')).sort().map((n) => join(f, n)) : [f]));

const top = (m: Map<string, number>, least: number, n = 12): string[] => [...m].filter(([, k]) => k >= least).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v}x ${k}`);

describe('a hall watched as its player would', () => {
  it.skipIf(files.length > 0)('needs HALL_EYES', () => {});
  for (const file of files) {
    it(file, async () => {
      const { game } = await loadGame(new Uint8Array(readFileSync(file)), { compress: compressor });
      const { world } = game;
      const { readers } = world;
      const { registry } = game;
      const say = (id: EntityId): string => world.entities.get(id, C.Creature)?.name ?? `#${id}`;
      const host: FortressHost = {
        readers, registry, ui: defaultUiState(20), submit: () => {}, speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
        layout: () => computeLayout(120, 60, true), precondition: () => true, registeredPanels: () => world.registrations.panels, announcements: () => world.registrations.announcements,
        now: () => 0, prompt: () => {}, laborManager: () => {},
      } as FortressHost;
      const screen = new FortressScreen(host, keymap, strings);
      const jobs = readers.of<JobsReader>('11');
      const items = readers.of<ItemsReader>('13');
      const dwarves = readers.of<DwarvesReader>('10');
      const dropped = new Map<string, number>(); const made = new Map<string, number>(); const told = new Map<string, number>(); const carried = new Map<string, number>();
      const still = new Map<EntityId, { at: number; since: number; how: string }>(); const stood = new Map<string, number>();
      const keyOf = new Map<number, string>();
      let heard = 0;
      const typeName = (it: Item): string => registry.table<{ id: string }>('items').byIndex(it.type)?.id ?? '?';
      const inHands = new Map<EntityId, EntityId>();
      world.onEvents((events) => {
        screen.onEvents(events);
        for (const e of events) {
          if (e.type === 'JobCreated' || e.type === 'JobClaimed') { const j = jobs.peek(Number(e['jobId'])); if (j !== undefined) keyOf.set(j.id, j.key); }
          const key = `${String(e['jobType'])} ${keyOf.get(Number(e['jobId'])) ?? ''}`;
          if (e.type === 'JobCreated') made.set(key, (made.get(key) ?? 0) + 1);
          if (e.type === 'JobCancelled' || e.type === 'JobTurnedBack') { const k = `${key} (${e.type === 'JobTurnedBack' ? 'turned back ' : ''}${String(e['reason'])})`; dropped.set(k, (dropped.get(k) ?? 0) + 1); }
        }
      });
      const from = game.tick;
      const text: string[] = [];
      for (let t = 0; t < DAYS * TICKS_PER_DAY; t += 1) {
        game.step(1);
        if (t % 5 === 0) {
          for (const id of dwarves.list()) {
            const c = world.entities.get(id, C.Worker)?.carrying ?? 0;
            if (c !== 0 && inHands.get(id) !== c) { const it = world.entities.get(c, C.Item); if (it !== undefined) { const k = `${typeName(it)} #${c}`; carried.set(k, (carried.get(k) ?? 0) + 1); } }
            inHands.set(id, c);
          }
        }
        if (t % 50 === 0) {
          for (const id of dwarves.list()) {
            const at = items === undefined ? 0 : world.services.movement?.tileOf(id) ?? -1;
            const b = world.entities.get(id, C.Brain)?.behavior ?? '?';
            const s = still.get(id);
            if (s === undefined || s.at !== at || s.how !== b) still.set(id, { at, since: game.tick, how: b });
            else if (game.tick - s.since > TICKS_PER_DAY * 0.75 && world.entities.get(id, C.Brain)?.activity !== 'Sleeping') stood.set(`${say(id)} ${b} "${world.entities.get(id, C.Brain)?.activity ?? ''}" at ${at} job ${jobs.forWorker(id)?.key ?? '-'} (${world.entities.has(id, C.Patient) ? 'patient' : ''})`, game.tick - s.since);
          }
        }
        for (; heard < screen.log.lines.length; heard += 1) {
          const l = screen.log.lines[heard];
          if (l !== undefined) text.push(`d${((l.tick - from) / TICKS_PER_DAY).toFixed(1)} [${l.severity}] ${l.text}`);
        }
        if (screen.log.lines.length < heard) heard = screen.log.lines.length;
      }
      for (const l of text) { const k = l.replace(/^d[\d.]+ /, '').replace(/\d+/g, 'N'); told.set(k, (told.get(k) ?? 0) + 1); }
      const waits = jobs.list().filter((j) => j.state !== 'claimed' && game.tick - j.createdTick > 5 * TICKS_PER_DAY).map((j) => `${j.key} ${j.state} ${j.blockedReason ?? ''}`.replace(/\d+/g, 'N'));
      const byWait = new Map<string, number>(); for (const w of waits) byWait.set(w, (byWait.get(w) ?? 0) + 1);
      const report = [
        `=== ${file.split('/').slice(-2).join('/')} tick ${from}, ${DAYS} days, ${dwarves.list().length} dwarves`,
        ...top(dropped, Math.max(4, DAYS / 2)).map((l) => `  dropped ${l}`), ...top(made, DAYS + 1).map((l) => `  made    ${l}`), ...top(carried, 6).map((l) => `  carried ${l}`),
        ...top(told, 4).map((l) => `  told    ${l}`), ...top(stood, 1).map((l) => `  still   ${l}`), ...top(byWait, 1, 15).map((l) => `  waits   ${l}`),
        ...checkInvariants(game).slice(0, 8).map((f) => `  rule    ${JSON.stringify(f).slice(0, 300)}`),
      ].join('\n');
      console.log(report);
      if (OUT !== '') appendFileSync(OUT, `${report}\n--- log\n${text.join('\n')}\n`);
      expect(game.tick).toBeGreaterThan(from);
    }, 3_600_000);
  }
});
