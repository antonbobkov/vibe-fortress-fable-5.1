/** T-1656: the grudge book (27 § The grudge book). The camps of wave 2 are switched on for most of it. */

import { describe, expect, it, vi } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { EntityId } from '@core/types';
import type { ItemsSystem } from '@systems/items';
import type { ItemsReader } from '@systems/items/reader';
import { drawSortiesPanel, SortiesPanel } from '@ui/panels/sorties';
import type { PanelContext } from '@ui/panels/context';
import { grudgeText, thingsText } from '@ui/sorties/grudge-words';
import { palette, press, registry, strings, surface } from '../ui/ui-fixture';
import { robbedHall, type RobbedHall } from './robbed-hall';

const LONG = 120_000;
const lines = (h: RobbedHall) => h.reader().grudges();
const home = (h: RobbedHall): number => h.w.index(56, 48, 32);
const words = (h: RobbedHall) => ({ readers: h.w.readers, registry, strings });
const items = (h: RobbedHall): ItemsReader => h.w.readers.of<ItemsReader>('13');
const thoughts = (h: RobbedHall, id: EntityId): string[] => {
  const table = registry.table<{ id: string }>('thoughts');
  return (h.w.game.world.entities.get(id, C.Mood)?.thoughts ?? []).map((t) => table.byIndex(t.thought)?.id ?? '');
};
/** A camp is won by storm and all that is the hall's comes home from it. */
const win = (h: RobbedHall, place: string): EntityId[] => {
  const laid = h.system().settleGrudges(place, { things: 'all', won: true, at: home(h) }, h.ctx());
  h.w.step(2);
  return laid;
};

