/** T-1571: 18 § Great beasts, A beast that flies: the hoard drake. */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { ItemsReader } from '@systems/items/reader';
import { beastComes, beastHall, HALL, YARD, Z } from '../../scenarios/beast-arena';
import type { TestWorld } from '../../scenarios/test-world';

const SILVER = contentRegistry().table<{ id: string }>('materials').index('silver');

/** The silver on the map, by whether a creature carries it. */
function silver(w: TestWorld): { lying: number; carried: number; each: number } {
  const items = w.readers.of<ItemsReader>('13');
  const out = { lying: 0, carried: 0, each: 0 };
  for (const id of w.game.world.entities.with(C.Item)) {
    const it = w.game.world.entities.get(id, C.Item)!;
    if (it.material !== SILVER) continue;
    out[it.carriedBy !== 0 ? 'carried' : 'lying'] += it.count;
    out.each = items.value(id) / it.count;
  }
  return out;
}

describe('the hoard drake (18 § Great beasts)', () => {
  it('let be: it takes a little silver and the goats, burns a workshop, goes under no roof and hurts nobody', () => {
    const { w, dwarves, goats } = beastHall({ seed: 't1571-unstruck', dwarves: 4, goats: 2, silver: [3, 30] });
    const bench = w.build('carpenter', w.index(YARD.x + 20, YARD.y - 4, Z), 'oak');
    const beast = beastComes(w, 'hoard_drake');
    let indoors = 0;
    for (let k = 0; k < 4 * TICKS_PER_DAY && w.events('BeastLeft').length === 0; k += 10) {
      w.step(10);
      const at = w.game.world.entities.alive(beast.id) ? w.movement.tileOf(beast.id) : -1;
      if (at >= 0 && !w.map.hasFlag(at, TileFlag.Outdoor)) indoors += 1;
    }
    expect(w.events('BeastLeft')[0]).toMatchObject({ species: 'hoard_drake', outcome: 'left', engaged: false, killed: 0 });
    w.step(20);
    expect(silver(w)).toMatchObject({ lying: 30, carried: 0 });
    expect(goats.some((id) => w.game.world.entities.alive(id))).toBe(false);
    expect(w.game.world.entities.get(bench, C.Building)?.state).not.toBe('built');
    expect(indoors).toBe(0);
    expect(dwarves.every((id) => w.game.world.entities.alive(id))).toBe(true);
    expect(w.events('AttackResolved').filter((e) => dwarves.includes(Number(e['defenderId'])))).toHaveLength(0);
  }, 120_000);

  it('a thousand marks of silver laid out sends it home the same day, with that and no more', () => {
    const { w, goats } = beastHall({ seed: 't1571-paid', goats: 2, silver: [90, 0] });
    beastComes(w, 'hoard_drake');
    w.until(() => w.events('BeastLeft').length > 0, TICKS_PER_DAY);
    expect(w.events('BeastLeft')[0]).toMatchObject({ outcome: 'sated' });
    const left = silver(w);
    const gone = (90 - left.lying) * left.each;
    expect(gone).toBeGreaterThanOrEqual(1000);
    expect(gone).toBeLessThan(1000 + left.each);
    expect(goats.every((id) => w.game.world.entities.alive(id))).toBe(true);
    expect(w.events('ThiefEscaped')).toHaveLength(0);
  }, 120_000);

  it('struck: it comes down, its breath lights the ground outside, and it drops what it took where it dies', () => {
    const { w } = beastHall({ seed: 't1571-struck', silver: [5, 0] });
    const beast = beastComes(w, 'hoard_drake');
    w.until(() => silver(w).carried === 5, TICKS_PER_DAY);
    const foe = w.spawnDwarf({ at: w.index(HALL.x + 6, HALL.y - 6, Z) });
    w.game.world.emit({ type: 'AttackResolved', attackerId: foe, defenderId: beast.id, outcome: 'missed', amount: 0 } as never);
    w.until(() => w.events('TileIgnited').length > 0, TICKS_PER_DAY);
    for (const e of w.events('TileIgnited')) expect(w.map.hasFlag(Number(e['tile']), TileFlag.Outdoor)).toBe(true);
    expect(w.map.kindAt(w.movement.tileOf(beast.id))).toBe(TileKind.Floor);
    w.game.world.emit({ type: 'DamageDealt', defenderId: beast.id, part: 'head', damageType: 'edge', amount: 9999, attackerId: foe, weaponId: 0 } as never);
    w.until(() => !w.game.world.entities.alive(beast.id), 200);
    w.until(() => w.events('BeastLeft').length > 0, 200);
    expect(w.events('BeastLeft')[0]).toMatchObject({ outcome: 'slain' });
    w.step(20);
    expect(silver(w)).toMatchObject({ lying: 5, carried: 0 });
  }, 120_000);

  it('a ridge across its way is flown over, both ways', () => {
    const { w } = beastHall({ seed: 't1571-ridge', silver: [2, 0] });
    for (let x = 0; x < w.map.w; x += 1) for (let z = Z; z < Z + 4; z += 1) for (const y of [20, 21]) w.carve(w.index(x, y, z), TileKind.Wall);
    w.step(1);
    beastComes(w, 'hoard_drake');
    w.until(() => silver(w).carried === 2, TICKS_PER_DAY);
    w.until(() => w.events('BeastLeft').length > 0, 3 * TICKS_PER_DAY);
    expect(w.events('BeastLeft')[0]).toMatchObject({ outcome: 'left' });
  }, 120_000);
});
