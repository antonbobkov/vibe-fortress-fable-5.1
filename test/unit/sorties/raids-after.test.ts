/** What the hall is told of a raid that is on its way home (the audit of 2026-12-28). */

import { describe, expect, it } from 'vitest';
import { C, type Body, type Wound } from '@core/components';
import type { PocketResult } from '@core/pocket';
import type { EntityId, Tick } from '@core/types';
import { raidHall } from './raid-hall';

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
