/**
 * Play-test 61: who hunts what fights back (09 § Hunting). A stonecutter who had never held a crossbow went after a boar
 * and died: now a beast that fights back is for those with the skill, unless the player sends anybody.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { ForagingReader } from '@systems/foraging';
import type { Job, JobsReader } from '@systems/jobs';
import { fierceLine, huntWord } from '@ui/fierce-game';
import { jobWaitText } from '@ui/job-wait';
import { jobBlockText } from '@ui/messages';
import { drawAnimalsPanel } from '@ui/panels/animals';
import { drawJobsPanel } from '@ui/panels/jobs';
import { FortressScreen } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from '../ui/ui-fixture';

function hall(seed: string, crossbow: number, species = 'boar') {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const armed = (at: number, level: number, name: string): EntityId => {
    const id = w.spawnDwarf({ at, name, skills: { crossbow: level } });
    const weapon = w.spawnItem('crossbow', 'iron', at);
    const quiver = w.spawnItem('bolt', 'iron', at, 20);
    w.game.world.entities.add(id, C.Equipment, { weapon, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver });
    return id;
  };
  const hunter = armed(w.index(20, 40, Z), crossbow, 'Orm Ashbrow');
  const beast = w.spawnCreature(species, w.index(60, 40, Z), 'wild');
  const set = (extra: Record<string, unknown> = {}): void => {
    expect((w.game.world.applyCommand({ type: 'SetHuntable', species, on: true, ...extra } as unknown as Command) as { ok: boolean }).ok).toBe(true);
  };
  const job = (): Job | undefined => w.readers.of<JobsReader>('11').byKey(`hunt:${beast}`);
  const env = { readers: w.readers, registry: w.game.registry, strings };
  const index = (id: string): number => w.game.registry.table('creatures').index(id);
  return { w, armed, hunter, beast, set, job, env, index };
}

/** The hour in which an open hunt that nobody may go on says so. */
const HOUR = 60;

describe('who hunts what fights back', () => {
  it('nobody without the skill goes after a boar, and Jobs says what it waits for', () => {
    const h = hall('fierce-unfit', 0);
    h.set();
    for (let k = 0; k < HOUR; k += 1) { h.w.step(1); expect(h.job()?.workerId ?? 0).toBe(0); }
    expect(h.job()?.blockedReason).toBe('no_hunter');
    const words = jobBlockText(h.env, h.job() as Job);
    expect(words.short).toBe('no fit hunter');
    expect(words.long).toBe('Waits for a hunter who can stand up to a boar: crossbow or bow level 4. The best has 0. Deer and hares teach it. Animals [n], Wild can send anybody.');
    expect(jobWaitText(h.env, h.job() as Job)).toBe(words.long);
  });

  it('one who has the skill goes, past one nearer who has not', () => {
    const h = hall('fierce-fit', 0);
    const fit = h.armed(h.w.index(12, 40, Z), 4, 'Norna Wolfpick');
    h.set();
    h.w.until(() => (h.job()?.workerId ?? 0) !== 0, 300);
    expect(h.job()?.workerId).toBe(fit);
  });

  it('it is blocked until he has learned it', () => {
    const h = hall('fierce-learns', 3);
    h.set();
    h.w.until(() => h.job()?.blockedReason === 'no_hunter', HOUR + 1);
    h.w.game.world.entities.get(h.hunter, C.Skills)!.level[h.w.game.registry.table('skills').index('crossbow')] = 4;
    h.w.until(() => h.job()?.workerId === h.hunter, 1200);
  });

  it('a bear asks far more, and a deer nothing', () => {
    const h = hall('fierce-asks', 0, 'deer');
    const hunts = h.w.readers.of<ForagingReader>('09');
    expect([hunts.huntSkill('deer'), hunts.huntSkill('boar'), hunts.huntSkill('bear')]).toEqual([0, 4, 14]);
    h.set();
    h.w.until(() => h.job()?.workerId === h.hunter, 300);
  });

  it('not while another of its kind is by it', () => {
    const h = hall('fierce-company', 10);
    const other = h.w.spawnCreature('boar', h.w.index(63, 42, Z), 'wild');
    h.set();
    h.w.until(() => h.job()?.blockedReason === 'no_hunter', HOUR + 1);
    expect(jobBlockText(h.env, h.job() as Job)).toEqual({ short: 'it is not alone', long: 'Waits until the boar is alone: 1 more of its kind is close by.' });
    h.w.movement.teleport(other, h.w.index(100, 100, Z));
    expect(h.w.readers.of<ForagingReader>('09').mayHunt(h.hunter, h.beast)).toBe(true);
  });

  it('sent by the player, anybody goes at once, over a save too; an older save keeps them home', () => {
    const h = hall('fierce-anybody', 0);
    h.set();
    h.w.until(() => h.job()?.blockedReason === 'no_hunter', HOUR + 1);
    const before = roundTrip(h.w.game).game.world.readers.of<ForagingReader>('09');
    expect([before.isHuntable('boar'), before.anybodyHunts('boar')]).toEqual([true, false]);
    h.set({ anybody: true });
    h.w.until(() => h.job()?.workerId === h.hunter, 100);
    expect(roundTrip(h.w.game).game.world.readers.of<ForagingReader>('09').anybodyHunts('boar')).toBe(true);
    // Off, and on again: the skilled alone.
    h.w.game.world.applyCommand({ type: 'SetHuntable', species: 'boar', on: false } as unknown as Command);
    h.set();
    expect(h.w.readers.of<ForagingReader>('09').anybodyHunts('boar')).toBe(false);
  });
});

