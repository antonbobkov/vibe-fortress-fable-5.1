/**
 * T-1623: in a region of peril 0 a wild animal that has drawn a dwarf's blood lets the hall be, its pack
 * with it (08 § Wild behavior, *Loses its nerve*), and the log and Look tell it from one driven off hurt.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { thinkWild, type AnimalsReader } from '@systems/animals';
import { AnnouncementLog } from '@ui/announcements';
import { drawCreatureView } from '@ui/panels/look';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings, surface } from '../ui/ui-fixture';

function world(peril = 0): TestWorld {
  return new TestWorld({ seed: 't1623', world: 'flat-test', embark: 'none', spec: { ...FLAT_TEST_SPEC, peril, traits: [] } });
}
const ctxOf = (w: TestWorld, emitted: GameEvent[]): TickContext => ({ tick: w.tick, world: w.game.world, emit: (e: GameEvent) => emitted.push(e) }) as unknown as TickContext;
const wild = (w: TestWorld, id: EntityId) => w.game.world.entities.get(id, C.Wild)!;
function strike(w: TestWorld, attacker: EntityId, target: EntityId, emitted: GameEvent[] = [], outcome = 'hit'): void {
  w.animals.handle({ type: 'AttackResolved', attackerId: attacker, defenderId: target, targetId: target, part: null, damageType: 'slash', amount: outcome === 'hit' ? 3 : 0, outcome } as unknown as GameEvent, ctxOf(w, emitted));
}
function set(w: TestWorld, id: EntityId, state: string, target: EntityId = 0): void {
  w.game.world.entities.add(id, C.Wild, { ...wild(w, id), state, hungry: true, arrivedTick: 0, stateUntil: 0 });
  w.animals.brain.setTarget(id, target);
}
function think(w: TestWorld, id: EntityId): string {
  const next = thinkWild(w.animals.brain, ctxOf(w, []), id, wild(w, id));
  w.game.world.entities.add(id, C.Wild, next);
  return next.state;
}
/** Two wolves at one dwarf, and a third of the pack asleep. */
function pack(peril = 0) {
  const w = world(peril);
  const dwarf = w.spawnDwarf({ at: w.index(32, 32, Z), name: 'Urist Coalbeard' });
  const [a, b, c] = [[33, 32], [32, 33], [35, 35]].map(([x, y]) => w.spawnCreature('wolf', w.index(x!, y!, Z), 'wild')) as [EntityId, EntityId, EntityId];
  set(w, a, 'attack', dwarf);
  set(w, b, 'hunt', dwarf);
  set(w, c, 'sleep');
  return { w, dwarf, a, b, c };
}
function look(w: TestWorld, id: EntityId): string {
  const s = surface(60, 40);
  drawCreatureView(s, { col: 0, row: 0, cols: 60, rows: 40 }, w.readers, w.game.registry, strings, id, Z);
  return s.lines().map((l) => l.trim()).join(' ');
}

