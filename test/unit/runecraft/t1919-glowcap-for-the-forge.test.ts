/**
 * T-1919: a sanctum leaves the glowcap it is told to (25 § The sanctum), an order for a thing takes the rune vials before
 * a study does (12 § Studies, A thing first), and a study says what it takes in glowcap and harvests (12 § Player-facing behavior).
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { TileIndex } from '@core/types';
import type { MagicReader } from '@systems/magic';
import type { StudyRow, WorkshopsReader } from '@systems/workshops';
import { drawOrdersPanel, OrdersPanel, studyOrdered } from '@ui/panels/orders';
import { ZoneTool, drawZonesPanel } from '@ui/panels/zones';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { rect } from '../../scenarios/m1-helpers';
import { press, strings, surface } from '../ui/ui-fixture';

const Z = 32;

const ctxOf = (w: TestWorld): PanelContext => ({ readers: w.readers, registry: w.game.registry, strings, submit: (cmd) => { w.game.world.applyCommand(cmd); }, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false });

function sanctum(seed: string, glowcap: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(20, 20, 25, 8, 6);
  for (let y = 19; y <= 26; y += 1) for (let x = 19; x <= 28; x += 1) w.discover(w.index(x, y, 25));
  const zone = w.zone('sanctum', rect(w, 20, 20, 25, 3, 3));
  w.build('rune_circle', w.index(21, 21, 25), 'granite');
  const dwarves = [0, 1, 2].map((k) => w.spawnDwarf({ at: w.index(23 + k, 22, 25) }));
  for (const id of dwarves) for (const labor of w.game.registry.table<{ id: string }>('labors').ids()) w.setLabor(id, labor, labor === 'attunement' || labor === 'hauling');
  w.spawnItem('glowcap', 'glowcap', w.index(26, 20, 25), glowcap);
  const send = (cmd: object): boolean => w.game.world.applyCommand(cmd as never).ok;
  const left = (): number => w.game.world.entities.with(C.Item).reduce((n, id) => {
    const item = w.game.world.entities.get(id, C.Item);
    return n + (item !== undefined && w.game.registry.table('items').idOf(item.type) === 'glowcap' ? item.count : 0);
  }, 0);
  return { w, zone, dwarves, send, left };
}

describe('T-1919 a sanctum leaves glowcap for the laboratory', () => {
  it('the apprentices stop at the floor and go on when it is lowered', () => {
    const s = sanctum('t1919-floor', 8);
    expect(s.send({ type: 'SetZoneSetting', zoneId: s.zone, key: 'glowcap_kept', value: 5 })).toBe(true);
    expect(s.send({ type: 'SetSanctumApprentices', zoneId: s.zone, dwarfIds: s.dwarves })).toBe(true);
    s.w.step(4 * 1200);
    expect(s.left(), 'three sessions, and no fourth').toBe(5);
    expect(s.send({ type: 'SetZoneSetting', zoneId: s.zone, key: 'glowcap_kept', value: 0 })).toBe(true);
    s.w.step(2 * 1200);
    expect(s.left()).toBe(0);
  }, 60_000);

  it('a session made and not yet fetched for counts: six in stock and a floor of five is one session', () => {
    const s = sanctum('t1919-one', 6);
    expect(s.send({ type: 'SetZoneSetting', zoneId: s.zone, key: 'glowcap_kept', value: 5 })).toBe(true);
    expect(s.send({ type: 'SetSanctumApprentices', zoneId: s.zone, dwarfIds: s.dwarves })).toBe(true);
    s.w.step(2 * 1200);
    expect(s.left()).toBe(5);
  }, 60_000);

  it('takes a whole number from 0 to 200, for a sanctum only', () => {
    const s = sanctum('t1919-setting', 1);
    for (const value of [-1, 2.5, 201, 'x']) expect(s.send({ type: 'SetZoneSetting', zoneId: s.zone, key: 'glowcap_kept', value })).toBe(false);
    const hall = s.w.zone('dump', rect(s.w, 26, 24, 25, 1, 1));
    expect(s.send({ type: 'SetZoneSetting', zoneId: hall, key: 'glowcap_kept', value: 5 })).toBe(false);
  });

  it('the panel has the number, and says that the apprentices wait', () => {
    const s = sanctum('t1919-panel', 8);
    const tool = new ZoneTool();
    const ctx = ctxOf(s.w);
    tool.selectZone(s.zone);
    const text = (): string => { const on = surface(60, 40); drawZonesPanel(on, { col: 0, row: 0, cols: 60, rows: 40 }, tool, ctx); return on.lines().join('\n'); };
    expect(text()).toMatch(/Leave \[-\] 0 \[\+\] glowcap for the laboratory/);
    expect(text()).toContain('8 glowcap: enough for 8 sessions.');
    const narrow = surface(35, 40);
    drawZonesPanel(narrow, { col: 0, row: 0, cols: 35, rows: 40 }, tool, ctx);
    expect(narrow.lines().map((line) => line.trim()).join(' '), 'nothing of it is cut').toContain('glowcap for the laboratory');
    for (let k = 0; k < 2; k += 1) tool.editorKey(ctx, press('+'));
    expect(s.w.readers.of<MagicReader>('25').glowcapKept(s.zone)).toBe(10);
    expect(text()).toMatch(/Leave \[-\] 10 \[\+\] glowcap for the laboratory/);
    expect(text()).toContain('Glowcap in stock: 8. Apprentices wait for more.');
  });
});

/** A runeforge with an axe, a cut gem and `vials` rune vials beside it, the weapon settings known, and one dwarf who sets stones. */
function forge(seed: string, vials: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.studies();
  const at = (x: number, y: number): TileIndex => w.index(x, y, Z);
  const dwarf = w.spawnDwarf({ at: at(14, 14) });
  w.setLabor(dwarf, 'runesmithing', true);
  w.completeStudy('ws_runeforge');
  const id = w.build('runeforge', at(10, 10));
  w.step(1);
  const reader = w.readers.of<WorkshopsReader>('12');
  const order = (body: object): boolean => w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: id, order: body } as never).ok;
  const give = (n: number): void => { w.spawnItem('rune_vial', 'rune', at(16, 12), n); };
  if (vials > 0) give(vials);
  return { w, id, reader, order, give, at };
}

