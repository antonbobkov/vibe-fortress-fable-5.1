/**
 * T-1263: under the Hearth alert Mood's Helps lines blamed idleness ("work: dig, chop or order
 * goods") and never named the alert that kept every civilian in shelter, and the −10 stench had no
 * Helps line at all (play-test 19, finding 2). Now the alert leads the lines of `restless`, `bored`
 * and `lonely`, and `in_miasma` names the rot it comes from (`panels.md` § Mood).
 */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { MoraleReader, ThoughtView } from '@systems/morale';
import type { PanelContext } from '@ui/panels/context';
import { drawCreatureView } from '@ui/panels/look';
import { drawMoodPanel, dwarfHelpsText, MoodPanel } from '@ui/panels/mood';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

const IDLE: ThoughtView[] = [
  { id: 'restless', text: 'I have nothing to do.', value: -4, remainingHours: null },
  { id: 'bored', text: 'Nothing lifts my spirits.', value: -4, remainingHours: null },
];
const STENCH: ThoughtView[] = [{ id: 'in_miasma', text: 'The stench is unbearable.', value: -10, remainingHours: null }];

function ctxOf(w: TestWorld): PanelContext {
  return { readers: w.readers, registry: w.game.registry, strings, submit: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
}

function setup(seed: string, thoughts: ThoughtView[]): { w: TestWorld; ids: EntityId[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ids = ['Asa', 'Njal', 'Liv'].map((name, k) => w.spawnDwarf({ at: w.index(10 + k, 10, Z), name }));
  w.step(2);
  vi.spyOn(w.readers.of<MoraleReader>('15'), 'thoughts').mockImplementation(() => thoughts.map((t) => ({ ...t })));
  return { w, ids };
}

/** The panel's rows, trimmed, each Helps line joined to the rows it wraps onto. */
function panelText(w: TestWorld): string {
  const s = surface(60, 40);
  drawMoodPanel(s, { col: 0, row: 0, cols: 60, rows: 40 }, new MoodPanel(), ctxOf(w));
  return s.lines().map((l) => l.trim()).join(' ').replace(/ +/g, ' ');
}

describe('T-1263 Mood says what really helps', () => {
  it('under the Hearth alert the idle thoughts name the alert first; at Calm they do not', () => {
    const { w, ids } = setup('t1263-alert', IDLE);
    expect(panelText(w)).not.toContain('Hearth alert');
    expect(panelText(w)).toContain('Helps: work: dig, chop or order goods; or a squad on Train');
    w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never);
    w.step(1);
    const text = panelText(w);
    expect(text).toContain('Helps: the Hearth alert keeps civilians in shelter: [m] [1] Calm; then work: dig, chop or order goods; or a squad on Train');
    expect(text).toContain('Helps: the Hearth alert keeps civilians in shelter: [m] [1] Calm; then a hearth hall to visit; fine meals');
    expect(dwarfHelpsText(w.readers, strings, ids[0]!, 'restless', w.game.registry)).toBe(
      'Helps: the Hearth alert keeps civilians in shelter: [m] [1] Calm; then work: dig, chop or order goods; or a squad on Train');
    w.game.world.applyCommand({ type: 'SetAlert', level: 'watchful' } as never);
    w.step(1);
    expect(panelText(w), 'under Watch the civilians work').not.toContain('Hearth alert');
  });

  it('the stench names the rot it comes from, and says where miasma comes from when none is near', () => {
    const { w, ids } = setup('t1263-stench', STENCH);
    expect(dwarfHelpsText(w.readers, strings, ids[0]!, 'in_miasma', w.game.registry))
      .toBe('Helps: clear rotten food and corpses: miasma spreads from them; a refuse stockpile outdoors, or a dump, takes them away');
    const rot = w.spawnItem('plant_food', 'sweetroot', w.index(11, 11, Z), 4);
    const item = w.game.world.entities.get(rot, C.Item)!;
    w.game.world.entities.add(rot, C.Item, { ...item, rotStage: 2 });
    expect(dwarfHelpsText(w.readers, strings, ids[0]!, 'in_miasma', w.game.registry)).toBe('Helps: clear the rot: 4 rotten sweetroot in the open');
    expect(panelText(w)).toContain('Helps: clear the rot: 4 rotten sweetroot in the open');
    // A dwarf's view says it too.
    const s = surface(80, 60);
    drawCreatureView(s, { col: 0, row: 0, cols: 80, rows: 60 }, w.readers, w.game.registry, strings, ids[0]!, Z);
    expect(s.lines().map((l) => l.trim()).join(' ').replace(/ +/g, ' ')).toContain('Helps: clear the rot: 4 rotten sweetroot in the open');
  });
});
