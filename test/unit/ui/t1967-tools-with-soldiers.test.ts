/**
 * T-1967: nobody dug for 46 days, for both picks were with soldiers, and Jobs said "Nothing is stuck". A job that has
 * waited a day for a tool that only soldiers hold is stuck in Jobs, with the reason at its head, and after three days
 * the log says it once a season (`panels.md` § Jobs, *Who has the tools*; 24 § Announcements and the log, No pick is free).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import { AnnouncementLog } from '@ui/announcements';
import { drawJobsPanel, JobsPanel } from '@ui/panels/jobs';
import type { PanelContext } from '@ui/panels/context';
import { toolOutNews, toolsOut } from '@ui/tool-out';
import { TestWorld } from '../../scenarios/test-world';
import { makeSquad } from '../../scenarios/wild-squad-arena';
import { registry, strings, surface } from './ui-fixture';

const DAY = TICKS_PER_DAY;

/** Three miners, the first two with the hall's picks (or axes) and swords, and two digs (or trees) out of everybody's way. */
function setup(tool: 'pick' | 'axe' = 'pick') {
  const w = new TestWorld({ seed: 't1967-picks', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  const ids = ['Torvald', 'Nanna', 'Dis'].map((name, i) => w.spawnDwarf({ at: w.index(12 + i, 10, Z), name })) as [EntityId, EntityId, EntityId];
  for (const id of ids.slice(0, 2)) {
    const p = world.entities.get(id, C.Position)!;
    const item = w.spawnItem(tool, 'iron', w.index(p.x, p.y, p.z));
    world.services.items!.attachToCarrier(item, id);
    world.entities.add(id, C.Worker, { ...world.entities.get(id, C.Worker)!, toolId: item });
  }
  const ctx = {
    readers: w.readers, registry, strings, submit: () => {}, openPanel: () => {}, focusOn: () => {}, shiftLetters: new Set<string>(), shiftClick: () => false,
  } as unknown as PanelContext;
  const order = (): void => {
    const tiles = [w.index(20, 20, tool === 'pick' ? Z - 1 : Z), w.index(21, 20, tool === 'pick' ? Z - 1 : Z)];
    if (tool === 'axe') for (const t of tiles) w.map.setKind(t, TileKind.Tree, w.game.registry.table('materials').index('pine'));
    world.applyCommand(tool === 'pick' ? { type: 'Designate', kind: 'channel', tiles: tiles.map((t) => t + w.map.w * w.map.h), priority: 5 } : { type: 'Designate', kind: 'chop', tiles, priority: 5 });
  };
  const jobs = () => w.readers.of<JobsReader>('11').list();
  const panel = (): string => {
    const s = surface(40, 60);
    drawJobsPanel(s, { col: 0, row: 0, cols: 40, rows: 60 }, new JobsPanel(), ctx);
    return s.lines().join(' ').replace(/\s+/g, ' ');
  };
  return { w, world, ctx, ids, order, jobs, panel };
}

describe('T-1967 the picks are with soldiers', () => {
  it('a day on, the digs are stuck at the head of Jobs with the reason, and the log says it after three days, once a season', () => {
    const { w, ctx, ids, order, jobs, panel } = setup();
    makeSquad(w, 'The Hearthguard', [ids[0], ids[1]], false, w.index(12, 10, Z));
    order();
    w.step(DAY - 50);
    expect(jobs().filter((j) => j.tool === 'pick').length).toBe(2);
    expect(panel()).not.toContain('No pick is free');
    const told: string[] = [];
    const log = new AnnouncementLog(strings, registry);
    const said: number[] = [];
    // Four days are played; the days after are asked of the same hall.
    for (let day = 1; day <= DAYS_PER_SEASON + 6; day += 1) {
      if (day <= 4) w.step(DAY);
      if (log.toolOutAlert(w.readers, told, w.readers.calendar.tick + Math.max(0, day - 4) * DAY) !== null) said.push(day);
      if (day === 1) {
        expect(panel()).toContain('Stuck: 2 no free pick');
        expect(panel()).toContain('No pick is free. 2 are with soldiers. Make a pick [o], or set their squad to Off [m].');
      }
    }
    expect(jobs().filter((j) => j.tool === 'pick').length).toBe(2);
    // The third day after the day it began, and again in the next season.
    expect(said[0]).toBe(4);
    expect(said).toHaveLength(2);
    expect(log.lines.map((l) => l.text)[0]).toBe('Nobody can dig. No pick is free. 2 are with soldiers. Make a pick [o], or set their squad to Off [m].');
    expect(log.lines[0]?.severity).toBe('alert');
    expect(w.map.unpack(log.lines[0]?.focus as number)).toMatchObject({ x: 20, y: 20 });
    expect(toolsOut(ctx, jobs())[0]?.jobs).toHaveLength(2);
  }, 120_000);

  it('a hall with a free pick, with a miner who holds one, or with the squad off duty says nothing', () => {
    const { w, world, ctx, ids, jobs } = setup();
    const waiting = [{ id: 1, state: 'open' as const, blockedReason: null, tool: 'pick' as const, createdTick: -2 * DAY }];
    expect(toolsOut(ctx, waiting)).toEqual([]);
    const squad = makeSquad(w, 'The Hearthguard', [ids[0]], false, w.index(12, 10, Z));
    // Nanna digs with the other.
    expect(toolsOut(ctx, waiting)).toEqual([]);
    world.applyCommand({ type: 'SetSquadMembers', squadId: squad, members: [ids[0], ids[1]] });
    expect(toolsOut(ctx, waiting)[0]?.text).toBe('No pick is free. 2 are with soldiers.');
    // A job of today has not waited yet, and one blocked for another reason does not wait for a pick.
    expect(toolsOut(ctx, [{ ...waiting[0]!, createdTick: w.readers.calendar.tick }])).toEqual([]);
    expect(toolsOut(ctx, [{ ...waiting[0]!, state: 'blocked', blockedReason: 'unreachable' }])).toEqual([]);
    world.applyCommand({ type: 'SetSquadMode', squadId: squad, mode: 'off' });
    expect(toolsOut(ctx, waiting)).toEqual([]);
    world.applyCommand({ type: 'SetSquadMode', squadId: squad, mode: 'train' });
    expect(toolsOut(ctx, waiting)).toHaveLength(1);
    w.map.setKind(w.index(18, 18, Z), TileKind.Floor, 1);
    w.spawnItem('pick', 'iron', w.index(18, 18, Z));
    expect(toolsOut(ctx, waiting)).toEqual([]);
    const told = ['out:pick:0'];
    expect(toolOutNews(ctx, told, 9 * DAY)).toBeNull();
    expect(told).toEqual([]);
    expect(jobs().filter((j) => j.tool === 'pick')).toHaveLength(0);
  });

  it('says the same of the axes and the trees', () => {
    const { w, ctx, ids, order, panel } = setup('axe');
    makeSquad(w, 'The Hearthguard', [ids[0], ids[1]], false, w.index(12, 10, Z));
    order();
    w.step(DAY + 50);
    expect(panel()).toContain('No axe is free. 2 are with soldiers. Make an axe [o], or set their squad to Off [m].');
    const told = ['out:axe:-3'];
    expect(toolOutNews(ctx, told, w.readers.calendar.tick)?.text).toMatch(/^Nobody can fell trees\. No axe is free\./);
  }, 60_000);
});
