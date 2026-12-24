/**
 * T-1525, `10` § Inspiration on the screen: the lines of the log, the list in the units panel, the
 * dialog that shows an idea whole and takes the answer, and what an order says that waits on one.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { Command } from '@core/commands';
import type { GameEvent } from '@core/events';
import { computeLayout } from '@render/cellbuffer';
import type { DwarvesSystem } from '@systems/dwarves';
import type { Inspiration } from '@systems/dwarves/inspiration';
import type { ItemsSystem } from '@systems/items';
import { workshopBlockText } from '@ui/messages';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { InspirationScreen } from '@ui/screens/inspiration';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, registry, strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

const IDEA: Omit<Inspiration, 'dwarfId'> = {
  id: 1, skill: 'weaponsmithing', level: 16, budget: 4, recipe: 'forge_great_axe', state: 'offered', answerBy: 33_600,
  design: { type: 'great_axe', material: 'bronze', name: 'Stormfell', traits: ['old_edge', 'killer'], kind: 'giant' },
  needs: [{ match: 'bar', material: 'bronze', count: 6, part: 'stuff' }, { match: 'totem', count: 1, part: 'heart' }, { match: 'log', material: 'oak', count: 2, part: 'own' }],
};

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const smith = w.spawnDwarf({ at: w.index(12, 12, z), name: 'Brynja Coldhammer', skills: { weaponsmithing: 16 } });
  w.spawnItem('bar', 'bronze', w.index(4, 6, z), 9);
  w.spawnItem('log', 'oak', w.index(5, 6, z), 31);
  const { inspirations } = w.game.world.scheduler.byId('10') as DwarvesSystem;
  const sent: Command[] = [];
  const asked: { id: string; params: unknown; answer: (yes: boolean) => void }[] = [];
  const opened: number[] = [];
  const layout = computeLayout(120, 50, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => { sent.push(cmd); w.submit(cmd); }, speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {},
    centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => false, registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0, inspiration: (id) => { opened.push(id); },
  };
  const screen = new FortressScreen(host, keymap, strings);
  const draw = (): string => { const s = surface(120, 50); screen.draw(s); return s.lines().join('\n'); };
  const closed: (string | undefined)[] = [];
  const dialog = new InspirationScreen(1, {
    readers: w.readers, registry, strings, submit: (cmd) => { sent.push(cmd); w.submit(cmd); }, close: (notice) => { closed.push(notice); },
    confirm: (id, params, answer) => { asked.push({ id, params, answer }); },
  });
  const read = (): string => { const s = surface(120, 50); dialog.draw(s); return s.lines().map((l) => l.trim()).filter((l) => l !== '').join('\n'); };
  /** An event goes to the screen: the lines it adds. */
  const told = (event: GameEvent): string[] => {
    const before = screen.log.lines.length;
    screen.onEvents([event]);
    return screen.log.lines.slice(before).map((l) => l.text);
  };
  const have = (idea: Partial<Inspiration> = {}): Inspiration => { inspirations.all.push({ ...structuredClone(IDEA), dwarfId: smith, ...idea }); return inspirations.all.at(-1) as Inspiration; };
  return { w, smith, inspirations, sent, asked, opened, closed, screen, dialog, draw, read, told, have };
}

describe('T-1525 the dialog', () => {
  it('shows the whole idea: who, what, its strength, what it needs and what the hall has, its worth and its days', () => {
    const f = setup('t1525-ui-dialog');
    f.have();
    const text = f.read();
    for (const line of ['Brynja Coldhammer is inspired', 'Expert weaponsmith (16)', 'Stormfell, a bronze great axe', 'Strength 6: traits 6', 'Old edge (3)', 'Giant-killer (3)',
      'Its quality: exceptional or masterwork.', 'Answer within 28 days.', '[y] yes  [n] not now (once)  [x] no  [Esc] back']) expect(text.split('\n')).toContain(line);
    expect(text).toMatch(/^6 bronze bars +9$/m);
    expect(text).toMatch(/^1 totem +0$/m);
    expect(text).toMatch(/^2 oak logs \* +31$/m);
    expect(text).toMatch(/^2 fuel +0$/m);
    expect(text).toContain('Made at the forge: none stands ready.');
    expect(text).toMatch(/^Worth [\d,]+ ☼ or more\.$/m);
    expect(text).toMatch(/^Held 19\d days after a yes/m);
    f.w.build('forge', f.w.index(20, 12, z), 'granite');
    f.w.step(1);
    expect(f.read()).toContain('Made at the forge.\n');
  });

  it('takes yes, not now once, and no after asking', () => {
    const f = setup('t1525-ui-answer');
    const idea = f.have();
    f.dialog.key(press('n'));
    f.w.step(1);
    expect(f.sent).toEqual([{ type: 'AnswerInspiration', inspirationId: 1, answer: 'later' }]);
    expect(f.closed).toEqual(['Brynja Coldhammer will ask about Stormfell again.']);
    f.dialog.key(press('n'));
    expect(f.sent).toHaveLength(1);
    f.dialog.key(press('y'));
    f.w.step(1);
    expect(idea.state).toBe('held');
    expect(f.read()).toContain('Brynja Coldhammer holds an idea');
    expect(f.read()).toContain('[x] give it up  [Esc] back');
    f.dialog.key(press('x'));
    expect(f.asked).toMatchObject([{ id: 'c_inspiration_no', params: { dwarf: 'Brynja Coldhammer', name: 'Stormfell' } }]);
    f.asked[0]?.answer(false);
    expect(f.sent).toHaveLength(2);
    f.asked[0]?.answer(true);
    f.w.step(1);
    expect(f.inspirations.all).toEqual([]);
    expect(f.read()).toContain('That idea is gone.');
  });
});

