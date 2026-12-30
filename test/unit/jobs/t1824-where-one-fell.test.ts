/**
 * T-1824 (play-test 60): nobody walks alone to a body beside the beast that killed the first (11 § Blocking and retry,
 * *Where one of us fell*).
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { JobsReader } from '@systems/jobs';
import { AnnouncementLog } from '@ui/announcements';
import { fetchKey, leaveKey } from '@ui/death-places';
import { jobBlockText } from '@ui/messages';
import { deadRows } from '@ui/panels/look-dead';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const LAKE = 20;
const HOME = 70;

/** Unn dies by a boar at (`at`, 40); the hall, with a coffin that stands ready, is at (70, 40). The boar stands where it is put. */
function lake(seed: string, at = LAKE) {
  const w = new TestWorld({ seed: `t1824-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 10 * TICKS_PER_DAY });
  const world = w.game.world;
  w.build('coffin', w.index(HOME, 40, Z), 'granite');
  const workers = [0, 1, 2].map((k) => w.spawnDwarf({ at: w.index(HOME + k, 44, Z) }));
  const unn = w.spawnDwarf({ at: w.index(at, 40, Z), name: 'Unn Hollowroot' });
  /** A pen, for a boar that stays where it is put. */
  const pen = (x: number) => { for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const) w.carve(w.index(x + dx, 40 + dy, Z), TileKind.Wall); return w.index(x, 40, Z); };
  let home = pen(at === LAKE ? at + 4 : at - 5);
  let boar = w.spawnCreature('boar', home, 'wild');
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(world.registrations.announcements);
  const lines: string[] = [];
  world.onEvents((batch) => { for (const e of batch) if (e.type === 'CreatureDied' || e.type === 'DeadAwaited') { const said = log.announce(e as unknown as GameEvent, w.readers, w.tick); if (said !== null) lines.push(said.line.text); } });
  /** Steps, and gives how near the lake any of the living came. */
  const go = (ticks: number): number => {
    let near = Infinity;
    for (let k = 0; k < ticks; k += 1) {
      // One that starved in its pen, or left the map: another of its kind counts as it does.
      if (!world.entities.alive(boar)) boar = w.spawnCreature('boar', home, 'wild');
      w.step(1);
      for (const id of workers) near = Math.min(near, Math.abs((world.entities.get(id, C.Position)?.x ?? 999) - at));
    }
    return near;
  };
  world.emit({ type: 'DamageDealt', defenderId: unn, attackerId: boar, part: 'torso', damageType: 'edge', amount: 400 });
  for (let k = 0; k < 40 && world.entities.with(C.Corpse).length === 0; k += 1) go(25);
  go(2);
  const body = world.entities.with(C.Corpse)[0] as EntityId;
  const jobs = (): JobsReader => w.readers.of<JobsReader>('11');
  const bury = () => jobs().byKey(`bury:${body}`);
  const card = (): string => (deadRows({ readers: w.readers, registry: w.game.registry, strings }, body) ?? [])[1]?.text ?? '';
  const say = (how: string) => world.applyCommand({ type: 'FetchDead', dwarfId: unn, how } as never);
  return { w, world, unn, killer: boar, body, jobs, bury, card, say, go, lines, move: (x: number) => { home = pen(x); w.movement.teleport(boar, home); w.step(3); w.movement.teleport(boar, home); } };
}

const why = (h: ReturnType<typeof lake>, job: ReturnType<ReturnType<typeof lake>['bury']>): string =>
  jobBlockText({ readers: h.w.readers, registry: h.w.game.registry, strings }, job as never).long;

describe('T-1824 where one of us fell', () => {
  it('play-test 65: buried while the boar was off, with the boar back when the days are over, nobody is said to go now', () => {
    const h = lake('buried');
    h.move(90);
    h.w.until(() => { h.go(5); return h.w.readers.of<BuildingsReader>('14').hallDead().find((d) => d.id === h.unn)?.buried === true; }, 3 * TICKS_PER_DAY);
    h.move(LAKE + 4);
    h.go(5 * TICKS_PER_DAY);
    expect(h.jobs().deathPlaces().find((p) => p.id === h.unn)).toMatchObject({ told: true });
    expect(h.lines.filter((l) => l.includes('has lain out there'))).toEqual([]);
  });

  it('nobody goes for the body while the boar is about, and the line, the job and the body say why; when it has gone somebody goes', () => {
    const h = lake('waits');
    expect(h.lines[0]).toMatch(/^Unn Hollowroot .*\. Nobody goes for the body while the boar is about there, for 4 days at most\. \[x\] Leave Unn Hollowroot there for now\.$/);
    expect(h.go(6 * TICKS_PER_HOUR)).toBeGreaterThan(30);
    expect(h.bury()).toMatchObject({ state: 'blocked', blockedReason: 'death_place' });
    expect(why(h, h.bury())).toBe('Waits: the boar is still about where Unn Hollowroot was killed. Nobody goes there until it is gone, 4 days at most.');
    expect(h.card()).toBe('Nobody goes for the body: the boar is still about here. 4 days more at most. [x] leaves it here for now.');
    h.move(90);
    h.w.until(() => (h.go(5), h.bury() === undefined || h.bury()?.state !== 'blocked'), TICKS_PER_DAY);
    expect(h.go(TICKS_PER_DAY)).toBeLessThan(3);
  });

  it('after some days with no answer it is told, and somebody goes', () => {
    const h = lake('days');
    expect(h.go(4 * TICKS_PER_DAY - 2 * TICKS_PER_HOUR)).toBeGreaterThan(30);
    h.go(4 * TICKS_PER_HOUR);
    expect(h.lines).toContain('Unn Hollowroot has lain out there for 4 days, and the boar is still about. Whoever fetches the dead goes now. [x] leaves the body there for now.');
    expect(h.bury()?.blockedReason).not.toBe('death_place');
  });

  it('[x] leaves the body for as long as the boar is about, and takes that back; [b] on the body has it fetched now', () => {
    const h = lake('left');
    const orders = leaveKey(h.w.readers, 0);
    expect(orders).toEqual([{ type: 'FetchDead', dwarfId: h.unn, how: 'leave' }]);
    expect(h.world.applyCommand(orders[0] as never)).toMatchObject({ ok: true });
    h.w.step(2);
    expect(h.lines.at(-1)).toBe('Unn Hollowroot lies out there until the boar is gone. The friends will have their say, and perhaps the dead. [x] takes that back.');
    expect(h.go(5 * TICKS_PER_DAY)).toBeGreaterThan(30);
    expect(h.bury()).toMatchObject({ blockedReason: 'death_place' });
    expect(why(h, h.bury())).toBe('Waits: Unn Hollowroot is left there until the boar is gone. [x] takes that back.');
    expect(h.card()).toBe('Left here until the boar is gone. [x] takes that back.');
    expect(leaveKey(h.w.readers, h.body)).toEqual([{ type: 'FetchDead', dwarfId: h.unn, how: 'wait' }]);
    expect(fetchKey(h.w.readers, h.body)).toEqual({ type: 'FetchDead', dwarfId: h.unn, how: 'now' });
    expect(h.say('now')).toMatchObject({ ok: true });
    h.w.step(2);
    expect(h.lines.at(-1)).toBe('Somebody goes for Unn Hollowroot, whether the boar is about or not.');
    expect(h.card()).toBe('To be fetched, though the boar is still about here.');
    h.go(3 * TICKS_PER_HOUR);
    expect(h.bury()?.blockedReason).not.toBe('death_place');
    expect([h.say('never'), h.world.applyCommand({ type: 'FetchDead', dwarfId: h.killer, how: 'leave' } as never)]).toMatchObject([{ ok: false, reason: 'bad_setting' }, { ok: false, reason: 'not_found' }]);
  });

  it('nor does anybody go there for other work or a dropped pick, and a pick elsewhere is taken', () => {
    const h = lake('reeds');
    const { w } = h;
    w.spawnItem('pick', 'iron', w.index(LAKE + 1, 42, Z));
    const digger = w.spawnDwarf({ at: w.index(HOME, 46, Z), skills: { mining: 5 } });
    w.setLabor(digger, 'mining');
    const board = h.jobs();
    const reeds = (h.world.scheduler.byId('11') as unknown as { board: { create(key: string, spec: unknown): number } }).board;
    const far = reeds.create('t1824-far', { type: 'haul_to_stockpile', target: { kind: 'tile', ref: w.index(LAKE + 5, 43, Z) } });
    const off = reeds.create('t1824-off', { type: 'haul_to_stockpile', target: { kind: 'tile', ref: w.index(LAKE + 12, 43, Z) } });
    expect([board.get(far)?.blockedReason, board.get(off)?.blockedReason]).toEqual(['death_place', null]);
    expect(h.world.applyCommand({ type: 'Designate', tiles: [w.index(HOME, 50, Z - 1)], kind: 'dig', priority: 4 } as never)).toMatchObject({ ok: true });
    w.carve(w.index(HOME - 1, 50, Z), TileKind.StairsDown);
    w.carve(w.index(HOME - 1, 50, Z - 1), TileKind.StairsUp);
    h.go(4 * TICKS_PER_HOUR);
    const job = () => board.list().find((j) => j.producer === 'terrain');
    expect(job()).toMatchObject({ state: 'blocked', blockedReason: 'death_place', workerId: 0 });
    w.spawnItem('pick', 'iron', w.index(HOME + 4, 46, Z));
    h.w.until(() => (h.go(5), job() === undefined || job()?.workerId === digger), 4 * TICKS_PER_HOUR);
  });

  it('a hungry dwarf eats what lies elsewhere first, and there only when nothing else is left', () => {
    const h = lake('hunger');
    const { w } = h;
    const eater = w.spawnDwarf({ at: w.index(LAKE + 14, 40, Z) });
    const near = w.spawnItem('easy_meal', 'dimcap', w.index(LAKE + 6, 44, Z));
    const far = w.spawnItem('easy_meal', 'dimcap', w.index(LAKE + 40, 44, Z));
    w.setNeed(eater, 'hunger', 90);
    w.until(() => (h.go(5), !w.game.world.entities.alive(far) || !w.game.world.entities.alive(near)), TICKS_PER_DAY);
    expect([near, far].map((id) => w.game.world.entities.alive(id))).toEqual([true, false]);
    w.setNeed(eater, 'hunger', 90);
    w.until(() => (h.go(5), !w.game.world.entities.alive(near)), TICKS_PER_DAY);
    expect(w.game.world.entities.alive(near)).toBe(false);
  });

  it('by the hall the body alone waits, and only while the beast is beside it', () => {
    const h = lake('door', HOME - 6);
    expect(h.jobs().deathPlaces()).toMatchObject([{ id: h.unn, near: true, waits: true }]);
    h.move(40);
    h.go(3 * TICKS_PER_HOUR);
    expect(h.jobs().deathPlaces()[0]?.waits ?? false).toBe(false);
    expect(h.bury()?.blockedReason ?? null).not.toBe('death_place');
  });

  it('a raider who kills one leaves no such place: the alert is there for them', () => {
    const w = new TestWorld({ seed: 't1824-raider', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const z = w.game.world.map.columnSurfaceZ(48, 48);
    const [bandit, wolf] = [w.spawnCreature('hillfolk_bandit', w.index(20, 20, z), 'hostile:hillfolk'), w.spawnCreature('wolf', w.index(60, 60, z), 'wild')];
    const dead = [[bandit, w.index(21, 20, z)], [wolf, w.index(61, 60, z)]].map(([by, at]) => {
      const id = w.spawnDwarf({ at: at as number });
      w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: by as number, part: 'torso', damageType: 'edge', amount: 400 });
      return id;
    });
    w.until(() => dead.every((id) => !w.game.world.entities.alive(id)), 200);
    w.step(2);
    expect(w.readers.of<JobsReader>('11').deathPlaces().map((p) => p.id)).toEqual([dead[1]]);
  });

  it('is kept in a save, and a hall with no such place saves none', () => {
    const h = lake('save');
    h.say('leave');
    const again = roundTrip(h.w.game).game;
    expect(again.world.readers.of<JobsReader>('11').deathPlaces()).toEqual(h.jobs().deathPlaces());
    const saved = (w: TestWorld): object => (w.game.world.scheduler.byId('11') as unknown as { serialize(): object }).serialize();
    expect('deaths' in saved(new TestWorld({ seed: 't1824-none', world: 'flat-test', embark: 'none' }))).toBe(false);
  });
});

describe('T-1833 the days the hall waits by its own rule', () => {
  it('do not make a ghost of the dead', () => {
    const s = lake('ghost');
    s.move(LAKE + 4);
    // No coffin: she stays where she is, and only the days are looked at.
    s.world.entities.with(C.Building).forEach((id) => s.world.entities.destroy(id));
    const days = (n: number): number => { for (let d = 0; d < n; d += 1) { for (let h = 0; h < 24; h += 1) { for (const id of s.world.entities.with(C.Needs)) for (const need of ['hunger', 'thirst', 'rest'] as const) s.w.setNeed(id, need, 0); s.go(TICKS_PER_HOUR); } } return s.w.events('Lingered').length; };
    expect(days(5)).toBe(0);
    expect(days(3)).toBe(1);
  }, 120_000);
});