describe('Animals says who goes', () => {
  function screen(h: ReturnType<typeof hall>) {
    const f = new FortressScreen({
      readers: h.w.readers, registry: h.w.game.registry, ui: defaultUiState(Z),
      submit: (cmd) => { h.w.game.world.applyCommand(cmd); },
      speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(80, 42, true), precondition: () => true,
      registeredPanels: () => h.w.game.world.registrations.panels, announcements: () => h.w.game.world.registrations.announcements, now: () => 0,
    }, keymap, strings);
    const draw = (panel: 'animals' | 'jobs'): string => {
      const s = surface(36, 32);
      const rect = { col: 0, row: 0, cols: 36, rows: 32 };
      if (panel === 'animals') drawAnimalsPanel(s, rect, f.animals, f.ctx);
      else drawJobsPanel(s, rect, f.jobs, f.ctx);
      return s.lines().map((line) => line.trim()).join('\n');
    };
    return { f, draw };
  }

  it('[h] goes from no to the skilled to anybody and back, each in the Hunt column with its line', () => {
    const h = hall('fierce-panel', 0);
    h.w.step(1);
    const { f, draw } = screen(h);
    f.openPanel('animals');
    f.animals.tab = 1;
    expect(draw('animals')).toMatch(/boar x1 +no /);
    f.key(press('h'));
    expect(draw('animals')).toMatch(/boar x1 +skilled /);
    expect(draw('animals').replace(/\n/g, ' ')).toContain('A boar fights back. Only hunters of crossbow or bow level 4 go, and only when it is alone. Nobody yet: the best has 0. Deer and hares teach it.');
    f.key(press('h'));
    expect(draw('animals')).toMatch(/boar x1 +anybody /);
    expect(draw('animals').replace(/\n/g, ' ')).toContain('A boar fights back. Everybody with Hunting on goes after it, and the unskilled may be killed.');
    f.key(press('h'));
    expect(draw('animals')).toMatch(/boar x1 +no /);
  });

  it('it names who goes, and says when nobody hunts; a deer has no such line', () => {
    const h = hall('fierce-names', 4);
    h.armed(h.w.index(12, 40, Z), 9, 'Norna Wolfpick');
    h.set();
    const boar = h.index('boar');
    expect(fierceLine(h.env, boar)).toMatch(/Now: Norna Wolfpick and Orm Ashbrow\.$/);
    expect(fierceLine(h.env, h.index('deer'))).toBeNull();
    expect(huntWord(h.w.readers, strings, h.index('deer'))).toBe('yes');
    for (const dwarfId of h.w.readers.of<JobsReader>('11').workersWithLabor('hunting')) h.w.game.world.applyCommand({ type: 'SetLabor', dwarfId, labor: 'hunting', on: false } as unknown as Command);
    expect(fierceLine(h.env, boar)).toMatch(/Nobody has Hunting on: Labors \[l\]\.$/);
  });

  it('the waiting hunt is among the work in Jobs, not the stuck jobs', () => {
    const h = hall('fierce-jobs', 0);
    h.set();
    h.w.until(() => h.job()?.blockedReason === 'no_hunter', HOUR + 1);
    const { f, draw } = screen(h);
    f.openPanel('jobs');
    expect(draw('jobs')).toMatch(/Hunt boar +no fit hunter/);
    expect(f.jobs.view(f.ctx).rows.map((r) => r.part)).toEqual(['work']);
  });
});
