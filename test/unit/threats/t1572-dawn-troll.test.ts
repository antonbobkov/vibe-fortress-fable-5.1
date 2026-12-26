/** T-1572: 18 § Great beasts, By night: the dawn troll, its heap of stones, and the sun. */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import { beastComes, beastHall, YARD, Z } from '../../scenarios/beast-arena';
import type { TestWorld } from '../../scenarios/test-world';

/** An hour before the spring dusk. */
const EVENING = 18 * TICKS_PER_HOUR;
const buildingsOf = (w: TestWorld, id: string) => w.game.world.entities.with(C.Building).filter((b) => w.game.registry.table<{ id: string }>('buildings').byIndex(w.game.world.entities.get(b, C.Building)!.type)?.id === id);

const positionOf = (w: TestWorld, id: EntityId): number => { const p = w.game.world.entities.get(id, C.Position)!; return w.index(p.x, p.y, p.z); };

describe('the dawn troll (18 § Great beasts, By night)', () => {
  it('let be: breaks three things a night, sleeps the days under a heap nobody shifts, and is gone the third morning', () => {
    const { w, door, dwarves } = beastHall({ seed: 't1572-troll', dwarves: 4, startTick: EVENING });
    for (let k = 0; k < 8; k += 1) w.build('drying_rack', w.index(YARD.x + 2 * k - 6, YARD.y - 3, Z), 'oak');
    const beast = beastComes(w, 'dawn_troll');
    // It comes by day in this test, so it first digs in where it stands.
    w.until(() => w.events('BeastWentUnder').length > 0, TICKS_PER_DAY);
    expect(w.game.world.entities.has(beast.id, C.Position)).toBe(false);
    const heap = buildingsOf(w, 'troll_boulders')[0] as EntityId;
    expect(w.game.world.applyCommand({ type: 'DeconstructBuilding', buildingId: heap })).toMatchObject({ ok: false, reason: 'under_it' });
    w.until(() => w.events('BeastRose').length > 0, TICKS_PER_DAY);
    expect(w.game.world.entities.has(beast.id, C.Position)).toBe(true);
    expect(w.game.world.applyCommand({ type: 'DeconstructBuilding', buildingId: heap })).toMatchObject({ ok: true });
    w.until(() => w.events('BeastLeft').length > 0, 5 * TICKS_PER_DAY);
    expect(w.events('BeastLeft')[0]).toMatchObject({ outcome: 'left', engaged: false, killed: 0 });
    const broken = w.events('OutdoorWrecked');
    expect(broken.length).toBeGreaterThan(3);
    expect(broken.every((e) => e['how'] === 'broken' && e['buildingType'] === 'drying_rack')).toBe(true);
    expect(w.game.world.entities.get(door, C.Building)).toMatchObject({ state: 'built' });
    expect(w.events('AttackResolved')).toHaveLength(0);
    expect(dwarves.every((id) => w.game.world.entities.alive(id))).toBe(true);
  }, 120_000);

  it('goes on its last morning when the season has turned, and the sun with it', () => {
    // It comes two evenings before the spring, when the sun is up earlier.
    const { w } = beastHall({ seed: 't1572-troll-spring', startTick: (DAYS_PER_YEAR - 2) * TICKS_PER_DAY + EVENING });
    beastComes(w, 'dawn_troll');
    const { entities } = w.game.world;
    const until = entities.get(entities.with(C.Party).find((id) => entities.get(id, C.Party)?.beast !== undefined)!, C.Party)!.beast!.stayUntil;
    w.until(() => w.events('BeastLeft').length > 0, 8 * TICKS_PER_DAY);
    expect(w.events('BeastLeft')[0]).toMatchObject({ outcome: 'left' });
    expect(w.tick).toBeLessThan(until + TICKS_PER_DAY / 4);
  }, 120_000);

  it('built over all about, it never comes up again, and is gone when its days are over', () => {
    const { w } = beastHall({ seed: 't1572-troll-buried', startTick: EVENING });
    beastComes(w, 'dawn_troll');
    w.until(() => w.events('BeastWentUnder').length > 0, TICKS_PER_DAY);
    const { entities } = w.game.world;
    // As deep in the rock as nothing stands, in place of a yard full of walls.
    const visit = entities.get(entities.with(C.Party).find((id) => entities.get(id, C.Party)?.beast !== undefined)!, C.Party)!.beast!;
    visit.under = w.index(YARD.x, YARD.y, 3);
    w.until(() => w.events('BeastLeft').length > 0, 6 * TICKS_PER_DAY);
    expect(w.events('BeastRose')).toEqual([]);
    expect(w.events('BeastLeft')[0]).toMatchObject({ outcome: 'left' });
  }, 120_000);

  it('caught by the sunrise, held or senseless, it is a statue with its heartstone in it', () => {
    const { w } = beastHall({ seed: 't1572-troll-dawn', startTick: 20 * TICKS_PER_HOUR });
    const beast = beastComes(w, 'dawn_troll');
    w.step(5 * TICKS_PER_HOUR);
    const body = w.game.world.entities.get(beast.id, C.Body)!;
    // Somebody stands beside it hand to hand, on its own tile, and a log lies there.
    const under = positionOf(w, beast.id);
    const stander = w.spawnTame('dog', under);
    const log = w.spawnItem('log', 'oak', under);
    const down = () => { w.game.world.entities.add(beast.id, C.Body, { ...w.game.world.entities.get(beast.id, C.Body) ?? body, conscious: false }); };
    const hold = () => { if (w.game.world.entities.alive(beast.id)) w.game.world.services.movement!.teleport(stander, positionOf(w, beast.id)); };
    w.until(() => { if (w.game.world.entities.alive(beast.id)) down(); hold(); return w.events('BeastLeft').length > 0; }, TICKS_PER_DAY);
    expect(w.events('BeastLeft')[0]).toMatchObject({ outcome: 'dawn' });
    const statue = buildingsOf(w, 'troll_statue')[0] as EntityId;
    expect(w.game.world.entities.get(statue, C.Building)).toMatchObject({ state: 'built' });
    expect(w.game.world.entities.get(statue, C.Building)?.settings['inputs']).toHaveLength(4);
    expect(w.game.world.entities.alive(beast.id)).toBe(false);
    const stone = w.game.world.entities.get(statue, C.Building)!.origin;
    expect(stone).toBe(under);
    for (const id of [stander, log]) {
      expect(positionOf(w, id)).not.toBe(stone);
      expect(w.readers.pathing.passable(positionOf(w, id), 'walker')).toBe(true);
    }
  }, 120_000);
});
