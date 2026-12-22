/**
 * T-1442 (play-test 29): in a fight, carers interrupted on their way kept each bandaging job's cloth
 * reserved for `RESERVE_KEEP_TICKS`, and the next wounded bled out under "no bandage or cloth: buy
 * them" with cloth in the wagon. A dressing job interrupted lets its dressing go at once (11 § Job
 * steps, interruptions), and a bleeder whose fortress has cloth, all of it held for other wounded,
 * is told so (17 § Player-facing behavior).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { ItemsReader } from '@systems/items';
import type { JobsSystem } from '@systems/jobs';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;
const CLOTH = { category: 'textile/cloth' } as const;

/** A medic and two dwarves to be cut, on open ground, with one cloth some way off. */
function field(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  const labors = w.game.registry.table<{ id: string }>('labors').ids();
  const medic = w.spawnDwarf({ at: w.index(38, 17, Z), skills: { medicine: 20 } });
  const first = w.spawnDwarf({ at: w.index(42, 17, Z) });
  const second = w.spawnDwarf({ at: w.index(34, 17, Z) });
  for (const id of [medic, first, second]) {
    for (const l of labors) w.setLabor(id, l, id === medic && l === 'medicine');
    for (const need of NEEDS) w.setNeed(id, need, 0);
  }
  w.spawnItem('cloth', 'flax_cloth', w.index(38, 40, Z), 1);
  const board = (world.scheduler.byId('11') as JobsSystem).board;
  const items = w.readers.of<ItemsReader>('13');
  const cut = (id: number): void => {
    world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'edge', amount: 12 });
  };
  const job = (id: number) => [...board.jobs.values()].find((j) => j.key === `stop_bleeding:${id}`);
  const holds = (id: number): boolean => (job(id)?.inputs.some((i) => i.reserved.length > 0) ?? false);
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(world.registrations.announcements);
  const alerts = (id: number) => w.events('NoDressing').filter((e) => e['id'] === id);
  const line = (e: ReturnType<typeof alerts>[number] | undefined): string | undefined => e === undefined ? undefined : log.announce(e, w.readers, w.tick)?.line.text;
  const name = (id: number): string => world.entities.get(id, C.Creature)!.name;
  return { w, board, items, medic, first, second, cut, job, holds, alerts, line, name };
}

describe('T-1442 an interrupted dressing job lets its cloth go', () => {
  it('a `stop_bleeding` interrupted mid-fetch releases its cloth at once; a second bleeder\'s job takes it the same tick', () => {
    const f = field('t1442-release');
    f.cut(f.first);
    f.w.until(() => f.job(f.first)?.workerId === f.medic && f.holds(f.first), TICKS_PER_DAY / 8);
    expect(['claimed', 'fetching']).toContain(f.job(f.first)?.state);
    expect(f.items.countAvailable(CLOTH)).toBe(0);
    f.cut(f.second);
    f.w.until(() => f.job(f.second) !== undefined, TICKS_PER_DAY / 8);
    const second = f.job(f.second)!;
    expect(second.workerId).toBe(0);
    f.board.interrupt(f.medic, true);
    const first = f.job(f.first)!;
    expect(first.state).toBe('open');
    expect(f.holds(f.first)).toBe(false);
    expect(f.items.countAvailable(CLOTH)).toBe(1);
    // The same tick, a carer takes the second bleeder's job, and its cloth with it.
    expect(f.board.claim(f.medic, second)).toBe(true);
    expect(f.holds(f.second)).toBe(true);
  });
});

describe('T-1442 a bleeder whose fortress\'s cloth is all held for others is told so', () => {
  it('cloth on its way to another wounded: `dressing_promised`, not "buy them"', () => {
    const f = field('t1442-promised');
    f.cut(f.first);
    f.w.until(() => f.job(f.first)?.workerId === f.medic && f.holds(f.first), TICKS_PER_DAY / 8);
    f.cut(f.second);
    f.w.until(() => f.alerts(f.second).length > 0, 10);
    expect(f.alerts(f.second)).toEqual([expect.objectContaining({ reason: 'dressing_promised', n: 1, others: 1 })]);
    expect(f.line(f.alerts(f.second)[0])).toBe(`${f.name(f.second)} is bleeding and every bandage and cloth (1) is on its way to 1 other wounded: weave more cloth at a loom, or buy some from a caravan.`);
  });

  it('cloth held by a job no one is tending (an older save\'s, kept for RESERVE_KEEP_TICKS): `dressing_held`, which names the carers', () => {
    const f = field('t1442-held');
    f.cut(f.first);
    f.w.until(() => f.job(f.first)?.workerId === f.medic && f.holds(f.first), TICKS_PER_DAY / 8);
    // A dressing job of a save from before the release: its interruption keeps the cloth.
    delete f.job(f.first)!.data['releaseOnInterrupt'];
    f.board.interrupt(f.medic, true);
    expect(f.job(f.first)?.workerId).toBe(0);
    expect(f.holds(f.first)).toBe(true);
    // The medic is busy elsewhere (Medicine off for the moment), so no one takes it up again.
    f.w.setLabor(f.medic, 'medicine', false);
    f.cut(f.second);
    f.w.until(() => f.alerts(f.second).length > 0, 10);
    expect(f.alerts(f.second)).toEqual([expect.objectContaining({ reason: 'dressing_held', n: 1, others: 1 })]);
    const text = f.line(f.alerts(f.second)[0]) ?? '';
    expect(text).toContain('whom no one is tending');
    expect(text).not.toContain('buy them');
  });
});
