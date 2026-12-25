/** T-1572: 18 § Great beasts: the rime wyrm, and the cold that goes about with it. */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import { FLUID_FROZEN_BIT, TileFlag, TileKind } from '@core/map3d';
import type { MaterialsReader } from '@systems/materials';
import { BEAST_COLD_C } from '@systems/threats/constants';
import { beastComes, beastHall, DOOR, HALL, POOL, Z } from '../../scenarios/beast-arena';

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

  it('lies by the water the hall uses, else the open water near it, and by the gate where that is ice', () => {
    const far = { x: 20, y: 40 };
    const lies = (seed: string, o: { fishing?: boolean; ice?: boolean }): { x: number; y: number } => {
      const { w } = beastHall({ seed, dwarves: 2, pool: true, startTick: AUTUMN });
      const dig = w.map.offset(w.index(far.x, far.y, Z), 0, 0, -1);
      w.carve(dig, TileKind.Floor);
      w.carve(w.index(far.x, far.y, Z), TileKind.Open);
      w.map.setFlag(dig, TileFlag.Outdoor, true);
      w.setFluid(dig, 7);
      if (o.fishing === true) w.zone('fishing', [w.index(far.x + 1, far.y, Z)]);
      if (o.ice === true) for (let i = 0; i < w.map.fluid.length; i += 1) if ((w.map.fluid[i] ?? 0) !== 0) w.map.fluid[i] = (w.map.fluid[i] ?? 0) | FLUID_FROZEN_BIT;
      const beast = beastComes(w, 'rime_wyrm');
      w.until(() => beast.party().state === 'loiter', 2 * TICKS_PER_DAY);
      w.step(300);
      expect(beast.party().state).toBe('loiter');
      return w.map.unpack(w.movement.tileOf(beast.id));
    };
    const off = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
    expect(off(lies('t1572-rime-near', {}), { x: POOL.x + 1, y: POOL.y + 1 })).toBeLessThanOrEqual(2);
    expect(off(lies('t1572-rime-fish', { fishing: true }), far)).toBeLessThanOrEqual(1);
    expect(off(lies('t1572-rime-ice', { ice: true }), DOOR)).toBeLessThanOrEqual(4);
  }, 120_000);
});