describe('T-1656 a line and what strikes it', () => {
  it('writes nothing of camps that the released game does not have yet', () => {
    const h = robbedHall({ wave: 1 });
    const state = JSON.stringify(h.system().serialize());
    h.rob('thief', [h.thing('mug', 'silver')]);
    h.rob('raid', [h.thing('helm', 'steel', { quality: 5 })], [h.home[0]!]);
    expect(lines(h)).toEqual([]);
    expect(h.reader().smallLosses()).toBe(0);
    expect(JSON.stringify(h.system().serialize())).toBe(state);
    expect(h.lines.filter((l) => l.includes('grudge'))).toEqual([]);
  }, LONG);

  it('gives the camp the mug, over a save, and brings home the very mug to its owner', () => {
    const h = robbedHall();
    const e = () => h.w.game.world.entities;
    const [owner, maker, other] = h.home as [EntityId, EntityId, EntityId];
    const mug = h.thing('mug', 'silver', { ownerId: owner, crafterId: maker, quality: 4, wear: 7, name: 'Old Dent' });
    const was = { ...e().get(mug, C.Item)! };
    h.rob('thief', [mug]);
    expect(e().alive(mug)).toBe(false);
    const [line] = lines(h);
    expect(line).toMatchObject({ kind: 'theft', things: [{ type: 'mug', name: 'Old Dent', ownerId: owner, makerId: maker }] });
    expect(line!.things![0]!.item).toBeUndefined();
    const camp = h.reader().seenPlace(line!.place)!;
    expect(camp).toMatchObject({ kind: 'goblin_camp', known: 'known', ours: [{ name: 'Old Dent' }] });
    expect(h.lines.some((l) => l.includes('The grudge book, [r]: A thief has Old Dent, a silver mug.'))).toBe(true);
    // One line of the log, not a second for the place.
    expect(h.lines.filter((l) => l.includes(camp.name!))).toHaveLength(1);

    h.reload();
    expect(h.reader().lostAt(line!.place).map((t) => t.key)).toEqual(['1:0']);
    const [back] = win(h, line!.place);
    const now = e().get(back!, C.Item)!;
    expect(now).toMatchObject({ type: was.type, material: was.material, quality: 4, wear: 7, name: 'Old Dent', crafterId: maker, ownerId: owner });
    expect(items(h).tileOf(back!)).toBe(home(h));
    expect(lines(h)[0]!.closed?.how).toBe('home');
    expect(h.reader().seenPlace(line!.place)!.ours).toBeUndefined();
    expect(h.lines.some((l) => l.endsWith('A line of the grudge book is struck. Home again: Old Dent, a silver mug.'))).toBe(true);
    expect(thoughts(h, owner)).toEqual(expect.arrayContaining(['grudge_struck', 'got_mine_back']));
    expect(thoughts(h, maker)).toEqual(expect.arrayContaining(['grudge_struck', 'went_for_my_work']));
    expect(thoughts(h, other)).toContain('grudge_struck');
    expect(thoughts(h, other)).not.toContain('got_mine_back');
    // Nothing is brought home twice.
    expect(win(h, line!.place)).toEqual([]);
  }, LONG);

  it('writes the dead of one who got away, not of one who fell at the gate, and only his fall answers for them', () => {
    const h = robbedHall();
    const [friend, dead, second] = h.home as [EntityId, EntityId, EntityId];
    const ties = h.w.game.world.entities.get(friend, C.Relationships)!;
    h.w.game.world.entities.add(friend, C.Relationships, { ...ties, friends: [dead] });
    h.rob('raid', [], [second], { caught: true });
    expect(lines(h)).toEqual([]);
    h.rob('raid', [], [dead]);
    const [line] = lines(h);
    expect(line).toMatchObject({ kind: 'kin_killed', killer: 'gloam_captain', dead: [{ id: dead, friends: [friend] }] });
    // A sneak that slipped out again has answered for nobody.
    h.system().settleGrudges(line!.place, { things: 'all', won: false, at: home(h) }, h.ctx());
    expect(lines(h)[0]!.closed).toBeUndefined();
    win(h, line!.place);
    expect(lines(h)[0]!.closed?.how).toBe('avenged');
    expect(thoughts(h, friend)).toContain('grudge_avenged');
    expect(thoughts(h, h.home[3]!)).not.toContain('grudge_avenged');
  }, LONG);

  it('has bandits sell what they took after two years, and says so', () => {
    const h = robbedHall();
    h.rob('bandits', [h.thing('helm', 'steel')]);
    const [line] = lines(h);
    expect(line).toMatchObject({ kind: 'bandit_loot', until: line!.tick + 2 * TICKS_PER_YEAR });
    const day = (tick: number): void => h.system().handle({ type: 'DayPassed' } as never, { ...h.ctx(), tick });
    day(line!.until! - TICKS_PER_DAY);
    expect(lines(h)[0]!.closed).toBeUndefined();
    day(line!.until!);
    h.w.step(1);
    expect(lines(h)[0]!.closed?.how).toBe('sold');
    expect(h.reader().lostAt(line!.place)).toEqual([]);
    expect(h.lines.some((l) => l.includes('have sold a steel helm. The grudge book closes the line'))).toBe(true);
    expect(thoughts(h, h.home[0]!)).not.toContain('grudge_struck');
  }, LONG);

  it('writes an artifact that raiders carried off in its bin, a line of its own, and brings it home', () => {
    const h = robbedHall();
    const core = (h.w.game.world.scheduler.byId('13') as ItemsSystem).core;
    const bin = h.thing('bin', 'oak');
    const axe = core.layArtifact({ type: 'axe', material: 'iron', traits: ['old_edge'], name: 'Stormfell' }, 3, h.w.index(30, 30, 32), { road: 'inspired', how: 'made' });
    expect(core.putIn(axe, bin)).toBe(true);
    // The squad looks at its kit while he has it, and nobody takes it out of his arms.
    h.rob('raid', [bin]);
    expect(h.w.events('ArtifactLost')).toMatchObject([{ name: 'Stormfell', how: 'looted' }]);
    const line = lines(h).find((l) => l.kind === 'artifact');
    expect(line?.things).toMatchObject([{ name: 'Stormfell' }]);
    win(h, line!.place);
    expect(items(h).artifacts()).toMatchObject([{ name: 'Stormfell', held: true }]);
  }, LONG);

  it('lets an artifact lie in the camp, or ride home in a captain\'s fist', () => {
    const h = robbedHall();
    const core = (h.w.game.world.scheduler.byId('13') as ItemsSystem).core;
    const lay = (name: string): EntityId => core.layArtifact({ type: 'mace', material: 'iron', traits: ['old_edge'], name }, 2, h.w.index(30, 30, 32), { road: 'inspired', how: 'made', crafterId: h.home[0]! });
    h.rob('siege', [lay('Mirebrow'), lay('Grimsong')]);
    expect(lines(h).map((l) => l.kind)).toEqual(['artifact', 'artifact']);
    // One comes back with a captain, and is taken from him.
    const kept = items(h).artifacts().find((r) => r.name === 'Grimsong')!.away!.item;
    const carried = core.layArtifact(kept.design, kept.quality, h.w.index(20, 20, 32), { ...kept, flags: 256 });
    const grimsong = () => lines(h).find((l) => l.things![0]!.name === 'Grimsong')!;
    expect(grimsong().onItsWay).toBe(true);
    expect(grudgeText(words(h), grimsong(), h.w.game.tick)).toContain('A captain has it in his fist.');
    // The camp falls while the captain is out: Mirebrow is there, and Grimsong is not.
    const [mirebrow] = win(h, grimsong().place);
    expect(items(h).artifacts().find((r) => r.name === 'Mirebrow')).toMatchObject({ itemId: mirebrow, held: true });
    expect(grimsong().closed).toBeUndefined();
    core.gainArtifact(carried, 'taken');
    h.w.step(1);
    expect(grimsong().closed?.how).toBe('home');
  }, LONG);

  it('brings home the same animal that was led off', () => {
    const h = robbedHall();
    const [mule] = h.mules as [EntityId];
    h.rob('thief', [], [], { leads: [mule] });
    expect(h.w.game.world.entities.has(mule, C.Away)).toBe(true);
    h.reload();
    expect(win(h, lines(h)[0]!.place)).toEqual([mule]);
    expect(h.w.game.world.entities.has(mule, C.Position)).toBe(true);
    expect(h.w.game.world.entities.has(mule, C.Tame)).toBe(true);
  }, LONG);
});