describe('T-1623 at peril 0 an animal loses its nerve at the first blood', () => {
  it('the pack runs from the dwarf, once in the log, and goes for no dwarf again', () => {
    const { w, dwarf, a, b, c } = pack();
    const emitted: GameEvent[] = [];
    strike(w, a, dwarf, emitted, 'miss');
    expect(wild(w, a).nerveLost).toBeUndefined();
    strike(w, a, dwarf, emitted);
    strike(w, b, dwarf, emitted);
    expect([a, b, c].map((id) => wild(w, id).nerveLost)).toEqual([w.tick, w.tick, w.tick]);
    expect([a, b].every((id) => ['flee', 'leave'].includes(wild(w, id).state) && w.animals.brain.targetOf!(id) === 0)).toBe(true);
    expect(['sleep', 'idle']).toContain(wild(w, c).state); // the fight may have woken it
    const lost = emitted.filter((e) => e.type === 'AnimalLostNerve');
    expect(lost).toMatchObject([{ id: a, dwarfId: dwarf, species: 'wolf', count: 3, how: 'pack' }]);
    const log = new AnnouncementLog(strings, registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(lost[0]!, w.readers, w.tick)?.line.text).toBe('The wolves have wounded Urist Coalbeard and lost their nerve: they run.');
    // Beside a dwarf and hungry, it neither hunts nor defends; a deer it would still hunt.
    set(w, b, 'idle');
    expect(think(w, b)).not.toMatch(/attack|hunt/);
    w.spawnCreature('deer', w.index(30, 33, Z), 'wild');
    set(w, b, 'idle');
    expect(think(w, b)).toBe('hunt');
    // Struck, it fights back until it has drawn blood; nothing more is said of it.
    set(w, a, 'idle');
    strike(w, dwarf, a);
    expect(wild(w, a).state).toBe('attack');
    strike(w, a, dwarf, emitted);
    expect(wild(w, a).state).toMatch(/flee|leave/);
    expect(emitted.filter((e) => e.type === 'AnimalLostNerve')).toHaveLength(1);
  });

  it('one a dwarf struck first bites back once and runs too; at peril 1 none loses its nerve', () => {
    const { w, dwarf, a } = pack();
    set(w, a, 'idle');
    strike(w, dwarf, a);
    expect(wild(w, a).state).toBe('attack');
    strike(w, a, dwarf);
    expect(wild(w, a).state).toMatch(/flee|leave/);
    expect(wild(w, a).nerveLost).toBe(w.tick);
    const other = pack(1);
    strike(other.w, other.a, other.dwarf);
    expect(wild(other.w, other.a)).toMatchObject({ state: 'attack' });
    expect(wild(other.w, other.a).nerveLost).toBeUndefined();
  });

  it('its blows do a dwarf half their harm at peril 0, and a dog the whole of it', () => {
    const { w, dwarf, a } = pack();
    const dog = w.spawnTame('dog', w.index(34, 32, Z));
    const animals = (x: TestWorld): AnimalsReader => x.readers.of<AnimalsReader>('08');
    expect([animals(w).holdsBack(a, dwarf), animals(w).holdsBack(a, dog)]).toEqual([true, false]);
    const other = pack(1);
    expect(animals(other.w).holdsBack(other.a, other.dwarf)).toBe(false);
    // The harm of the wolf's first blow that lands, played on by the game itself.
    const bite = (x: ReturnType<typeof pack>): number => {
      const hit = (): GameEvent | undefined => x.w.events('AttackResolved').find((e) => e['targetId'] === x.dwarf && e['outcome'] === 'hit');
      x.w.until(() => hit() !== undefined, 600);
      return Number(hit()!['amount']);
    };
    expect(bite(pack())).toBeLessThanOrEqual(Math.ceil(bite(pack(1)) / 2));
  });

  it('Look and the log tell a wolf that lost its nerve from one driven off', () => {
    const { w, dwarf, a, b } = pack();
    strike(w, a, dwarf);
    expect(look(w, a)).toContain('lost its nerve');
    const e = w.game.world.entities;
    const body = e.get(b, C.Body)!;
    e.add(b, C.Body, { ...body, blood: Math.floor(body.maxBlood * 0.3) });
    set(w, b, 'flee');
    expect(w.readers.of<AnimalsReader>('08').drivenOff(b)).toBe(true);
    expect(look(w, b)).toContain('Driven off');
    const log = new AnnouncementLog(strings, registry);
    const fled = { type: 'CreatureFled', id: b, from: dwarf } as unknown as GameEvent;
    expect(log.announce(fled, w.readers, w.tick)?.line.text).toBe('The wolf is hurt and driven off.');
    expect(log.announce(fled, w.readers, w.tick)).toBeNull();
    expect(log.announce({ ...fled, id: a } as GameEvent, w.readers, w.tick)).toBeNull();
  });
});
