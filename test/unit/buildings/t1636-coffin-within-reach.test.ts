/** T-1636: a burial takes a coffin that can be reached, and lets go of one that cannot (14 § Burial). */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs/reader';
import { TestWorld } from '../../scenarios/test-world';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ring = (kind: TileKind, x: number, y: number): void => {
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (dx !== 0 || dy !== 0) w.carve(w.index(x + dx, y + dy, z), kind);
  };
  const coffin = (x: number, y: number): EntityId => w.build('coffin', w.index(x, y, z), 'granite');
  const jobs = w.readers.of<JobsReader>('11');
  const target = (itemId: EntityId): number | undefined => jobs.byKey(`bury:${itemId}`)?.target.ref;
  const kill = (at: TileIndex): EntityId => {
    const dead = w.spawnDwarf({ at });
    w.step(1);
    const hp = w.game.world.entities.get(dead, C.Body)!.parts[1]!.maxHp;
    w.game.world.emit({ type: 'DamageDealt', defenderId: dead, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
    w.until(() => w.events('CorpseCreated').some((e) => e['creatureId'] === dead), 30);
    return w.events('CorpseCreated').find((e) => e['creatureId'] === dead)!['id'] as EntityId;
  };
  return { w, ring, coffin, jobs, target, kill, buildings: w.readers.of<BuildingsReader>('14') };
}

describe('T-1636 a coffin within reach', () => {
  it('the first free coffin that can be reached is taken, not the first by number', () => {
    const { w, ring, coffin, target, kill } = setup('t1636-first');
    const shut = coffin(30, 30);
    const free = coffin(40, 30);
    ring(TileKind.Wall, 30, 30);
    w.spawnDwarf({ at: w.index(24, 24, z) });
    w.step(2);
    expect(shut).toBeLessThan(free);
    const corpse = kill(w.index(26, 26, z));
    w.step(1);
    expect(target(corpse)).toBe(free);
    w.until(() => w.events('Buried').length > 0, 3000);
    expect(w.events('Buried')[0]).toMatchObject({ coffinId: free });
  });

  it('with none within reach the first is kept; one that comes within reach is taken in its place', () => {
    const { w, ring, coffin, jobs, target, kill } = setup('t1636-let-go');
    const shut = coffin(30, 30);
    const second = coffin(40, 30);
    ring(TileKind.Wall, 30, 30);
    ring(TileKind.Wall, 40, 30);
    w.spawnDwarf({ at: w.index(24, 24, z) });
    w.step(2);
    const corpse = kill(w.index(26, 26, z));
    w.until(() => jobs.byKey(`bury:${corpse}`)?.blockedReason === 'unreachable', 300);
    w.step(200);
    expect(target(corpse)).toBe(shut);
    expect(w.events('JobCancelled')).toHaveLength(0);
    ring(TileKind.Floor, 40, 30);
    w.step(3);
    expect(target(corpse)).toBe(second);
    w.until(() => w.events('Buried').length > 0, 3000);
    expect(w.events('Buried')[0]).toMatchObject({ coffinId: second });
  });

  it('a stranger\'s remains follow both rules', () => {
    const { w, ring, coffin, jobs, target, buildings } = setup('t1636-stranger');
    const shut = coffin(30, 30);
    ring(TileKind.Wall, 30, 30);
    w.spawnDwarf({ at: w.index(24, 24, z) });
    const skull = w.spawnItem('skull', 'skull_bone', w.index(26, 26, z));
    w.game.world.services.items?.setName?.(skull, 'Hrolf Notchbrow');
    w.step(2);
    w.game.world.applyCommand({ type: 'BuryRemains', itemId: skull });
    expect(target(skull)).toBe(shut);
    w.until(() => jobs.byKey(`bury:${skull}`)?.blockedReason === 'unreachable', 300);
    const free = coffin(40, 30);
    w.step(3);
    expect(target(skull)).toBe(free);
    w.until(() => w.events('RemainsBuried').length > 0, 3000);
    expect(buildings.strangerIn(free)).toMatchObject({ name: 'Hrolf Notchbrow' });
  });
});
