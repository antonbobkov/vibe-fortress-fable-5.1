/** T-1572: 18 § Great beasts: the roc, which takes the herd and dives. */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import { beastComes, beastHall, HALL, YARD, Z } from '../../scenarios/beast-arena';

describe('the roc (18 § Great beasts)', () => {
  it('let be: an animal a day, pastured before wild, four in all, and nobody hurt', () => {
    const { w, door, dwarves, goats } = beastHall({ seed: 't1572-roc', dwarves: 4, goats: 3, yard: 20 });
    const wild = (): number => w.spawnCreature('mountain_goat', w.index(YARD.x + 8, YARD.y - 3, Z), 'wild');
    const alive = (): number => goats.filter((id) => w.game.world.entities.alive(id)).length;
    beastComes(w, 'roc');
    const spared = wild();
    w.until(() => alive() === 2, TICKS_PER_DAY);
    expect(w.game.world.entities.alive(spared)).toBe(true);
    w.until(() => alive() === 0, 3 * TICKS_PER_DAY);
    w.until(() => w.tick % TICKS_PER_DAY === 0, TICKS_PER_DAY);
    wild();
    w.until(() => w.events('BeastLeft').length > 0, 3 * TICKS_PER_DAY);
    expect(w.events('BeastLeft')[0]).toMatchObject({ species: 'roc', outcome: 'sated', engaged: false, killed: 0, took: [{ what: 'animal', id: 'goat', count: 3 }, { what: 'animal', id: 'mountain_goat', count: 1 }] });
    expect(w.game.world.entities.get(door, C.Building)).toMatchObject({ state: 'built' });
    expect(dwarves.every((id) => w.game.world.entities.alive(id))).toBe(true);
    expect(w.events('AttackResolved')).toHaveLength(0);
  }, 120_000);

  it('struck: it comes down, strikes once, and hangs out of reach before it dives again', () => {
    const { w } = beastHall({ seed: 't1572-roc-struck' });
    const beast = beastComes(w, 'roc');
    const foe = w.spawnDwarf({ at: w.index(HALL.x + 6, HALL.y - 8, Z) });
    w.game.world.emit({ type: 'AttackResolved', attackerId: foe, defenderId: beast.id, outcome: 'missed', amount: 0 } as never);
    const hits = (): number => w.events('AttackResolved').filter((e) => e['attackerId'] === beast.id && e['outcome'] === 'hit').length;
    w.until(() => hits() === 1, TICKS_PER_DAY);
    w.step(20);
    expect(beast.party().beast?.up).toBeDefined();
    expect(w.map.kindAt(w.movement.tileOf(beast.id))).toBe(TileKind.Open);
    expect(hits()).toBe(1);
  }, 60_000);
});