describe('T-1656 how much is written', () => {
  it('counts small things, writes what is dear, and names the dearest first', () => {
    const h = robbedHall();
    // Stone and a cheap bucket: no line, and a count.
    h.rob('raid', [h.thing('raw_stone', 'granite'), h.thing('bucket', 'oak')]);
    expect(lines(h)).toEqual([]);
    expect(h.reader().smallLosses()).toBe(2);
    // Twelve helms, a masterwork and a log: one line that keeps eight things and counts the rest.
    const helms = Array.from({ length: 12 }, () => h.thing('helm', 'iron'));
    h.rob('raid', [...helms, h.thing('ring', 'copper', { quality: 5, crafterId: h.home[0]! }), h.thing('log', 'oak')]);
    const [line] = lines(h);
    expect(line).toMatchObject({ kind: 'goblin_loot', more: 6 });
    expect(line!.things).toHaveLength(8);
    expect(line!.things![0]).toMatchObject({ type: 'ring' });
    expect(grudgeText(words(h), line!, h.w.game.tick)).toMatch(/masterwork copper ring by .+ and 7 iron helms.* 6 more things went with them, gone for good\./);
    expect(h.reader().smallLosses()).toBe(8);
  }, LONG);

  it('tells the things of a whole place the dearest first, whichever theft was first', () => {
    // Play-test 76: the raid page had our axe, our crossbow and 32 other things, and the named spear was one of the 32.
    const thing = (type: string, worth: number, more = {}) => ({ kind: 'item' as const, type, material: 'iron', count: 1, worth, ...more });
    const things = [thing('axe', 60), thing('helm', 30), thing('shield', 40), thing('cap', 5), { ...thing('spear', 2000), kind: 'artifact' as const, name: 'Hollowtongue' }, { ...thing('corpse', 0), kind: 'body' as const, name: 'Yrja' }];
    const { text } = thingsText(strings, registry, things, 0, true);
    expect(text).toMatch(/^the body of Yrja, .*Hollowtongue.*, our iron axe and 3 other things$/);
  });

  it('strikes a line when the last of its things is home', () => {
    const h = robbedHall();
    h.rob('raid', [h.thing('helm', 'steel'), h.thing('mace', 'steel')]);
    const { place } = lines(h)[0]!;
    const [first, second] = h.reader().lostAt(place);
    h.system().settleGrudges(place, { things: [{ key: first!.key }], won: false, at: home(h) }, h.ctx());
    h.w.step(1);
    expect(lines(h)[0]!.closed).toBeUndefined();
    expect(h.reader().lostAt(place)).toEqual([second]);
    expect(h.lines.at(-1)).toContain('Brought home from');
    expect(grudgeText(words(h), lines(h)[0]!, h.w.game.tick)).toContain('Still there:');
    win(h, place);
    expect(lines(h)[0]!.closed?.how).toBe('home');
    // Play-test 76: the second raid told over again all that the first had brought, a body buried a year before among it.
    expect(h.lines.filter((l) => l.includes('Home again:')).at(-1)).toMatch(/Home again: a (fine )?steel (helm|mace)\.$/);
  }, LONG);
});

