/** T-1810, 18 § Cavern monsters, Keep out: nobody goes to a cavern until what is about there is gone. */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import type { ThreatsReader } from '@systems/threats';
import { AnnouncementLog } from '@ui/announcements';
import { keepOutKey, keepOutOffer } from '@ui/keep-out';
import { jobBlockText } from '@ui/messages';
import { strings } from '../ui/ui-fixture';
import { G, hallOverCavern, TOP } from './hall-over-cavern';

function hall() {
  const { w, beast } = hallOverCavern();
  const say = (cavern: number, on: boolean) => w.game.world.applyCommand({ type: 'KeepOutOfCavern', cavern, on } as never);
  const threats = (): ThreatsReader => w.readers.of<ThreatsReader>('18');
  const tileOf = (id: EntityId): TileIndex => { const p = w.game.world.entities.get(id, C.Position)!; return w.index(p.x, p.y, p.z); };
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const told = (type: string): string[] => w.allEvents().filter((e) => e.type === type).map((e) => log.announce(e as unknown as GameEvent, w.readers, w.tick)?.line.text ?? '');
  return { w, beast, say, threats, tileOf, told };
}

describe('T-1810 keep out of the cavern', () => {
  it('is for a cavern with a beast about; it shuts off the cavern and what lies beyond, and no more', () => {
    const { w, beast, say, threats } = hall();
    w.spawnDwarf({ at: w.index(8, 12, TOP) });
    w.step(1);
    expect(say(1, true)).toMatchObject({ ok: false });
    expect(keepOutKey(w.readers)).toEqual([]);
    beast(20);
    w.step(1);
    expect(keepOutKey(w.readers)).toEqual([{ cavern: 1, on: true }]);
    expect(say(1, true)).toMatchObject({ ok: true });
    expect(say(1, true)).toMatchObject({ ok: false });
    expect(threats().keptOutOf()).toEqual([1]);
    for (const [x, y, z, shut] of [[30, 12, G, true], [48, 17, G, true], [30, 12, TOP, false], [59, 12, G + 3, false]] as const) expect(threats().keptOut(w.index(x, y, z))).toBe(shut);
    expect(keepOutKey(w.readers)).toEqual([{ cavern: 1, on: false }]);
    expect(say(1, false)).toMatchObject({ ok: true });
    expect(threats().keptOut(w.index(30, 12, G))).toBe(false);
  });

  it('those below come up by the way the beast is not on, their work is set aside, and with the beast it ends and the work is taken up', async () => {
    const { w, beast, say, threats, tileOf, told } = hall();
    const miner = w.spawnDwarf({ at: w.index(48, 12, G), skills: { mining: 5 } });
    w.setLabor(miner, 'mining');
    w.spawnItem('pick', 'iron', w.index(47, 12, G));
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [w.index(50, 16, G), w.index(51, 16, G)], kind: 'dig', priority: 4 } as never)).toMatchObject({ ok: true });
    w.step(30);
    const job = () => w.readers.of<JobsReader>('11').list().find((j) => j.producer === 'terrain')!;
    expect(job().workerId).toBe(miner);
    const id = beast(14);
    expect(say(1, true)).toMatchObject({ ok: true });
    w.step(2);
    expect(job()).toMatchObject({ state: 'blocked', blockedReason: 'kept_out' });
    expect(jobBlockText({ readers: w.readers, registry: w.game.registry, strings } as never, job() as never).long).toBe('Set aside: nobody goes into the cavern until the cave crawler is gone. [t] [h] takes that back.');
    expect(told('CavernKeptOut')).toEqual(['Nobody goes into cavern 1 until the cave crawler is gone. 1 of us comes up.']);
    w.step(10);
    expect(w.readers.of<{ activityText(id: EntityId): string }>('10').activityText(miner)).toBe('Coming up');
    let west = 99;
    w.until(() => { west = Math.min(west, w.map.xOf(tileOf(miner))); return !threats().keptOut(tileOf(miner)); }, 3000);
    expect(west).toBeGreaterThan(28);
    // A save keeps it.
    const { game } = await roundTrip(w.game);
    expect(game.world.readers.of<ThreatsReader>('18').keptOutOf()).toEqual([1]);
    w.step(4 * TICKS_PER_HOUR);
    expect(threats().keptOut(tileOf(miner))).toBe(false);
    w.game.world.entities.destroy(id);
    w.step(TICKS_PER_HOUR);
    expect(threats().keptOutOf()).toEqual([]);
    expect(told('CavernFreed')).toEqual(['Nothing is about in cavern 1 any more. Whoever worked there goes back.']);
    expect(job()?.blockedReason ?? null).toBeNull();
    w.until(() => w.map.kindAt(w.index(50, 16, G)) !== TileKind.Wall, 6000);
  });

  it('whoever has a beast on every way out waits where he is', () => {
    const { w, beast, say, tileOf } = hall();
    const id = w.spawnDwarf({ at: w.index(30, 18, G) });
    w.step(1);
    beast(12); beast(57);
    expect(say(1, true)).toMatchObject({ ok: true });
    w.step(10);
    expect(w.readers.of<{ activityText(id: EntityId): string }>('10').activityText(id)).toBe('Waiting below');
    expect(tileOf(id)).toBe(w.index(30, 18, G));
  });

  it('the alert says who is below and offers the key', () => {
    const { w, beast, say } = hall();
    w.spawnDwarf({ at: w.index(8, 12, TOP) });
    const { name } = w.game.world.entities.get(w.spawnDwarf({ at: w.index(52, 12, G) }), C.Creature)!;
    w.step(1);
    const id = beast(20);
    const line = (): string => {
      const log = new AnnouncementLog(strings, w.game.registry);
      log.register(w.game.world.registrations.announcements);
      return log.announce({ type: 'MonsterSpawned', id, cavern: 1, how: 'woke' } as unknown as GameEvent, w.readers, w.tick)?.line.text ?? '';
    };
    expect(line()).toBe(`A cave crawler is about in cavern 1, and can walk in. ${name} is down there. [h] Nobody goes there until it is gone.`);
    say(1, true);
    expect(line()).toBe(`A cave crawler is about in cavern 1, and can walk in. ${name} is down there. Nobody goes there now.`);
  });

  it('says before the key that all there is to drink is down there; at a critical thirst it is fetched all the same', () => {
    const { w, beast, say, tileOf, threats } = hall();
    const id = w.spawnDwarf({ at: w.index(8, 12, TOP) });
    w.spawnItem('drink', 'ale', w.index(55, 12, G));
    w.step(1);
    beast(20);
    expect(keepOutOffer(w.readers, strings, 1)).toBe('All we have to drink is down there. [h] Nobody goes there until it is gone.');
    say(1, true);
    w.setNeed(id, 'thirst', 50);
    w.step(400);
    expect(threats().keptOut(tileOf(id))).toBe(false);
    w.setNeed(id, 'thirst', 95);
    w.until(() => w.game.world.entities.get(id, C.Needs)!.thirst < 50, 6000);
    expect(w.game.world.entities.get(id, C.Needs)!.thirst).toBeLessThan(50);
  });
});
