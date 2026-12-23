/**
 * T-1490: a barrow's keeper (`18-threats-monsters-and-raids.md` § Cavern monsters, the keeper of a
 * barrow), the Hillfolk's price (`20-trade-and-caravans.md` § Reputation effects), and putting the
 * goods back (`03-terrain-and-mining.md` § Barrows). The barrow is laid on the flat map's own ground,
 * its goods round its middle, so everything about it is walked in the open.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { tilesApart } from '@core/keeper';
import { TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { hostilesSeen } from '@ui/status';
import { killCreature } from '@systems/health/tick';
import type { MoraleReader } from '@systems/morale';
import type { TerrainSystem } from '@systems/terrain';
import { WIGHT_REACH_DAY, WIGHT_REACH_NIGHT } from '@systems/threats/constants';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const Z = 32;
const X = 40;
const Y = 40;

const core = (w: TestWorld): TerrainSystem['core'] => (w.game.world.scheduler.byId('03') as TerrainSystem).core;
const barrow = (w: TestWorld): TerrainSystem['core']['barrows'][number] => core(w).barrows[0]!;
const keeper = (w: TestWorld): EntityId => barrow(w).keeperId ?? 0;
const state = (w: TestWorld): string => w.game.world.entities.get(keeper(w), C.Hostile)?.behaviorState ?? '';
const at = (w: TestWorld, id: EntityId): TileIndex => w.movement.tileOf(id);
const standing = (w: TestWorld): number => w.game.world.fortress.reputation['hillfolk'] ?? 0;

/** Step to the start of an hour of the day (the tick after its `HourPassed` was handled). */
function toHour(w: TestWorld, hour: number): void {
  w.until((v) => v.readers.calendar.hour === hour && v.tick % TICKS_PER_HOUR === 3, 30 * TICKS_PER_HOUR);
}

/** The flat map with a barrow on the ground at (40, 40), its goods round it; opened at `hour` by a dwarf `off` tiles east. */
function opened(seed: string, hour: number, off: number, z = Z): { w: TestWorld; dwarf: EntityId; middle: TileIndex } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const middle = w.index(X, Y, z);
  if (z !== Z) w.digRoom(X - 1, Y - 1, z, 3, 3);
  core(w).barrows.push({
    centre: middle, stone: w.index(X, Y, Z + 1), openAt: -1, byId: 0, opened: false,
    goods: [
      { type: 'short_sword', material: 'bronze', quality: 2, tile: w.index(X - 1, Y, z) },
      { type: 'shield', material: 'bronze', quality: 3, tile: w.index(X + 1, Y - 1, z) },
      { type: 'ring', material: 'gold', quality: 2, tile: w.index(X, Y + 1, z) },
    ],
  });
  const dwarf = w.spawnDwarf({ at: w.index(X + off, Y, Z) });
  w.game.world.fortress.reputation['hillfolk'] = 12;
  toHour(w, hour);
  w.movement.stopWalking(dwarf);
  w.movement.teleport(dwarf, w.index(X + off, Y, Z));
  barrow(w).openAt = middle;
  barrow(w).byId = dwarf;
  w.step(2);
  return { w, dwarf, middle };
}

/** A tick context for a death by hand. */
function context(w: TestWorld): TickContext {
  const world = w.game.world;
  return {
    world,
    registry: world.registry,
    rng: world.rngFor('16'),
    readers: world.readers,
    register: world.registrations,
    tick: world.calendar.tick,
    emit: (event: GameEvent) => world.emit(event),
    terrain: world.services.terrain,
    jobs: world.services.jobs,
    spawn: world.services.spawn,
  };
}

/** Keep a dwarf on its tile, however it would run. */
function pin(w: TestWorld, id: EntityId, tile: TileIndex): void {
  if (!w.game.world.entities.alive(id)) return;
  w.movement.stopWalking(id);
  w.movement.teleport(id, tile);
}

