/**
 * Play-test 35: 69 of a season's 110 alerts were "Miasma spreads.", one for each heap and with nothing
 * named. The hall has one line a day, with a count, and rot that lies beside the miasma's new tiles is
 * named (24 § Announcements and the log, Miasma).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsReader } from '@systems/items';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

function rotting() {
  const w = new TestWorld({ seed: 'miasma-one-line', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let y = 9; y <= 22; y += 1) for (let x = 9; x <= 22; x += 1) {
    w.discover(w.index(x, y, Z));
    // Under a roof: miasma in the open harms nobody and has no line.
    w.map.setFlag(w.index(x, y, Z), TileFlag.Outdoor, false);
  }
  for (let k = 0; k < 40; k += 1) w.spawnDwarf({ at: w.index(40, 40, Z) });
  const log = new AnnouncementLog(strings, w.game.registry, { miasmaAdvised: true });
  log.register(w.game.world.registrations.announcements);
  const heap = (tile: TileIndex, material: string, n: number): void => {
    const id = w.spawnItem('raw_meat', material, tile, n);
    w.game.world.entities.add(id, C.Item, { ...w.game.world.entities.get(id, C.Item)!, rotStage: 2 });
  };
  const spread = (tile: TileIndex, tick: number) => log.announce({ type: 'MiasmaSpread', tiles: [tile] } as GameEvent, w.readers, tick);
  return { w, log, heap, spread };
}

describe('T-1550 miasma-one-line', () => {
  it('heap after heap on one day is one line with a count, of the day\'s first place; none for the open', () => {
    const { w, log, heap, spread } = rotting();
    w.zone('stockpile', [10, 12, 14].map((x) => w.index(x, 10, Z)));
    w.zone('stockpile', [w.index(20, 20, Z)]);
    heap(w.index(10, 10, Z), 'boar_meat', 3);
    heap(w.index(12, 10, Z), 'deer_meat', 5);
    heap(w.index(14, 10, Z), 'boar_meat', 7);
    heap(w.index(20, 20, Z), 'boar_meat', 2);
    expect(spread(w.index(10, 10, Z), 100)?.folded).toBeUndefined();
    // No news, so no flash and no pause: the line grows.
    expect(spread(w.index(12, 10, Z), 200)?.folded).toBe(true);
    expect(spread(w.index(14, 10, Z), 300)?.folded).toBe(true);
    expect(spread(w.index(20, 20, Z), 400)).toBeNull();
    // In the open, no line at all.
    heap(w.index(30, 30, Z), 'boar_meat', 9);
    w.discover(w.index(30, 30, Z));
    expect(spread(w.index(30, 30, Z), 3 * TICKS_PER_DAY)).toBeNull();
    expect(log.lines.map((l) => lineText(l, strings).replace(/ \([A-Za-z]+\)/, ''))).toEqual([
      '! Miasma spreads from 7 rotten boar meat in Stockpile #1. ×3',
    ]);
    // The next day the place's line goes on, marked with its days.
    spread(w.index(10, 10, Z), 100 + TICKS_PER_DAY);
    spread(w.index(12, 10, Z), 200 + TICKS_PER_DAY);
    expect(log.lines.length).toBe(1);
    expect(lineText(log.lines[0]!, strings)).toMatch(/^! Miasma spreads from 5 rotten deer meat in Stockpile #1.*\. \(2 days\)$/);
  });

  it('rot beside the new tiles is named, where the line said only "Miasma spreads."', () => {
    const { w, heap, spread } = rotting();
    w.zone('stockpile', [w.index(10, 10, Z)]);
    heap(w.index(10, 10, Z), 'boar_meat', 3);
    expect(spread(w.index(11, 10, Z), 100)?.line.text).toMatch(/^Miasma spreads from 3 rotten boar meat in Stockpile #1/);
  });

  it('play-test 65: a goblin that rots in the gate, with a Refuse stockpile and none for corpses, says what takes it away', () => {
    const { w, log, spread } = rotting();
    const pile = w.zone('stockpile', [w.index(20, 20, Z)]);
    w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: 'refuse' });
    const goblin = w.spawnCreature('gloam_archer', w.index(12, 12, Z), 'hostile:gloam');
    w.game.world.emit({ type: 'DamageDealt', defenderId: goblin, attackerId: 0, part: 'torso', damageType: 'edge', amount: 400 });
    w.until(() => (w.step(5), w.game.world.entities.with(C.Corpse).length > 0), 400);
    w.step(20);
    const body = w.game.world.entities.with(C.Corpse)[0]!;
    w.game.world.entities.add(body, C.Item, { ...w.game.world.entities.get(body, C.Item)!, rotStage: 2 });
    const at = w.game.world.entities.get(body, C.Position)!;
    const say = (tick: number): string => { spread(w.index(at.x, at.y, at.z), tick); return lineText(log.lines.at(-1)!, strings); };
    expect(say(100)).toMatch(/^! Miasma spreads from a rotting goblin archer corpse in .+\. No stockpile takes bodies: lay one outdoors, \[z\] \[s\], with the Corpses preset\.$/);
    // With a stockpile for it there is nothing to add.
    w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: 'corpses' });
    w.step(50);
    expect(say(100 + 20 * TICKS_PER_DAY)).not.toContain('No stockpile takes');
  });

  it('a goblin that rots in the gate because the stockpile for bodies is full says that there is no room', () => {
    const { w, log, spread } = rotting();
    const pile = w.zone('stockpile', [w.index(20, 20, Z)]);
    w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: 'corpses' });
    const fall = (x: number): EntityId => {
      const had = new Set(w.game.world.entities.with(C.Corpse));
      const goblin = w.spawnCreature('gloam_archer', w.index(x, x, Z), 'hostile:gloam');
      w.game.world.emit({ type: 'DamageDealt', defenderId: goblin, attackerId: 0, part: 'torso', damageType: 'edge', amount: 400 });
      w.until(() => (w.step(5), w.game.world.entities.with(C.Corpse).length > had.size), 400);
      const body = w.game.world.entities.with(C.Corpse).find((id) => !had.has(id))!;
      w.game.world.entities.add(body, C.Item, { ...w.game.world.entities.get(body, C.Item)!, rotStage: 2 });
      return body;
    };
    fall(20);
    const body = fall(12);
    w.step(50);
    expect(w.readers.of<ItemsReader>('13').haulState(body)).toBe('full');
    const at = w.game.world.entities.get(body, C.Position)!;
    spread(w.index(at.x, at.y, at.z), 100);
    expect(lineText(log.lines.at(-1)!, strings)).toMatch(/^! Miasma spreads from a rotting goblin archer corpse in .+\. No room for bodies: Stockpile #\d+ \(Corpses\) is full\. Make it larger\.$/);
  });
});
