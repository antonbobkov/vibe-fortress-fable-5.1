/** Errands that one rule begins and another calls off, on and on: a dwarf who stands there and never comes to it. */
import { describe, expect, it, vi } from 'vitest';
import { C } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { Activities } from '@systems/dwarves/activities';
import { G, hallOverCavern, TOP } from './hall-over-cavern';

describe('a drink in a cavern that is kept out of, for one in shelter', () => {
  /** A dwarf in the hall under the Hearth alarm, whose shelter reaches down a stair to the cavern, ale on the tiles given and a beast at the far end. */
  function sheltered(thirst: number, ...ale: (readonly [number, number, number])[]) {
    const { w, beast } = hallOverCavern();
    // The hearth hall is full, so he shelters outside it, by the stair.
    const others = w.readers.of<BuildingsReader>('14').hearthHallTiles().map((at) => w.spawnDwarf({ at }));
    const id = w.spawnDwarf({ at: w.index(12, 12, TOP) });
    for (const at of ale) w.spawnItem('drink', 'ale', w.index(...at), 5);
    w.step(1);
    const crawler = beast(57, 1, true);
    const at = w.index(57, 12, G);
    const cmd = (c: object): void => { expect(w.game.world.applyCommand(c as never)).toMatchObject({ ok: true }); };
    cmd({ type: 'KeepOutOfCavern', cavern: 1, on: true });
    cmd({ type: 'SetAlert', level: 'hearth' });
    for (const who of [id, ...others]) for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(who, need, 0);
    w.setNeed(id, 'thirst', thirst);
    const begun: TileIndex[] = [];
    const start = vi.spyOn(Activities.prototype, 'start');
    const run = (ticks: number): void => {
      for (let k = 0; k < ticks; k += 1) {
        start.mockClear();
        w.step(1);
        w.movement.teleport(crawler, at);
        start.mock.results.forEach((r, n) => { const [, who, need, b] = start.mock.calls[n]!; if (r.value === true && who === id && need === 'thirst') begun.push(b.targetTile); });
      }
      start.mockRestore();
    };
    const drunk = (): boolean => (w.game.world.entities.get(id, C.Needs)?.thirst ?? 100) < 40;
    return { w, id: id as EntityId, begun, run, drunk };
  }

  it('is left there while the thirst is not critical: he keeps to his shelter and begins nothing', () => {
    const { w, id, begun, run } = sheltered(56, [12, 12, G]);
    run(300);
    expect(begun).toEqual([]);
    expect(w.readers.of<{ activityText(id: EntityId): string }>('10').activityText(id)).toBe('Retreating');
  });

  it('is passed over for one farther off up here', () => {
    const { w, begun, run, drunk } = sheltered(56, [12, 12, G], [30, 12, TOP]);
    run(300);
    expect(new Set(begun)).toEqual(new Set([w.index(30, 12, TOP)]));
    // The word of the alarm has him choose once more.
    expect(begun.length).toBeLessThanOrEqual(2);
    expect(drunk()).toBe(true);
  });

  it('is gone for at a critical thirst only when there is none up here', () => {
    const up = sheltered(86, [12, 12, G], [40, 12, TOP]);
    up.run(300);
    expect(up.begun).toEqual([up.w.index(40, 12, TOP)]);
    expect(up.drunk()).toBe(true);
    const below = sheltered(86, [12, 12, G]);
    below.run(300);
    expect(below.begun).toEqual([below.w.index(12, 12, G)]);
    expect(below.drunk()).toBe(true);
  });
});
