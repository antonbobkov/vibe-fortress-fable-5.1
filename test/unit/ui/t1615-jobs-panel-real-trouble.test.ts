/**
 * The Jobs panel tells real trouble from old harmless waiting (`panels.md` § Jobs, *Order*): the stuck
 * jobs first, what someone waits for before the rest and the newest first; the work by priority; and
 * the jobs no dwarf has reached for long, that nothing waits for, folded into one row at the end.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { computeLayout } from '@render/cellbuffer';
import { JobsSystem } from '@systems/jobs';
import type { Job, JobsReader } from '@systems/jobs';
import { JOB_ASIDE_DAYS } from '@ui/constants';
import { drawJobsPanel } from '@ui/panels/jobs';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const DAY = TICKS_PER_DAY;

function setup() {
  const w = new TestWorld({ seed: 't-jobs-trouble', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 60 * DAY });
  const sent: Command[] = [];
  const ui = defaultUiState(z);
  const stamp = { value: undefined as string | undefined };
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui, submit: (cmd) => { sent.push(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  const board = (w.game.world.scheduler.byId('11') as JobsSystem).board;
  const now = w.readers.calendar.tick;
  let made = 0;
  /** A job made `days` ago; a blocked one with no way to it has had none for as long, by the hourly clock. */
  const job = (type: string, producer: string, target: Job['target'], days: number, blocked: string | null, more: Partial<Job> = {}): number => {
    const id = board.create(`trouble-${made += 1}`, { type, target, workTile: 'adjacent' });
    Object.assign(board.jobs.get(id) as Job, { producer, state: blocked === null ? 'open' : 'blocked', blockedReason: blocked, createdTick: now - days * DAY, ...more });
    if (blocked === 'unreachable') ui.hintUnreachableSince.push([id, now - days * DAY]);
    return id;
  };
  const tile = (x: number, y: number): Job['target'] => ({ kind: 'tile', ref: w.index(x, y, z) });
  const needs = (item: string): Partial<Job> => ({ inputs: [{ filter: { type: w.game.registry.table('items').index(item) }, count: 1, reserved: [], delivered: [] }] as unknown as Job['inputs'] });
  f.openPanel('jobs');
  return { w, f, ui, sent, board, job, tile, needs, stamp, now };
}

type Fixture = ReturnType<typeof setup>;

function draw(f: FortressScreen, rows = 44, ctx = f.ctx): string[] {
  const s = surface(36, rows);
  drawJobsPanel(s, { col: 0, row: 0, cols: 36, rows }, f.jobs, ctx);
  return s.lines().map((line) => line.slice(1).trimEnd());
}
const text = (f: FortressScreen): string => draw(f).join(' ').replace(/ +/g, ' ');
const parts = (a: Fixture): string[] => a.f.jobs.rows(a.f.ctx).map((r) => `${r.fold ? 'fold' : r.part}:${r.jobs.map((j) => j.id).join(',')}`);