describe('T-1525 the units panel', () => {
  it('has a line while there is an idea, and [v] lists them with what is short', () => {
    const f = setup('t1525-ui-units');
    f.screen.openPanel('units');
    expect(f.draw()).not.toContain('Inspired');
    f.screen.key(press('v'));
    expect(f.draw()).toContain('Nobody is inspired.');
    f.screen.key(press('v'));
    f.have();
    f.have({ id: 2, state: 'held', holdUntil: 160 * 1200, design: { ...IDEA.design, type: 'gauntlets', material: 'steel', name: 'Coldward' } });
    f.inspirations.rest.set(f.smith, 40 * 1200);
    expect(f.draw()).toContain('[v] Inspired: 2, 1 to answer');
    f.screen.key(press('v'));
    const text = f.draw();
    for (const words of ['Inspirations: 2', 'Stormfell, a bronze great axe', '6/6 bronze bars', '0/1 totem', 'no forge stands ready', 'Coldward, a pair of steel', 'No new idea yet: Brynja']) expect(text).toContain(words);
    f.screen.key(press('↓'));
    f.screen.key(press('Enter'));
    expect(f.opened).toEqual([2]);
  });
});

describe('T-1525 the log', () => {
  it('says who, what and what is missing, and an entry opens its idea', () => {
    const f = setup('t1525-ui-log');
    f.have();
    const event = { inspirationId: 1, dwarfId: f.smith, name: 'Stormfell', itemType: 'great_axe', material: 'bronze' };
    const say = (extra: Record<string, unknown>): string[] => f.told({ ...event, ...extra } as never);
    expect(say({ type: 'InspirationOffered' })[0]).toBe('Brynja Coldhammer is inspired: Stormfell, a bronze great axe. There is a list of what it needs: Units [u], then [v].');
    expect(say({ type: 'InspirationWaiting', daysLeft: 7, state: 'offered', missing: [] })).toEqual(['Brynja Coldhammer still waits for an answer about Stormfell: 7 days.']);
    expect(say({ type: 'InspirationWaiting', daysLeft: 28, state: 'held', missing: [{ match: 'bar', material: 'bronze', count: 2 }, { match: 'fuel', count: 2 }] })).toEqual(["Brynja Coldhammer's Stormfell will fade in 28 days. It still wants 2 bronze bars and 2 fuel."]);
    expect(say({ type: 'InspirationWaiting', daysLeft: 28, state: 'held', missing: [] })).toEqual(["Brynja Coldhammer's Stormfell will fade in 28 days. Everything is there but a forge that stands free."]);
    expect(say({ type: 'InspirationReady', bench: 'forge', benchId: 0 })).toEqual(['Brynja Coldhammer has what Stormfell needs and has gone to the forge.']);
    expect(say({ type: 'InspirationLapsed', why: 'unanswered' })).toEqual(['Brynja Coldhammer has let Stormfell go, with no answer. It was a good one.']);
    const line = f.screen.log.lines[0];
    expect(line).toMatchObject({ severity: 'alert', idea: 1 });
    f.screen.goToLine(line as NonNullable<typeof line>);
    expect(f.opened).toEqual([1]);
  });

  it('names the finished work by its thing, its quality and what it does', () => {
    const f = setup('t1525-ui-made');
    const { core } = f.w.game.world.scheduler.byId('13') as ItemsSystem;
    const itemId = core.layArtifact(IDEA.design, 4, f.w.index(12, 13, z), { road: 'inspired', how: 'made', crafterId: f.smith });
    expect(f.told({ type: 'ArtifactMade', itemId, name: 'Stormfell', makerId: f.smith, quality: 4, inspirationId: 1 } as never)[0])
      .toBe('Brynja Coldhammer has made Stormfell, a bronze great axe of exceptional work. Its blows do 30% more damage. +50% damage to anything of size 100 or more.');
  });

  it('an order that waits on an idea says whose it is', () => {
    const f = setup('t1525-ui-kept');
    f.have({ state: 'held' });
    expect(workshopBlockText({ readers: f.w.readers, registry, strings }, 'material_kept bar bronze inspiration:1'))
      .toBe("Waiting: the bronze bar is kept for Stormfell, an inspired dwarf's idea. Set this order's material to bronze to take it anyway.");
  });
});
