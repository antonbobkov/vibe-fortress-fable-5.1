/** What the hall is told of a raid that is on its way home (the audit of 2026-12-28). */

import { describe, expect, it } from 'vitest';
import { C, type Body, type Wound } from '@core/components';
import type { PocketResult } from '@core/pocket';
import type { EntityId, Tick } from '@core/types';
import { goblinsAt, raidHall, type RaidHall } from './raid-hall';

const cut = (createdTick: Tick): Wound => ({ type: 'cut', severity: 'light', bleed: 0, pain: 1, healRemaining: 90_000, damage: 1, bandaged: true, sutured: false, splinted: false, cleaned: true, dressed: false, infected: false, infectedSince: 0, createdTick });
const withCut = (body: Body, createdTick: Tick): Body => ({ ...body, parts: body.parts.map((p, k) => (k === 1 ? { ...p, wounds: [...p.wounds, cut(createdTick)] } : p)) });

describe('27 § The road, the runner', () => {
  it('tells of those who were hurt there, and of no wound that one went with', () => {
    const h = raidHall({ squad: 'iron5', minDays: 3 });
    const { entities } = h.w.game.world;
    const [old, hurt] = h.fighters as [EntityId, EntityId];
    entities.add(old, C.Body, withCut(entities.get(old, C.Body)!, h.w.game.tick - 100));
    h.fated((r, input): PocketResult => ({
      ...r, outcome: 'won', home: [...h.fighters], left: [], dead: [], bodies: [], taken: [], holders: { ...r.holders, came: 1, standing: 0 }, slain: [],
      back: input.party.rows.map((row) => (row.id !== hurt ? row : { ...row, components: { ...row.components, [C.Body.name]: withCut(row.components[C.Body.name] as Body, input.startTick + 50) } })),
    }));
    expect(h.send()).toBe('ok');
    h.w.until(() => h.reader().current()?.runner !== undefined, 14 * 1200);
    const { runner } = h.reader().current()!;
    expect(runner!.hurt).toEqual([hurt]);
    // Neither of them is sent to run for it.
    expect([old, hurt]).not.toContain(runner!.id);
  }, 180_000);
});

describe('27 § The muster, a foe while the party gathers', () => {
  const state = (h: RaidHall): string => h.reader().sent().at(-1)!.state;
  const called = (h: RaidHall): EntityId[] => [...h.fighters, h.home[0]!].filter((id) => h.w.game.world.entities.get(id, C.Brain)?.behavior === 'march');
  /** A raid of the schedule's own: its warning comes with the next day, and it with the day after. */
  const due = (h: RaidHall): void => {
    const { schedule } = h.w.game.world.scheduler.byId('18') as unknown as { schedule: Map<string, { nextTick: number; earliestTick: number }> };
    Object.assign(schedule.get('raid')!, { nextTick: h.w.tick, earliestTick: 0 });
  };

  for (const at of ['mustering', 'leaving'] as const) {
    it(`a warning calls it off while they are ${at}, and leaves nobody called`, () => {
      const h = raidHall({ squad: 'iron5', minDays: 1, startTick: 120 * 1200, peril: 3 });
      expect(h.send({ hands: [h.home[0]!] })).toBe('ok');
      h.w.until(() => state(h) === at && called(h).length > 0, 4800);
      if (at === 'leaving') h.w.step(20);
      due(h);
      // They are kept from the edge till the day is over, when the warning comes.
      h.w.until(() => {
        for (const id of [...h.fighters].slice(0, 2)) if (state(h) === at) h.w.game.movement.teleport(id, h.w.index(30, 30, 32));
        return h.w.events('ThreatWarning').length > 0;
      }, 2400);
      h.w.step(15);
      expect(h.reader().sent().at(-1)).toMatchObject({ state: 'cancelled' });
      expect(h.w.events('SortieCancelled').map((e) => e['why'])).toEqual(['threat']);
      h.w.step(200);
      expect(called(h)).toEqual([]);
      // While it is about none is sent, and once it is over one may go again.
      expect(h.send()).toBe('threat_near');
    }, 180_000);
  }

  it('goblins on the map call it off on the way to the edge', () => {
    const h = raidHall({ squad: 'iron5', minDays: 1 });
    expect(h.send()).toBe('ok');
    h.w.until(() => state(h) === 'leaving', 4800);
    goblinsAt(h.w, 80, 80);
    h.w.step(15);
    expect(state(h)).toBe('cancelled');
  }, 120_000);
});