describe('the Jobs panel puts real trouble first', () => {
  it('a patient, then what something waits for, then the newest; the work by priority; the old folded last', () => {
    const a = setup();
    const chop = [0, 1, 2].map((k) => a.job('chop', 'terrain', a.tile(10 + k, 10), 200, 'unreachable'));
    const work = a.job('gather', 'terrain', a.tile(20, 20), 0, null, { priority: 1 });
    const older = a.job('dig', 'terrain', a.tile(30, 30), 8, 'unreachable');
    const newer = a.job('gather', 'terrain', a.tile(31, 30), 2, 'unreachable');
    const bed = a.job('build', 'buildings', { kind: 'building', ref: a.w.build('bed', a.w.index(40, 12, z), 'oak') }, 50, 'missing_input', a.needs('log'));
    const hurt = a.w.spawnDwarf({ at: a.w.index(45, 45, z), name: 'Orm Ashbrow' });
    const suture = a.job('suture', 'health', { kind: 'entity', ref: hurt }, 3, 'missing_input', { inputs: [{ filter: { category: 'textile/thread' }, count: 1, reserved: [], delivered: [] }] as unknown as Job['inputs'] });
    expect(parts(a)).toEqual([`stuck:${suture}`, `stuck:${bed}`, `stuck:${newer}`, `stuck:${older}`, `work:${work}`, `fold:${chop.join(',')}`]);
    const drawn = text(a.f);
    expect(drawn).toContain('Stuck: 2 missing items, 2 no path · 3 set aside');
    // The cell names what is missing, and the line under the list who waits and where it is made.
    expect(drawn).toMatch(/Suture needs thread/);
    expect(drawn).toContain('Orm Ashbrow waits for it. Waiting: 1 thread');
    expect(drawn).toContain('order at a loom');
  });

  it('old digs and new digs with no way to them are two rows, not one', () => {
    const a = setup();
    const old = a.job('dig', 'terrain', a.tile(10, 10), JOB_ASIDE_DAYS, 'unreachable');
    const fresh = [0, 1].map((k) => a.job('dig', 'terrain', a.tile(20 + k, 10), JOB_ASIDE_DAYS - 1, 'unreachable'));
    expect(parts(a)).toEqual([`stuck:${fresh.join(',')}`, `fold:${old}`]);
  });

  it('a hunt whose animal stands out of reach is set aside at once', () => {
    const a = setup();
    const crab = a.w.spawnCreature('cave_crab', a.w.index(60, 60, z), 'wild');
    const hunt = a.job('hunt', 'foraging', { kind: 'entity', ref: crab }, 0, 'unreachable');
    expect(parts(a)).toEqual([`fold:${hunt}`]);
    expect(text(a.f)).toContain('Nothing is stuck · 1 set aside');
  });

  it('a dig the clock leaves out waits its turn among the work', () => {
    const a = setup();
    const lost = a.job('dig', 'terrain', a.tile(30, 10), 1, 'unreachable');
    const turn = a.job('dig', 'terrain', a.tile(10, 10), 1, 'unreachable');
    a.ui.hintUnreachableSince = a.ui.hintUnreachableSince.filter(([id]) => id === lost);
    expect(parts(a)).toEqual([`stuck:${lost}`, `work:${turn}`]);
    a.f.key(press('↓'));
    const drawn = text(a.f);
    expect(drawn).toContain('in its turn');
    expect(drawn).toContain('It waits its turn: the digs before it open the way.');
  });

  it('a build whose input is to be had and waits to be brought is work, not trouble', () => {
    const a = setup();
    a.w.step(1);
    a.w.spawnItem('barrel', 'oak', a.w.index(40, 40, z), 1);
    a.w.spawnItem('raw_stone', 'granite', a.w.index(33, 30, z), 1);
    a.w.setLabor(a.w.spawnDwarf({ at: a.w.index(34, 34, z), name: 'Orm Ashbrow' }), 'construction');
    expect(a.w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'still', origin: a.w.index(30, 30, z) })).toMatchObject({ ok: true });
    a.w.step(1);
    const build = [...a.board.jobs.values()].find((j) => j.producer === 'buildings') as Job;
    Object.assign(build, { state: 'blocked', blockedReason: 'missing_input', workerId: 0 });
    const row = a.f.jobs.rows(a.f.ctx).find((r) => r.jobs.some((j) => j.id === build.id));
    expect(row?.part).toBe('work');
    expect(text(a.f)).not.toContain('Stuck');
  });

  it('a tree on the site of a planned building is stuck however old, and names the building', () => {
    const a = setup();
    const still = a.w.build('still', a.w.index(30, 30, z), 'oak');
    (a.w.game.world.entities.get(still, C.Building) as { state: string }).state = 'planned';
    const chop = a.job('chop', 'terrain', a.tile(30, 30), 200, 'unreachable');
    expect(parts(a)).toEqual([`stuck:${chop}`]);
    expect(text(a.f)).toContain('Still #1 waits for it. No path');
  });
});

