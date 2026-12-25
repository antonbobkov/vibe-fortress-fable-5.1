/** T-1572: 18 § Great beasts: the rime wyrm, and the cold that goes about with it. */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import { FLUID_FROZEN_BIT } from '@core/map3d';
import type { MaterialsReader } from '@systems/materials';
import { BEAST_COLD_C } from '@systems/threats/constants';
import { beastComes, beastHall, HALL, POOL, Z } from '../../scenarios/beast-arena';

const AUTUMN = 2.5 * DAYS_PER_SEASON * TICKS_PER_DAY;

describe('the rime wyrm (18 § Great beasts)', () => {
  it('let be: it lies by the pool and freezes it, hurts nobody, and the cold goes with it', () => {
    const { w, door, dwarves } = beastHall({ seed: 't1572-rime', dwarves: 4, pool: true, startTick: AUTUMN });
    const heat = w.readers.of<MaterialsReader>('05');
    const pool = w.map.offset(w.index(POOL.x + 1, POOL.y + 1, Z), 0, 0, -1);
    const before = heat.temperatureAt(pool);
    const beast = beastComes(w, 'rime_wyrm');
    w.until(() => beast.party().state === 'loiter', 2 * TICKS_PER_DAY);
    w.step(60);
    expect(heat.temperatureAt(pool)).toBeLessThan(before - 15);
    expect(((w.map.fluid[pool] ?? 0) & FLUID_FROZEN_BIT) !== 0).toBe(true);
    // The hall's roof keeps it off.
    expect(heat.temperatureAt(w.index(HALL.x + 6, HALL.y + 2, Z))).toBeGreaterThan(-10);
    w.until(() => w.events('BeastLeft').length > 0, 6 * TICKS_PER_DAY);
    w.step(40);
    expect(w.events('BeastLeft')[0]).toMatchObject({ outcome: 'left', engaged: false, killed: 0 });
    expect(heat.temperatureAt(pool)).toBeGreaterThan(-15);
    expect(w.game.world.entities.get(door, C.Building)).toMatchObject({ state: 'built' });
    expect(dwarves.every((id) => w.game.world.entities.alive(id))).toBe(true);
  }, 120_000);

  it('slows whoever stands in its cold, and nobody beside a fire', () => {
    const { w } = beastHall({ seed: 't1572-rime-slow', pool: true, startTick: AUTUMN });
    const heat = w.readers.of<MaterialsReader>('05');
    const beast = beastComes(w, 'rime_wyrm');
    w.until(() => beast.party().state === 'loiter', 2 * TICKS_PER_DAY);
    const at = w.map.unpack(w.movement.tileOf(beast.id));
    const foe = w.spawnDwarf({ at: w.index(at.x - 7, at.y, Z) });
    w.step(25);
    expect(heat.temperatureAt(w.movement.tileOf(foe))).toBeLessThanOrEqual(BEAST_COLD_C);
    const slowed = (): boolean => w.game.world.entities.get(foe, C.Spellbound)?.effects.some((e) => e.kind === 'slow' && e.sourceId === beast.id && e.until > w.tick) === true;
    expect(slowed()).toBe(true);
    const p = w.map.unpack(w.movement.tileOf(foe));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) w.game.world.emit({ type: 'TileIgnited', tile: w.index(p.x + dx, p.y + dy, Z), dwarfId: 0, set: true } as never);
    w.step(20);
    expect(heat.temperatureAt(w.index(p.x, p.y, Z))).toBeGreaterThan(BEAST_COLD_C);
  }, 60_000);
});
