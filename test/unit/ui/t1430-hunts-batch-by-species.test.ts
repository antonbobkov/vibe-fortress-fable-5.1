/**
 * T-1430: open hunts batch by species (`panels.md` § Jobs): fifteen deer and fourteen foxes marked
 * to hunt with no hunter are two rows, `Hunt deer ×15` and `Hunt fox ×14`; a claimed hunt keeps its
 * own row with its hunter's name; `[x]` on a hunt batch stops the species' hunting and cancels them.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import { JobsSystem } from '@systems/jobs';
import { drawJobsPanel } from '@ui/panels/jobs';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup() {
  const w = new TestWorld({ seed: 't1430-hunts', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 60 * TICKS_PER_DAY });
  const sent: Command[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => { sent.push(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  const board = (w.game.world.scheduler.byId('11') as JobsSystem).board;
  f.openPanel('jobs');
  const hunts = (species: string, n: number, y: number): number[] => {
    const ids: number[] = [];
    for (let k = 0; k < n; k += 1) {
      const animal = w.spawnCreature(species, w.index(20 + k, y, z), 'wild');
      ids.push(board.create(`t1430-${species}-${k}`, { type: 'hunt', target: { kind: 'entity', ref: animal }, workTile: 'adjacent', data: { animal } }));
    }
    return ids;
  };
  return { w, f, sent, board, hunts };
}

function draw(f: FortressScreen, rows = 40): string[] {
  const s = surface(36, rows);
  drawJobsPanel(s, { col: 0, row: 0, cols: 36, rows }, f.jobs, f.ctx);
  return s.lines().map((line) => line.slice(1).trimEnd());
}

describe('T-1430 Jobs batches open hunts by species', () => {
  it('15 deer and 14 foxes to hunt are two rows, each with no worker', () => {
    const a = setup();
    a.hunts('deer', 15, 20);
    a.hunts('fox', 14, 24);
    expect(a.f.jobs.rows(a.f.ctx).map((r) => r.jobs.length)).toEqual([15, 14]);
    const rows = draw(a.f);
    expect(rows.some((row) => /Hunt deer x15 +no worker$/.test(row))).toBe(true);
    expect(rows.some((row) => /Hunt fox x14 +no worker$/.test(row))).toBe(true);
  });

  it('a claimed hunt keeps its own row with its hunter', () => {
    const a = setup();
    const ids = a.hunts('deer', 15, 20);
    const hunter = a.w.spawnDwarf({ at: a.w.index(30, 30, z), name: 'Orm Ashbrow' });
    const job = a.board.jobs.get(ids[2] as number)!;
    job.state = 'fetching';
    job.workerId = hunter as EntityId;
    expect(a.f.jobs.rows(a.f.ctx).map((r) => r.jobs.length).sort((x, y) => x - y)).toEqual([1, 14]);
    expect(draw(a.f).some((row) => /Hunt deer +Orm Ashbrow$/.test(row))).toBe(true);
  });

  it('[x] on the batch stops hunting deer and cancels the fifteen', () => {
    const a = setup();
    const ids = a.hunts('deer', 15, 20);
    a.f.key(press('x'));
    const deer = a.w.game.world.entities.get(a.board.jobs.get(ids[0] as number)!.target.ref, C.Creature)!.species;
    expect(a.sent).toEqual([{ type: 'SetHuntable', species: deer, on: false }, ...ids.map((jobId) => ({ type: 'CancelJob', jobId }))]);
  });
});
