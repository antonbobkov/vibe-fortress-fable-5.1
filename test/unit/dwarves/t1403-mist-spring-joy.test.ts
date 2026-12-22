/**
 * T-1403: mist and warm springs relieve joy (10 § Needs, joy row; § Social, comfort, joy): a step
 * into mist relieves `MIST_JOY` (30), once per `MIST_THOUGHT_COOLDOWN` as `DwarfFeltMist` fires; a
 * step beside a warm spring from outside its reach relieves `WARM_SPRING_JOY` (30).
 */

import { describe, expect, it, vi } from 'vitest';
import { buildFlatTestMap } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EntityId, TileIndex } from '@core/types';
import type { DwarvesSystem } from '@systems/dwarves';
import { MIST_JOY, MIST_THOUGHT_COOLDOWN, WARM_SPRING_JOY } from '@systems/dwarves/constants';
import type { FluidsReader } from '@systems/fluids';
import type { MaterialsReader } from '@systems/materials';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();

/** Runs 10's movement handler on one move at `tick`, as the installed system would. */
function move(w: TestWorld, id: EntityId, from: TileIndex, to: TileIndex, tick: number): GameEvent[] {
  const system = w.game.world.scheduler.byId('10') as DwarvesSystem;
  const world = w.game.world;
  const emitted: GameEvent[] = [];
  system.handle({ type: 'EntitiesMoved', moves: [[id, from, to]] }, {
    world, registry: world.registry, rng: world.rngFor('10'), readers: world.readers,
    register: world.registrations, tick, emit: (event) => emitted.push(event),
    terrain: world.services.terrain, jobs: world.services.jobs, spawn: world.services.spawn,
  });
  return emitted;
}

const joy = (w: TestWorld, id: EntityId): number => w.game.world.entities.get(id, C.Needs)!.joy;

describe('T-1403: mist and warm springs relieve joy', () => {
  it('a step into mist relieves 30; a second inside the cooldown nothing; one after it 30 again', () => {
    const w = new TestWorld({ seed: 't1403-mist', map: buildFlatTestMap(registry, 48, 48) });
    const a = w.index(18, 20, 32);
    const misty = w.index(20, 20, 32);
    const dwarf = w.spawnDwarf({ at: a });
    w.step(1);
    w.setNeed(dwarf, 'joy', 50);
    const spy = vi.spyOn(w.readers.of<FluidsReader>('04'), 'isMisty').mockImplementation((tile) => tile === misty);
    try {
      const tick = w.tick;
      expect(move(w, dwarf, a, misty, tick).some((e) => e.type === 'DwarfFeltMist')).toBe(true);
      expect(MIST_JOY).toBe(30);
      expect(joy(w, dwarf)).toBe(20);
      expect(move(w, dwarf, a, misty, tick + MIST_THOUGHT_COOLDOWN - 1).some((e) => e.type === 'DwarfFeltMist')).toBe(false);
      expect(joy(w, dwarf)).toBe(20);
      move(w, dwarf, a, misty, tick + MIST_THOUGHT_COOLDOWN);
      // Clamped at 0.
      expect(joy(w, dwarf)).toBe(0);
    } finally {
      spy.mockRestore();
    }
  });

  it('a step beside a warm spring from outside its reach relieves WARM_SPRING_JOY; a step within it nothing', () => {
    const w = new TestWorld({ seed: 't1403-spring', map: buildFlatTestMap(registry, 48, 48) });
    const far = w.index(14, 20, 32);
    const beside = w.index(19, 20, 32);
    const alsoBeside = w.index(19, 21, 32);
    const spring = w.index(20, 20, 32);
    const dwarf = w.spawnDwarf({ at: far });
    w.step(1);
    w.setNeed(dwarf, 'joy', 50);
    const spy = vi.spyOn(w.readers.of<MaterialsReader>('05'), 'isWarmSpring').mockImplementation((tile) => tile === spring);
    try {
      expect(move(w, dwarf, far, beside, w.tick).some((e) => e.type === 'DwarfNearSpring')).toBe(true);
      expect(WARM_SPRING_JOY).toBe(30);
      expect(joy(w, dwarf)).toBe(50 - WARM_SPRING_JOY);
      expect(move(w, dwarf, beside, alsoBeside, w.tick).some((e) => e.type === 'DwarfNearSpring')).toBe(false);
      expect(joy(w, dwarf)).toBe(50 - WARM_SPRING_JOY);
    } finally {
      spy.mockRestore();
    }
  });
});
