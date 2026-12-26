/**
 * T-1737 (play-test 51, finding 6): the hum tells of each foe once and of none that lies senseless, and those a party
 * left behind senseless in the frost die of it (18 § Party AI, Left behind; § Stealth, the hum).
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Party } from '@core/components';
import type { GameEvent } from '@core/events';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { LEFT_FROST_HOURS } from '@systems/threats/constants';
import { leftInFrost } from '@systems/threats/frost';
import { spawnHostileMember } from '@systems/threats/parties';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from '../ui/ui-fixture';

function lying(cold: number) {
  const w = new TestWorld({ seed: 't1737', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const e = w.game.world.entities;
  const partyId = e.create('party');
  e.add(partyId, C.Party, { civ: 'gloam', purpose: 'thief', members: [], leaderId: 0, state: 'gone', goalTile: 0, goalEntity: 0,
    arrivedTick: 0, stateSince: w.tick, loot: [], edge: 'w', size: 2 } as Party);
  const thieves = [4, 6].map((x) => spawnHostileMember(w.game.world, registry, w.game.world.rngFor('18'), partyId, 'gloam_snatcher', 'thief', w.index(x, 24, Z), 1, true));
  for (const id of thieves) {
    e.get(id, C.Body)!.conscious = false;
    e.get(id, C.Hostile)!.leftBehind = w.tick;
    w.forceTemperature(w.index(e.get(id, C.Position)!.x, 24, Z), cold);
  }
  const out: GameEvent[] = [];
  const ctx: TickContext = { ...(w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId('18') as GameSystem), emit: (ev) => { out.push(ev); } };
  const log = new AnnouncementLog(strings, registry);
  log.register(w.game.world.registrations.announcements);
  const said = (): string[] => out.flatMap((ev) => log.announce(ev, w.readers, w.tick)?.line.text ?? []);
  return { w, e, thieves: thieves as [EntityId, EntityId], out, ctx, said };
}

describe('T-1737 under the snow', () => {
  it('two thieves left senseless in the frost die of it together, and one line tells it', () => {
    const f = lying(-30);
    f.e.get(f.thieves[1], C.Hostile)!.frostHours = 5;
    for (let h = 0; h < LEFT_FROST_HOURS - 6; h += 1) leftInFrost(f.ctx);
    expect(f.out).toEqual([]);
    leftInFrost(f.ctx);
    expect(f.out.filter((ev) => ev.type === 'CreatureDied').map((ev) => [ev['id'], ev['cause']])).toEqual(f.thieves.map((id) => [id, 'cold']));
    expect(f.said()).toEqual([expect.stringMatching(/^Two thieves lie dead (under the snow|in the frost), to the west\. Nobody came back for them\.$/)]);
  });

  it('in a cold that does not wound they lie as they lay', () => {
    const f = lying(5);
    for (let h = 0; h < LEFT_FROST_HOURS + 5; h += 1) leftInFrost(f.ctx);
    expect(f.out).toEqual([]);
    expect(f.e.get(f.thieves[0], C.Hostile)!.frostHours).toBeUndefined();
  });
});