describe('T-1656 our own dead in a cave', () => {
  it('writes who was left there, in the released game too, and brings their bones home', () => {
    const h = robbedHall({ wave: 1, squad: 'iron3', minDays: 1, home: 9 });
    h.fated((r, input) => ({
      ...r, outcome: 'lost', home: [], left: [], back: [], bodies: [], dead: h.fighters.map((id) => ({ id, cause: 'killed', tile: 1 })),
      things: input.party.rows.filter((row) => row.kind === 'item').map((row) => ({ id: row.id, tile: 1 })),
    }));
    expect(h.send()).toBe('ok');
    h.w.until(() => lines(h).length > 0, 20 * TICKS_PER_DAY);
    const [line] = lines(h);
    expect(line).toMatchObject({ kind: 'body_left', place: h.place });
    expect(line!.dead!.map((d) => d.id)).toEqual([...h.fighters]);
    win(h, h.place);
    expect(lines(h)[0]!.closed?.how).toBe('avenged');
    const e = h.w.game.world.entities;
    const bones = e.with(C.Corpse).map((id) => e.get(id, C.Corpse)!.dwarfName).filter((n) => n !== null).sort();
    expect(bones).toEqual(line!.dead!.map((d) => d.name).sort());
  }, LONG);

  it('strikes the line for bones fetched from under the noses of those who hold the place', () => {
    const h = robbedHall();
    const who = { id: h.home[2]!, name: 'Odd Fellow', friends: [h.home[0]!] };
    const book = (h.system() as unknown as { book: { leftThere: (p: string, t: unknown[], d: unknown[], c: unknown) => void } }).book;
    book.leftThere(h.place, [{ kind: 'body', type: 'skeleton', count: 1, worth: 0, name: who.name, who: who.id }], [who], h.ctx());
    h.system().settleGrudges(h.place, { things: 'all', won: false, at: home(h) }, h.ctx());
    h.w.step(1);
    expect(lines(h)[0]!.closed?.how).toBe('home');
    expect(thoughts(h, h.home[0]!)).toContain('grudge_struck');
    expect(thoughts(h, h.home[0]!)).not.toContain('grudge_avenged');
    expect(h.lines.at(-1)).toContain('Home again: ');
  }, LONG);
});

describe('T-1656 the book in the panel', () => {
  it('shows nothing before the first line; then its newest lines, the place of the chosen one, and a page of its own', () => {
    const h = robbedHall();
    const sendSortie = vi.fn();
    const panel = new SortiesPanel();
    const ctx = { readers: h.w.readers, registry, strings, palette, submit: vi.fn(), sendSortie, farMap: vi.fn(), log: null } as unknown as PanelContext;
    const text = (): string => {
      const s = surface(46, 70);
      drawSortiesPanel(s, { col: 0, row: 0, cols: 46, rows: 70 }, panel, ctx);
      return s.lines().join('\n');
    };
    expect(text()).not.toContain('grudge');
    expect(panel.key(ctx, press('g'))).toBe(false);
    for (let k = 0; k < 5; k += 1) h.rob('thief', [h.thing('mug', 'silver')]);
    h.rob('bandits', [h.thing('helm', 'steel')]);
    expect(text()).toContain('The grudge book');
    expect(text()).toContain('And 3 older ones. None are forgiven.');
    expect(text()).toMatch(/[A-Z].* owes us/);
    // Down past the places to the newest line, the bandits'.
    while (panel.grudge === 0) panel.key(ctx, press('↓'));
    expect(panel.grudge).toBe(6);
    panel.key(ctx, press('Enter'));
    expect(sendSortie).toHaveBeenLastCalledWith(lines(h)[0]!.place, false);
    win(h, lines(h)[1]!.place);
    panel.key(ctx, press('g'));
    expect(text()).toContain('Struck on');
    expect(text()).not.toContain('Places');
    panel.key(ctx, press('g'));
    expect(text()).not.toContain('Struck on');
  }, LONG);

  it('has words for every kind of line', () => {
    for (const { id } of registry.derived<readonly { id: string }[]>('grudgeKinds')) expect(strings.has(`ui.grudge.line.${id}.2`), id).toBe(true);
  });
});