describe('T-1919 an order for a thing comes before a study', () => {
  /** An order of the keen setting (4 vials) under a study ordered first, whose trials take 2. */
  function both(seed: string, over: object = {}) {
    const f = forge(seed, 2);
    f.w.completeStudy('rune_weapon');
    f.w.spawnItem('axe', 'iron', f.at(16, 13));
    f.w.spawnItem('cut_gem', 'quartz', f.at(16, 14));
    expect(f.order({ studyId: 'rune_armor' })).toBe(true);
    expect(f.order({ recipeId: 'set_weapon_keen', mode: 'once', remaining: 1, ...over })).toBe(true);
    return f;
  }

  it('the study leaves it the vials, and goes on once it is made', () => {
    const f = both('t1919-first');
    expect(f.reader.isRunnable('study:rune_armor', f.id).reason).toBe('thing_first set_weapon_keen');
    f.w.step(1200);
    expect(f.w.studyPoints('rune_armor'), 'the two vials wait for two more').toBe(0);
    f.give(2);
    f.w.until(() => f.reader.ordersOf(f.id).length === 1, 4000);
    expect(f.w.studyPoints('rune_armor')).toBe(0);
    f.give(2);
    f.w.until(() => f.w.studyPoints('rune_armor') > 0, 4000);
  }, 60_000);

  it('not while the order wants for something else, nor when the study is more urgent', () => {
    const f = both('t1919-else', { priority: 6 });
    f.w.step(1200);
    expect(f.w.studyPoints('rune_armor')).toBeGreaterThan(0);
    const g = forge('t1919-no-gem', 2);
    g.w.completeStudy('rune_weapon');
    g.w.spawnItem('axe', 'iron', g.at(16, 13));
    expect(g.order({ recipeId: 'set_weapon_keen', mode: 'once', remaining: 1 })).toBe(true);
    expect(g.order({ studyId: 'rune_armor' })).toBe(true);
    expect(g.reader.isRunnable('study:rune_armor', g.id).reason).toBeNull();
  }, 60_000);

  it('Orders says what the study waits for', () => {
    const f = both('t1919-words');
    const on = surface(100, 40);
    drawOrdersPanel(on, { col: 0, row: 0, cols: 100, rows: 40 }, new OrdersPanel(), ctxOf(f.w));
    expect(on.lines().join('\n')).toContain('vials go to Keen weapon first');
  });
});

describe('T-1919 a study says its size', () => {
  it('in vials, glowcap and harvests', () => {
    const f = forge('t1919-size', 3);
    const row = f.w.game.registry.table<StudyRow>('studies').byId('rune_weapon') as StudyRow;
    expect(studyOrdered(ctxOf(f.w), row, 'the runeforge')).toContain('Takes about 30 rune vials: 60 glowcap, about 3 harvests of a plot of 9. 3 vials in stock.');
  });
});
