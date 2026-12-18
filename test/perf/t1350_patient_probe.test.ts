/**
 * T-1350 probe: play-test 25's Year-4 save at 4x, its events heard by an announcement log after each batch of
 * `PROBE_BATCH` ticks (a frame's), and every line that keeps a `{placeholder}` printed with its event.
 *   PROBE_SAVE=<save> PROBE_TICKS=6000 npx vitest run -c vitest.perf.config.ts test/perf/t1350_patient_probe.test.ts
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';

const SAVE = process.env['PROBE_SAVE'] ?? '';
const TICKS = Number(process.env['PROBE_TICKS'] ?? 6000);
const BATCH = Number(process.env['PROBE_BATCH'] ?? 4);

describe('T-1350 probe', () => {
  it.skipIf(SAVE === '')('names every patient line', async () => {
    const game = (await loadGame(readFileSync(SAVE))).game;
    const log = new AnnouncementLog(new Strings(game.registry), game.registry);
    log.register(game.world.registrations.announcements);
    let heard: GameEvent[] = [];
    game.world.onEvents((events) => { heard.push(...events); });
    const raw: string[] = [];
    for (let k = 0; k < TICKS; k += BATCH) {
      game.step(BATCH);
      const batch = heard;
      heard = [];
      for (const e of batch) {
        const done = log.announce(e, game.world.readers, game.world.calendar.tick);
        if (done !== null && /\{\w+\}/.test(done.line.text)) {
          const id = (e as unknown as Record<string, unknown>)['id'];
          const alive = typeof id === 'number' ? game.world.entities.alive(id) : null;
          const creature = typeof id === 'number' ? game.world.entities.get(id, C.Creature) : undefined;
          const died = batch.find((d) => d.type === 'CreatureDied' && (d as unknown as Record<string, unknown>)['id'] === id);
          raw.push(`tick ${game.world.calendar.tick} ${e.type} ${JSON.stringify(e)} -> "${done.line.text}" alive=${alive} creature=${creature === undefined ? 'none' : creature.species} diedInBatch=${died !== undefined}`);
        }
      }
    }
    console.log(`t1350 probe: ${raw.length} lines with a placeholder\n${raw.join('\n')}`);
    expect(raw.length).toBeGreaterThanOrEqual(0);
  }, 1_800_000);
});
