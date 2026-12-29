/**
 * T-1848 (play-test 62): in a new hall the carpenter took the second pick and the best miner stood about, for the first week.
 * 02 § Arrival step 5, *Their tools*; 11 § Assignment, *Whose tool it is*.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { Command } from '@core/commands';
import type { EntityId } from '@core/types';
import { foundingTrades } from '@systems/embark/trades';
import { EmbarkSession } from '@systems/embark';
import { JOB_HOLD_TICKS } from '@systems/jobs/constants';
import type { ItemsReader } from '@systems/items';
import { FLAT_TEST_SURFACE_Z as Z, generatedSpec } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { TestWorld } from '../../scenarios/test-world';

/** The first day of a player: a stair four levels down, a hall at its foot, and the twenty nearest trees. */
function firstDay(seed: string) {
  const w = new TestWorld({ seed, world: 'local', spec: generatedSpec(seed), embark: 'default' });
  const { map } = w;
  const wagon = w.game.arrival!.wagon;
  const dwarves = w.game.arrival!.dwarves;
  const say = (cmd: object): boolean => w.game.world.applyCommand(cmd as Command).ok;
  let z = 0;
  let stair = false;
  let ox = wagon.x + 3;
  for (; !stair && ox < wagon.x + 20; ox += 1) {
    z = map.columnSurfaceZ(ox, wagon.y);
    stair = say({ type: 'DesignateStairwell', x: ox, y: wagon.y, zTop: z, zBottom: z - 4, priority: 5 });
  }
  const pile: number[] = [];
  for (let y = 4; y < 9; y += 1) for (let x = 0; x < 6; x += 1) pile.push(map.index(wagon.x + x, wagon.y + y, map.columnSurfaceZ(wagon.x + x, wagon.y + y)));
  const pileId = w.zone('stockpile', pile.filter((t) => map.kindAt(t) === TileKind.Floor && map.zOf(t) === map.zOf(pile[0]!)));
  say({ type: 'SetStockpileFilter', zoneId: pileId, filter: 'everything' });
  const tiles: number[] = [];
  for (let y = -9; y <= 9; y += 1) for (let x = 0; x < 19; x += 1) {
    const t = map.index(ox + x, wagon.y + y, z - 4);
    if (map.kindAt(t) === TileKind.Wall) tiles.push(t);
  }
  const hall = say({ type: 'Designate', kind: 'dig', priority: 5, tiles });
  const far = (t: number): number => Math.max(Math.abs(map.xOf(t) - wagon.x), Math.abs(map.yOf(t) - wagon.y));
  const trees: number[] = [];
  for (let y = 0; y < map.h; y += 1) for (let x = 0; x < map.w; x += 1) {
    const t = map.index(x, y, map.columnSurfaceZ(x, y));
    if (map.kindAt(t) === TileKind.Tree) trees.push(t);
  }
  trees.sort((a, b) => far(a) - far(b) || a - b);
  const wood = say({ type: 'Designate', kind: 'chop', priority: 5, tiles: trees.slice(0, 20) });
  return { w, dwarves, orders: { stair, hall, wood }, dug: () => tiles.filter((t) => map.kindAt(t) !== TileKind.Wall).length };
}

function holders(w: TestWorld, category: string): EntityId[] {
  const items = w.readers.of<ItemsReader>('13');
  return w.game.world.entities.with(C.Worker).filter((id) => {
    const held = w.game.world.entities.get(id, C.Worker)?.toolId ?? 0;
    return held !== 0 && items.categoryOf(items.get(held)?.type ?? 0) === category;
  });
}

describe('T-1848: the picks and the axe go to the right hands', () => {
  for (const seed of ['t1848-hall', 't1848-b']) it(`with no key pressed in Labors the two miners have the picks and the carpenter the axe (${seed})`, () => {
    const { w, dwarves, orders, dug } = firstDay(seed);
    expect(orders).toEqual({ stair: true, hall: true, wood: true });
    w.step(2 * TICKS_PER_DAY - (w.tick % TICKS_PER_DAY));
    expect(holders(w, 'tool/pick')).toEqual([dwarves[0], dwarves[1]]);
    expect(holders(w, 'tool/axe')).toEqual([dwarves[2]]);
    expect(dug()).toBeGreaterThan(0);
  });

  it('each party that comes ready made leaves the tool trades to its skilled hands', () => {
    const registry = contentRegistry();
    const left = (preset: string): string[][] => {
      const session = new EmbarkSession(registry, 't1848', 1);
      session.apply({ type: 'ApplyPreset', preset });
      const tools: Record<string, string[]> = { 'tool/pick': ['e_pick_iron', 'e_pick_copper'], 'tool/axe': ['e_axe_iron', 'e_axe_copper'] };
      return foundingTrades(registry, session.party, (category) => session.supplies.filter((l) => tools[category]!.includes(l.entry)).reduce((n, l) => n + l.count, 0));
    };
    expect(left('balanced')).toEqual([['woodcutting'], ['woodcutting'], ['mining'], ...Array.from({ length: 4 }, () => ['mining', 'woodcutting'])]);
    // Two picks and one miner: whoever is no woodcutter may take the second.
    expect(left('farmstead')).toEqual([...Array.from({ length: 5 }, () => ['woodcutting']), ['mining'], ['woodcutting']]);
    // Nobody is skilled at it: everybody does it.
    expect(foundingTrades(registry, [{ skills: { mining: 3 } }, { skills: {} }], () => 1)).toEqual([[], []]);
  });

  it('a dwarf whose Mining is turned off puts the pick down though he may fell; one with both labors on keeps it', () => {
    const w = new TestWorld({ seed: 't1848-off', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const [carpenter, both] = [w.spawnDwarf({ at: w.index(12, 10, Z) }), w.spawnDwarf({ at: w.index(14, 10, Z) })];
    const e = w.game.world.entities;
    for (const id of [carpenter, both]) {
      const at = e.get(id, C.Position)!;
      const pick = w.spawnItem('pick', 'iron', w.index(at.x, at.y, at.z));
      w.game.world.services.items!.attachToCarrier(pick, id);
      e.add(id, C.Worker, { ...e.get(id, C.Worker)!, toolId: pick });
    }
    w.setLabor(carpenter, 'mining', false);
    w.step(JOB_HOLD_TICKS + 20);
    expect(holders(w, 'tool/pick')).toEqual([both]);
    expect(w.readers.of<ItemsReader>('13').countAvailable({ category: 'tool/pick' })).toBe(1);
  });
});
