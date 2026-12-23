/**
 * T-1452: 13 recounts the item wealth and the furniture's at a load, at this build's values, as it
 * recounts its stock counts (`save-format.md` § Load procedure). `played-halls.deepholm` was made on
 * 2026-12-09, before T-1310..T-1318 doubled the crafts' `mult`; its saved sum was 36 marks short.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame, roundTrip } from '@app/game-save';
import { readJsonSection, readSave } from '@app/save-manager';
import { ItemsSystem } from '@systems/items';
import type { ItemsStateV1 } from '@systems/items/state';

async function load(name: string) {
  const blob = new Uint8Array(readFileSync(resolve(`test/fixtures/${name}.deepholm`)));
  const save = await readSave(blob);
  const systems = readJsonSection(save.section('systems') as never) as Record<string, { state: ItemsStateV1 }>;
  const saved = (systems['13'] as { state: ItemsStateV1 }).state;
  const { game } = await loadGame(blob);
  return { game, saved, items: game.world.scheduler.byId('13') as ItemsSystem };
}

describe('T-1452 a load recounts the wealth at this build\'s values', () => {
  it('an older save\'s item wealth equals the recount at once', async () => {
    const { items, saved } = await load('played-halls');
    expect(saved.wealthCached).not.toBe(items.core.recount().wealth);
    expect(items.core.wealth).toBe(items.core.recount().wealth);
  });

  it('a same-build save keeps its sums, and its round trip its world hash', async () => {
    const { game, items, saved } = await load('siege-late-p4');
    expect(items.core.wealth).toBe(saved.wealthCached);
    expect(items.core.buildingWealth).toBe(saved.buildingWealth);
    game.step(50);
    expect(roundTrip(game).game.hash()).toBe(game.hash());
  });
});
