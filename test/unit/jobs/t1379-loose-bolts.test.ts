/**
 * T-1379: a hunter whose quiver runs dry fetches its launcher's ammunition within reach, loose bolts
 * among them, and hunts on (09 § Hunting); one that can fetch none says in its alert where the
 * fortress's bolts lie.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

/** A hunter with a crossbow and one bolt in its quiver, six single bolts loose nearby, and a deer. */
function hunter(seed: string): { w: TestWorld; hunter: EntityId; loose: EntityId[]; log: AnnouncementLog } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const at = w.index(20, 20, 32);
  const id = w.spawnDwarf({ at, skills: { hunting: 10, crossbow: 10 } });
  const weapon = w.spawnItem('crossbow', 'iron', at);
  const quiver = w.spawnItem('bolt', 'iron', at, 1);
  const loose: EntityId[] = [];
  for (let k = 0; k < 6; k += 1) loose.push(w.spawnItem('bolt', 'iron', w.index(14 + k, 24, 32), 1));
  w.game.world.entities.add(id, C.Equipment, { weapon, shield: 0, quiver,
    armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 } });
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(w.game.world.registrations.announcements);
  w.game.world.onEvents((events) => { for (const event of events) log.announce(event, w.readers, w.tick); });
  w.spawnCreature('deer', w.index(35, 20, 32), 'wild');
  return { w, hunter: id, loose, log };
}

describe('T-1379 a hunter out of bolts picks up the loose ones and hunts on', () => {
  it('fetches the loose bolts within reach mid-hunt: no no_ammo alert, the deer brought down', () => {
    const { w, hunter: id } = hunter('t1379-fetch');
    w.until((v) => v.events('HuntKill').length > 0 || v.events('HuntAbandoned').length > 0, 3000);
    expect(w.events('HuntAbandoned')).toEqual([]);
    expect(w.events('HuntKill')[0]).toMatchObject({ hunterId: id });
    expect(w.events('ProjectileFired').length).toBeGreaterThan(1);
  });
});

describe('T-1379 the no-ammunition alert says where the bolts lie', () => {
  it('names the loose bolts it cannot fetch, none in a stockpile', () => {
    const { w, loose, log } = hunter('t1379-alert');
    for (const bolt of loose) expect(w.game.world.applyCommand({ type: 'ForbidItem', itemId: bolt, on: true }).ok).toBe(true);
    w.until((v) => v.events('HuntAbandoned').length > 0, 3000);
    expect(w.events('HuntAbandoned')[0]).toMatchObject({ reason: 'no_ammo' });
    const line = log.lines.find((l) => l.key === 'announce.hunt_no_ammo_loose');
    // The bolt it shot lies loose too, where it fell or broke.
    expect(line?.text).toMatch(/ carries no ammunition for the hunt and can fetch none: [67] bolts loose on the ground, none in a stockpile\.$/);
    expect(line?.severity).toBe('alert');
  });
});
