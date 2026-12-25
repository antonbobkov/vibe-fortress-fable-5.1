/**
 * T-NEW: a hunter with somebody on the line of its shot walks to a tile with a clear one, and gives the
 * hunt up for a while when there is none (09 § Hunting, *Somebody on the line*); Look says whom it waits for.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { HUNT_GIVE_UP_TICKS, HUNT_HELD_TICKS } from '@systems/foraging/constants';
import type { JobsReader } from '@systems/jobs';
import { AnnouncementLog } from '@ui/announcements';
import { jobTrouble } from '@ui/job-trouble';
import { jobBlockText } from '@ui/messages';
import type { PanelContext } from '@ui/panels/context';
import { creatureActivitySpans } from '@ui/panels/look-activity';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

/** A Proficient hunter at (20,20), a deer eight tiles east and a caravan's mule at `muleX` before it, both kept where they are. */
function hunt(seed: string, walled: boolean, muleX: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const { world, registry } = w.game;
  if (walled) for (let x = 17; x <= 30; x += 1) for (const y of [19, 21]) w.carve(w.index(x, y, Z), TileKind.Wall);
  if (walled) for (const x of [17, 30]) w.carve(w.index(x, 20, Z), TileKind.Wall);
  const at = w.index(20, 20, Z);
  const hunter = w.spawnDwarf({ at, name: 'Brida Brightmark', skills: { crossbow: 10, hunting: 5 } });
  const [weapon, quiver] = [w.spawnItem('crossbow', 'oak', at, 1, 1), w.spawnItem('bolt', 'iron', at, 25, 1)];
  for (const id of [weapon, quiver]) world.services.items!.attachToCarrier(id, hunter);
  world.entities.add(hunter, C.Equipment, { ...world.entities.get(hunter, C.Equipment)!, weapon, quiver });
  const deer = w.spawnCreature('deer', w.index(28, 20, Z), 'wild');
  const mule = w.spawnCreature('mule', w.index(muleX, 20, Z), 'trader:hillfolk');
  const keep = (id: EntityId, x: number): void => { if (world.entities.alive(id)) w.game.movement.teleport(id, w.index(x, 20, Z)); };
  const step = (n: number, done: () => boolean = () => false): number => {
    let k = 0;
    for (; k < n && !done(); k += 1) { keep(deer, 28); keep(mule, muleX); w.step(1); }
    return k;
  };
  const ctx = { readers: w.readers, registry, strings };
  const says = (): string => creatureActivitySpans(ctx, hunter).map((s) => s.text).join('');
  const shots = (): number => w.events('ProjectileFired').filter((e) => e['shooterId'] === hunter).length;
  const job = () => w.readers.of<JobsReader>('11').byKey(`hunt:${deer}`);
  return { w, hunter, deer, mule, step, says, shots, job, ctx };
}

describe('T-NEW a hunter with a guest on its line', () => {
  it('walks aside to a clear line and shoots', () => {
    const s = hunt('hunter-aside', false, 26);
    s.step(TICKS_PER_DAY, () => s.w.events('HuntStarted').length > 0);
    const waited = s.step(HUNT_HELD_TICKS, () => s.shots() > 0);
    expect(waited).toBeLessThan(HUNT_HELD_TICKS);
    expect(s.shots()).toBe(1);
    expect(s.w.game.world.entities.get(s.hunter, C.Position)!.y).not.toBe(20);
    expect(s.w.events('HuntAbandoned')).toEqual([]);
  });

  it('with no way round it waits, Look says for whom, then it gives the hunt up for a while', () => {
    const s = hunt('hunter-corridor', true, 27);
    s.step(TICKS_PER_DAY, () => s.w.events('HuntStarted').length > 0);
    s.step(5);
    expect(s.says()).toBe('Aiming at a deer: waits, a mule is in the way');
    s.step(HUNT_HELD_TICKS, () => s.w.events('HuntAbandoned').length > 0);
    expect(s.shots()).toBe(0);
    const [gone] = s.w.events('HuntAbandoned');
    expect(gone).toMatchObject({ hunterId: s.hunter, targetId: s.deer, reason: 'held', inTheWay: s.mule });
    const log = new AnnouncementLog(strings, s.w.game.registry);
    log.register(s.w.game.world.registrations.announcements);
    expect(log.announce(gone!, s.w.readers, s.w.tick)?.line).toMatchObject({ text: 'Brida Brightmark gives up on a deer for now: a mule stands in the line of fire.', severity: 'note' });
    // It is not "no path", nor stuck: it opens again by itself.
    const job = s.job()!;
    expect(jobBlockText(s.ctx, job).short).toBe('no clear shot');
    expect(jobTrouble(s.ctx as unknown as PanelContext, job, null, false).part).toBe('work');
    s.step(HUNT_GIVE_UP_TICKS - 5);
    expect(s.job()!.state).toBe('blocked');
    s.step(20);
    expect(s.job()!.state).not.toBe('blocked');
  });
});
