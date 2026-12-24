import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z, buildFlatTestMap } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { contentRegistry } from '@content/loader';
import { KENNEL_WORKSHOP } from '@systems/animals';
import type { JobsSystem } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

/**
 * T-1538: a caged animal was trained at the kennel while its cage stayed where it was, and once tame it appeared
 * beside the kennel, however far off the cage lay. Its trainer now works at the cage, and it steps out there.
 */
const registry = contentRegistry();
const Z = FLAT_TEST_SURFACE_Z;
const CAGE: readonly [number, number] = [36, 36];

function caught(seed: string): { w: TestWorld; boar: number; cage: number; trainer: number; job: () => { workerId: number; data: Record<string, unknown>; workTile: unknown } | undefined } {
  const w = new TestWorld({ seed, registry, map: buildFlatTestMap(registry, 48, 48), embark: 'none' });
  w.build(KENNEL_WORKSHOP, w.index(8, 8, Z), 'oak');
  const trainer = w.spawnDwarf({ at: w.index(7, 7, Z), skills: { animal_training: 20 } });
  const trap = w.index(...CAGE, Z);
  w.build('cage_trap', trap, 'iron');
  const boar = w.spawnCreature('boar', trap, 'wild');
  w.step(1);
  w.game.world.services.movement?.teleport(boar, trap);
  w.step(2);
  const cage = w.events('CreatureCaged')[0]!['cageItemId'] as number;
  const jobs = w.game.world.scheduler.byId('11') as JobsSystem;
  return { w, boar, cage, trainer, job: () => [...jobs.board.jobs.values()].find((j) => j.key.startsWith('tame_animal:')) };
}
const tame = (w: TestWorld, cageId: number): unknown => w.game.world.applyCommand({ type: 'TameCaged', cageId });
const near = (w: TestWorld, id: number, x: number, y: number): number => {
  const p = w.game.world.entities.get(id, C.Position)!;
  return Math.max(Math.abs(p.x - x), Math.abs(p.y - y));
};

describe('T-1538: a caged animal is tamed at its cage', () => {
  it('the trainer goes to the cage, and the animal steps out beside it, far from the kennel', () => {
    const { w, boar, cage, trainer } = caught('t1538-loose');
    expect(tame(w, cage)).toEqual({ ok: true });
    w.until((x) => x.events('AnimalTamed').length >= 1, 3000);
    expect(near(w, trainer, ...CAGE)).toBe(1);
    expect(near(w, boar, ...CAGE)).toBeLessThanOrEqual(2);
    expect(w.game.world.entities.get(cage, C.Item)?.occupantId ?? 0).toBe(0);
  });

  it('a built cage: the same, and it stands empty after', () => {
    const { w, boar, cage } = caught('t1538-built');
    const at = w.index(30, 20, Z);
    const id = w.build('cage_building', at);
    const ent = w.game.world.entities;
    w.game.world.services.items?.install?.(cage);
    ent.add(id, C.Building, { ...ent.get(id, C.Building)!, itemId: cage, settings: { ...ent.get(id, C.Building)!.settings, occupantId: boar } });
    expect(tame(w, id)).toEqual({ ok: true });
    w.until((x) => x.events('AnimalTamed').length >= 1, 3000);
    expect(near(w, boar, 30, 20)).toBeLessThanOrEqual(2);
    expect(ent.get(id, C.Building)?.settings['occupantId']).toBe(0);
    expect(ent.get(cage, C.Item)?.occupantId).toBe(0);
  });

  it('a forbidden cage waits, a moved one is followed, and a job of an older save at the kennel is made again at the cage', () => {
    const { w, boar, cage, job } = caught('t1538-moved');
    const items = w.game.world.services.items!;
    const ent = w.game.world.entities;
    const flag = (on: boolean): void => { const it = ent.get(cage, C.Item)!; ent.add(cage, C.Item, { ...it, flags: on ? it.flags | ItemFlag.Forbidden : it.flags & ~ItemFlag.Forbidden }); };
    flag(true);
    expect(tame(w, cage)).toEqual({ ok: true });
    w.step(100);
    expect(job(), 'forbidden').toBeUndefined();
    flag(false);
    w.step(100);
    expect(job()?.data['anchorTile']).toBe(w.index(...CAGE, Z));
    // As an older save holds it: worked at the kennel.
    const old = job()!;
    old.workTile = w.index(8, 8, Z);
    old.data['anchorTile'] = w.index(8, 8, Z);
    w.step(100);
    expect(job()?.workTile).toBe('adjacent');
    items.dropAt(cage, w.index(20, 30, Z));
    w.step(100);
    expect(job()?.data['anchorTile']).toBe(w.index(20, 30, Z));
    w.until((x) => x.events('AnimalTamed').length >= 1, 3000);
    expect(near(w, boar, 20, 30)).toBeLessThanOrEqual(2);
  });

  it('a trader\'s cage is refused, and one sold since drops the order', () => {
    const { w, boar, cage, job } = caught('t1538-sold');
    const ent = w.game.world.entities;
    expect(tame(w, cage)).toEqual({ ok: true });
    w.step(100);
    expect(job()).toBeDefined();
    const it = ent.get(cage, C.Item)!;
    ent.add(cage, C.Item, { ...it, flags: it.flags | ItemFlag.Merchant });
    ent.add(boar, C.Creature, { ...ent.get(boar, C.Creature)!, faction: 'trader:hillfolk' });
    w.step(100);
    expect(job()).toBeUndefined();
    expect(tame(w, cage)).toEqual({ ok: false, reason: 'precondition_failed' });
  });
});
