/**
 * T-1351: a Legendary jeweller made a masterwork a day for years, and each made a note, a thought line and,
 * after a load of a save with no hints seen, the beginner's quality hint again: most of a late fortress's log.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

function world() {
  const w = new TestWorld({ seed: 't1351', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const vera = w.spawnDwarf({ at: w.index(10, 10, Z), name: 'Vera Runeshield', skills: { masonry: 20 } });
  const item = (type: string) => w.spawnItem(type, 'granite', w.index(11, 10, Z), 1, 5);
  return { w, log, vera, item };
}

describe('T-1351 a crafter\'s masterworks of a season are one line', () => {
  it('three masterworks in a day make one line, counted by item; the thought is said with the first only', () => {
    const { w, log, vera, item } = world();
    const made = (type: string, at: number) => {
      log.announce({ type: 'MasterworkCreated', itemId: item(type), crafterId: vera }, w.readers, at);
      log.announce({ type: 'ThoughtGained', id: vera, thoughtId: 'made_masterwork', value: 15 }, w.readers, at);
    };
    const t = w.tick;
    made('amulet', t);
    expect(log.lines.map((l) => l.text)).toEqual(['Vera Runeshield has created a masterwork amulet.', 'Vera Runeshield: "I made a masterwork."']);
    made('ring', t + 100);
    made('amulet', t + 200);
    const texts = log.lines.map((l) => l.text);
    expect(texts).toEqual(['Vera Runeshield: "I made a masterwork."', 'Vera Runeshield has made 3 masterworks this season: 2 amulets and a ring.']);
    // A day later in the same season the line grows again; the next season starts a new one.
    made('figurine', t + TICKS_PER_DAY);
    expect(log.lines).toHaveLength(2);
    expect(log.lines[1]?.text).toBe('Vera Runeshield has made 4 masterworks this season: 2 amulets, a ring and a figurine.');
    made('ring', t + 28 * TICKS_PER_DAY);
    expect(log.lines.map((l) => l.text).slice(2)).toEqual(['Vera Runeshield has created a masterwork ring.', 'Vera Runeshield: "I made a masterwork."']);
  });
});

describe('T-1351 the beginner\'s quality hint', () => {
  it('shows once a fortress, still shown after the ui state is saved and loaded', () => {
    const { w, log, vera, item } = world();
    const novice = w.spawnDwarf({ at: w.index(12, 10, Z), name: 'Frode Brightward', skills: { masonry: 6 } });
    const ui = defaultUiState(32);
    new HintEngine(w.game.registry, ui, log).onEvents([{ type: 'ItemCrafted', itemId: item('statue'), quality: 2, crafterId: novice, workshopId: 0, recipeId: 'make_statue' }], w.readers);
    expect(log.lines.filter((l) => l.key === undefined && l.text.startsWith('☼'))).toHaveLength(1);
    const loaded = defaultUiState(32);
    fromSaved(loaded, toSaved(ui, log.lines));
    const after = new AnnouncementLog(strings, w.game.registry);
    new HintEngine(w.game.registry, loaded, after).onEvents([{ type: 'ItemCrafted', itemId: item('statue'), quality: 5, crafterId: vera, workshopId: 0, recipeId: 'make_statue' }], w.readers);
    expect(after.lines).toHaveLength(0);
  });

  it('a Legendary crafter\'s masterwork does not call it, in a save with no hints seen', () => {
    const { w, log, vera, item } = world();
    const ui = defaultUiState(32);
    const hints = new HintEngine(w.game.registry, ui, log);
    hints.onEvents([{ type: 'ItemCrafted', itemId: item('statue'), quality: 5, crafterId: vera, workshopId: 0, recipeId: 'make_statue' }], w.readers);
    expect(log.lines).toHaveLength(0);
    expect(ui.hintsShown).not.toContain('hint_quality');
  });
});