describe('the row of the jobs set aside', () => {
  function old(): Fixture & { chop: number[]; gather: number[] } {
    const a = setup();
    const chop = [0, 1, 2].map((k) => a.job('chop', 'terrain', a.tile(10 + k, 10), 200, 'unreachable'));
    const gather = [0, 1].map((k) => a.job('gather', 'terrain', a.tile(20 + k, 10), 40, 'unreachable'));
    return { ...a, chop, gather };
  }

  it('says what it holds; Enter lists it by kind and folds it again', () => {
    const a = old();
    expect(draw(a.f).some((row) => /Set aside x5 +no path$/.test(row))).toBe(true);
    expect(text(a.f)).toContain('No dwarf can reach these 5 jobs, and nothing waits for them: chop x3, gather x2. [Enter] list them.');
    a.f.key(press('Enter'));
    expect(parts(a)).toEqual([`fold:${[...a.gather, ...a.chop].join(',')}`, `aside:${a.gather.join(',')}`, `aside:${a.chop.join(',')}`]);
    a.f.key(press('Enter'));
    expect(parts(a)).toHaveLength(1);
  });

  it('[x] and [p] send nothing on the row itself, and act on one kind once it is listed', () => {
    const a = old();
    a.f.key(press('x'));
    a.f.key(press('p'));
    expect(a.sent).toEqual([]);
    expect(a.f.statusRow2()).toContain('choose one kind');
    a.f.key(press('Enter'));
    a.f.key(press('↓'));
    a.f.key(press('x'));
    expect(a.sent).toEqual(a.gather.map((jobId) => ({ type: 'CancelJob', jobId })));
  });

  it('a text filter finds a job set aside with no key', () => {
    const a = old();
    a.f.jobs.filter.value = 'chop';
    expect(parts(a)).toEqual([`aside:${a.chop.join(',')}`]);
  });

  it('the panel opens again at its top, folded', () => {
    const a = old();
    a.job('dig', 'terrain', a.tile(30, 30), 1, 'unreachable');
    a.f.key(press('↓'));
    a.f.key(press('Enter'));
    expect(parts(a)).toHaveLength(4);
    a.f.openPanel('orders');
    a.f.openPanel('jobs');
    expect(parts(a)).toHaveLength(2);
    expect(a.f.jobs.list.selected).toBe(0);
  });
});

describe('the Jobs panel from frame to frame', () => {
  it('the cursor stays on its row when a new trouble comes above it', () => {
    const a = setup();
    const dig = a.job('dig', 'terrain', a.tile(10, 10), 5, 'unreachable');
    expect(a.f.jobs.selected(a.f.ctx)?.id).toBe(dig);
    a.job('gather', 'terrain', a.tile(20, 10), 0, 'unreachable');
    expect(a.f.jobs.selected(a.f.ctx)?.id).toBe(dig);
    expect(a.f.jobs.list.selected).toBe(1);
  });

  it('reads the board once while the world stands still, however many frames are drawn', () => {
    const a = setup();
    for (let k = 0; k < 135; k += 1) a.job('chop', 'terrain', a.tile(10 + (k % 40), 10 + Math.floor(k / 40)), 200, 'unreachable');
    const reader = a.w.readers.of<JobsReader>('11');
    const list = reader.list.bind(reader);
    let reads = 0;
    (reader as { list: JobsReader['list'] }).list = (state) => { reads += 1; return list(state); };
    let stamp = 'a';
    const ctx = { ...a.f.ctx, worldStamp: () => stamp };
    for (let k = 0; k < 10; k += 1) draw(a.f, 44, ctx);
    expect(reads).toBe(1);
    stamp = 'b';
    draw(a.f, 44, ctx);
    expect(reads).toBe(2);
  });

  it('says what the dwarves are at', () => {
    const a = setup();
    for (let k = 0; k < 3; k += 1) a.w.spawnDwarf({ at: a.w.index(30 + k, 30, z), name: `Orm ${k}` });
    expect(text(a.f)).toContain('Dwarves: 3 idle');
  });

  it('the clock of the jobs with no way to them runs with the hints turned off', () => {
    const a = setup();
    a.f.settings.hintsEnabled = false;
    const id = a.job('gather', 'terrain', a.tile(20, 10), 1, 'unreachable');
    a.ui.hintUnreachableSince = [];
    expect(a.f.hints.noPathClock()).toBeNull();
    a.w.spawnDwarf({ at: a.w.index(30, 30, z), name: 'Orm' });
    a.f.hints.onEvents([{ type: 'HourPassed', tick: a.now + TICKS_PER_HOUR } as never], a.w.readers, false);
    expect(a.f.hints.noPathClock()?.get(id)).toBe(a.now);
  });
});