describe('T-1490 the keeper of a barrow (18 § Cavern monsters)', () => {
  it('bar_opened: the barrow costs 10 standing and a thought, its goods lie forbidden, and by day its keeper minds only what comes within 2 tiles', () => {
    const { w, dwarf, middle } = opened('t1490-day', 12, 6);
    expect(w.events('BarrowOpened')).toHaveLength(1);
    expect(standing(w)).toBe(2);
    expect(w.events('ReputationChanged')).toEqual([expect.objectContaining({ civ: 'hillfolk', delta: -10, reason: 'barrow_opened' })]);
    expect(w.readers.of<MoraleReader>('15').thoughts(dwarf).some((t) => t.id === 'opened_a_grave')).toBe(true);
    for (const id of barrow(w).laid!) expect(w.game.world.entities.get(id, C.Item)!.flags & ItemFlag.Forbidden).toBe(ItemFlag.Forbidden);
    const wight = keeper(w);
    expect(w.readers.of<{ isHuntable(species: string): boolean }>('09').isHuntable('barrow_wight')).toBe(false);
    expect(registry.table('creatures').byIndex(w.game.world.entities.get(wight, C.Creature)!.species)?.id).toBe('barrow_wight');
    expect(at(w, wight)).toBe(middle);
    // Three tiles off, it stands and is not feared; two off, it strikes.
    for (let t = 0; t < 200; t += 1) { pin(w, dwarf, w.index(X + 3, Y, Z)); w.step(1); }
    expect(at(w, wight)).toBe(middle);
    expect(w.events('AttackResolved')).toHaveLength(0);
    expect(w.events('ThreatNearby')).toHaveLength(0);
    for (let t = 0; t < 200; t += 1) { pin(w, dwarf, w.index(X + 2, Y, Z)); w.step(1); }
    expect(w.events('AttackResolved').some((e) => e['attackerId'] === wight)).toBe(true);
    expect(w.events('ThreatNearby').length).toBeGreaterThan(0);
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
  });

  it('bar_reach: by night it goes for whoever stands within 12 tiles, never passes them, and walks home at sunrise', () => {
    const { w, dwarf, middle } = opened('t1490-night', 20, 14);
    const far = w.spawnDwarf({ at: w.index(X - 14, Y, Z) });
    const wight = keeper(w);
    w.items.dropAt(barrow(w).laid![0]!, w.index(X, Y + 20, Z));
    let farthest = 0;
    const watch = (ticks: number, first: TileIndex): void => {
      for (let t = 0; t < ticks; t += 1) {
        pin(w, dwarf, first);
        pin(w, far, w.index(X - 14, Y, Z));
        w.step(1);
        farthest = Math.max(farthest, tilesApart(w.map, at(w, wight), middle));
      }
    };
    watch(60, w.index(X + 14, Y, Z));
    expect(farthest).toBe(0);
    watch(160, w.index(X + 12, Y, Z));
    expect(w.events('AttackResolved').some((e) => e['attackerId'] === wight && e['defenderId'] === dwarf)).toBe(true);
    watch(200, w.index(X + 13, Y, Z));
    expect(farthest).toBeLessThanOrEqual(WIGHT_REACH_NIGHT);
    // Out on its rounds when the sun comes up, it leaves what it was after and goes home.
    w.movement.teleport(wight, w.index(X + 10, Y, Z));
    toHour(w, 9);
    pin(w, dwarf, w.index(X + 14, Y, Z));
    expect(at(w, wight)).toBe(middle);
    expect(state(w)).toBe('keep');
    expect(w.game.world.entities.get(wight, C.Hostile)?.keeper?.reach).toBe(WIGHT_REACH_DAY);
  });

  it('bar_door: a shut door on the only way out of the chamber holds it', () => {
    const { w, dwarf } = opened('t1490-door', 22, 6, Z - 4);
    w.items.dropAt(barrow(w).laid![0]!, w.index(X, Y + 20, Z));
    w.digRoom(X + 2, Y, Z - 4, 6, 1);
    for (let x = X - 1; x < X + 8; x += 1) for (let y = Y - 1; y <= Y + 1; y += 1) w.discover(w.index(x, y, Z - 4));
    w.build('door', w.index(X + 2, Y, Z - 4), 'granite');
    const wight = keeper(w);
    for (let t = 0; t < 400; t += 1) { pin(w, dwarf, w.index(X + 5, Y, Z - 4)); w.step(1); }
    expect(w.map.xOf(at(w, wight))).toBeLessThanOrEqual(X + 1);
    expect(w.map.kindAt(w.index(X + 5, Y, Z - 4))).toBe(TileKind.Floor);
    expect(w.events('DoorBreakAttempt')).toHaveLength(0);
  });

  it('bar_put_back: goods back at sunrise quiet it for +5; robbed again at sunset it is up for -5; the second time gives nothing', () => {
    const { w, dwarf, middle } = opened('t1490-back', 12, 14);
    const wight = keeper(w);
    const [sword] = barrow(w).laid as [EntityId];
    const items = w.items;
    items.dropAt(sword, w.index(X + 20, Y, Z));
    toHour(w, 9);
    expect(w.events('BarrowQuieted')).toHaveLength(0);
    items.setFlag(sword, ItemFlag.Forbidden, false);
    // Who brings a good back by day is let be, in and out; empty-handed the next time, they are not.
    items.attachToCarrier(sword, dwarf);
    const walk = (from: number, to: number): void => {
      for (let x = from; x !== to; x += Math.sign(to - from)) for (let t = 0; t < 12; t += 1) { pin(w, dwarf, w.index(X + x, Y, Z)); w.step(1); }
    };
    walk(6, 1);
    items.dropAt(sword, w.index(X + 1, Y, Z));
    walk(1, 6);
    expect(w.events('AttackResolved')).toHaveLength(0);
    walk(6, 1);
    for (let t = 0; t < 60; t += 1) { pin(w, dwarf, w.index(X + 1, Y, Z)); w.step(1); }
    expect(w.events('AttackResolved').length).toBeGreaterThan(0);
    pin(w, dwarf, w.index(X + 20, Y, Z));

    toHour(w, 9);
    expect(w.events('BarrowQuieted')).toEqual([expect.objectContaining({ barrow: 0, tile: middle, amends: true })]);
    expect(standing(w)).toBe(7);
    expect(state(w)).toBe('asleep');
    expect(w.game.world.entities.get(sword, C.Item)!.flags & ItemFlag.Forbidden).toBe(ItemFlag.Forbidden);
    // Quiet, it is no threat and minds nobody.
    expect(hostilesSeen(w.readers).threat).not.toContain(wight);
    const blows = w.events('AttackResolved').length;
    for (let t = 0; t < 100; t += 1) { pin(w, dwarf, w.index(X + 1, Y, Z)); w.step(1); }
    expect(w.events('AttackResolved')).toHaveLength(blows);
    pin(w, dwarf, w.index(X + 20, Y, Z));

    items.dropAt(sword, w.index(X + 20, Y, Z));
    toHour(w, 22);
    expect(w.events('BarrowDisturbed')).toEqual([expect.objectContaining({ barrow: 0, amends: true })]);
    expect(standing(w)).toBe(2);
    expect(state(w)).toBe('keep');
    items.dropAt(sword, w.index(X + 1, Y, Z));
    toHour(w, 9);
    expect(w.events('BarrowQuieted').map((e) => e['amends'])).toEqual([true, false]);
    expect(standing(w)).toBe(2);
  });

  it('a quiet keeper that is struck gets up for who struck it; slain, it leaves a bone pile, no corpse, and a barrow with no keeper', () => {
    const { w, dwarf } = opened('t1490-slain', 12, 14);
    const wight = keeper(w);
    toHour(w, 9);
    expect(state(w)).toBe('asleep');
    w.game.world.services.combat?.setTarget(wight, 0);
    w.game.world.emit({ type: 'AttackResolved', attackerId: dwarf, defenderId: wight, part: 0, damageType: 'edge', amount: 1, outcome: 'hit' });
    pin(w, dwarf, w.index(X + 1, Y, Z));
    w.step(3);
    expect(state(w)).toBe('attack');
    pin(w, dwarf, w.index(X + 14, Y, Z));
    w.step(100);
    expect(state(w)).toBe('asleep');
    const tile = at(w, wight);
    killCreature(context(w), wight, 'killed', dwarf);
    w.step(3);
    expect(w.events('BarrowUnkept')).toEqual([expect.objectContaining({ barrow: 0, tile })]);
    const there = w.readers.entities.at(tile).map((id) => registry.table('items').byIndex(w.game.world.entities.get(id, C.Item)?.type ?? -1)?.id);
    expect(there).toContain('bone_pile');
    expect(there).not.toContain('corpse');
  });
});
