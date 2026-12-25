/**
 * T-1522: an artifact's view gives it to a dwarf ([b], 24 § Choosing its bearer), giving one up asks by its
 * name (13 § Artifacts, the guards), and its bearer thinks of it, and the log says where it fell.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { ArtifactDesign } from '@core/artifacts';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { killCreature } from '@systems/health/tick';
import type { ItemsSystem } from '@systems/items';
import type { MoraleReader } from '@systems/morale';
import { computeLayout } from '@render/cellbuffer';
import { AnnouncementLog } from '@ui/announcements';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;
const AXE: ArtifactDesign = { type: 'great_axe', material: 'bronze', traits: ['old_edge'], name: 'Stormfell' };
const CROWN: ArtifactDesign = { type: 'short_sword', material: 'iron', traits: ['old_edge'], quirk: 'jealous', name: 'Grimsong' };

function hall(seed: string, yes = false) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const core = (w.game.world.scheduler.byId('13') as ItemsSystem).core;
  const lay = (d: ArtifactDesign, x: number): EntityId => core.layArtifact(d, 1, w.index(x, 30, Z), { road: 'vault', how: 'vault' });
  const [asa, liv] = [w.spawnDwarf({ at: w.index(20, 30, Z), name: 'Asa Forgehall' }), w.spawnDwarf({ at: w.index(22, 30, Z), name: 'Liv Ironhand' })];
  const [axe, sword] = [lay(AXE, 24), lay(CROWN, 26)];
  const spear = w.spawnItem('spear', 'iron', w.index(28, 30, Z), 1);
  core.attachToCarrier(spear, liv);
  w.game.world.entities.get(liv, C.Equipment)!.weapon = spear;
  const sent: Command[] = [];
  const asked: { id: string; params: Record<string, unknown> }[] = [];
  const notes: string[] = [];
  const layout = computeLayout(120, 60, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { sent.push(cmd); w.game.world.applyCommand(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => layout, precondition: () => true, registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
    confirm: (id, params, answer) => { asked.push({ id, params }); answer(yes); },
  };
  const f = new FortressScreen(host, keymap, strings);
  const text = (): string => { const s = surface(120, 60); f.draw(s); return s.lines().join('\n'); };
  const bearer = (id: EntityId): EntityId => w.game.world.entities.get(id, C.Item)?.art?.bearerId ?? 0;
  return { w, f, core, asa, liv, axe, sword, spear, sent, asked, notes, text, bearer };
}

describe('T-1522 choosing a bearer in Look', () => {
  it('[b] lists the dwarves with what it is to each; Enter gives it, and the view then offers the change and Nobody', () => {
    const h = hall('t1522-pick');
    h.f.openTarget({ kind: 'item', id: h.axe });
    expect(h.text()).toContain('[b] assign a bearer');
    expect(h.f.key(press('b'))).toBe(true);
    expect(h.text()).toContain('Who shall bear Stormfell?');
    expect(h.text()).toMatch(/► Asa Forgehall +\+\d+ damage/);
    expect(h.text()).toMatch(/Liv Ironhand +[+-]\d+ damage/);
    expect(h.text()).not.toContain('Nobody');
    expect(h.text()).toContain('Puts down nothing.');
    h.f.key(press('ArrowDown'));
    expect(h.text()).toContain('Puts down iron spear.');
    h.f.key(press('Enter'));
    expect(h.sent).toEqual([{ type: 'SetBearer', itemId: h.axe, dwarfId: h.liv }]);
    expect(h.text()).toContain('Liv Ironhand bears Stormfell now.');
    expect(h.text()).toContain('[b] change the bearer');
    h.f.key(press('b'));
    expect(h.text()).toMatch(/► Liv Ironhand +bears it now/);
    h.f.key(press('ArrowUp'));
    h.f.key(press('Enter'));
    expect(h.bearer(h.axe)).toBe(0);
    h.f.key(press('b'));
    h.f.key(press('Esc'));
    expect(h.text()).toContain('[b] assign a bearer');
  });

  it('one who may not bear it comes last with the reason, and choosing them gives it to no one', () => {
    const h = hall('t1522-refused');
    h.w.game.world.applyCommand({ type: 'SetBearer', itemId: h.sword, dwarfId: h.asa });
    // A shield of its own beside the Jealous sword.
    const shield = h.core.layArtifact({ type: 'shield', material: 'oak', traits: ['arrow_turner'], name: 'Wall' }, 1, h.w.index(30, 30, Z), { road: 'vault', how: 'vault' });
    h.f.openTarget({ kind: 'item', id: shield });
    h.f.key(press('b'));
    const rows = h.text().split('\n').filter((line) => /Asa Forgehall|Liv Ironhand/.test(line));
    expect(rows.at(-1)).toMatch(/Asa Forgehall +has another/);
    h.f.key(press('ArrowUp'));
    h.f.key(press('Enter'));
    expect(h.sent).toEqual([]);
    expect(h.text()).toMatch(/Jealous thing shares/);
    expect(h.text()).toContain('Who shall bear Wall?');
  });

  it('a click on a row chooses it', () => {
    const h = hall('t1522-click');
    h.f.openTarget({ kind: 'item', id: h.axe });
    h.f.key(press('b'));
    const s = surface(120, 60);
    h.f.draw(s);
    const row = s.lines().findIndex((line) => line.includes('Liv Ironhand') && line.includes('damage'));
    const col = s.lines()[row]!.indexOf('Liv Ironhand');
    [...s.hits].reverse().find((hit) => row >= hit.rect.row && row < hit.rect.row + hit.rect.rows && col >= hit.rect.col && col < hit.rect.col + hit.rect.cols)?.action?.();
    expect(h.bearer(h.axe)).toBe(h.liv);
  });
});

describe('T-1522 giving an artifact up', () => {
  it('Stocks passes over it in a row above, asks by name and worth on its own, and refuses one that is borne', () => {
    const h = hall('t1522-stocks');
    h.f.openPanel('stocks');
    const type = h.w.game.registry.table('items').index('great_axe');
    const { stocks, ctx } = h.f;
    const select = (id: string): void => { stocks.visibleForest(ctx); stocks.tree.selected = Math.max(0, rowsOf().indexOf(id)); expect(stocks.selectedNode(ctx)).toBe(id); };
    const rowsOf = (): string[] => {
      const out: string[] = [];
      const walk = (nodes: readonly { id: string; children: readonly never[] }[]): void => { for (const n of nodes) { out.push(n.id); if (stocks.tree.expanded.has(n.id)) walk(n.children); } };
      walk(stocks.visibleForest(ctx) as never);
      return out;
    };
    for (let n = 0; n < 6; n += 1) for (const id of rowsOf()) if (!id.startsWith('item:')) stocks.tree.expanded.add(id);
    select(`type:${type}`);
    expect(stocks.flagCommands(ctx, 'MeltItem')).toEqual([]);
    select(`item:${h.axe}`);
    stocks.flag(ctx, 'MeltItem');
    stocks.flag(ctx, 'DumpItem');
    expect(h.asked.map((a) => a.id)).toEqual(['c_melt_artifact', 'c_dump_artifact']);
    expect(h.asked[0]!.params['artifact']).toBe('Stormfell, bronze great axe');
    expect(h.sent).toEqual([]);
    h.w.game.world.applyCommand({ type: 'SetBearer', itemId: h.axe, dwarfId: h.asa });
    expect(h.w.game.world.applyCommand({ type: 'MeltItem', itemId: h.axe, on: true })).toEqual({ ok: false, reason: 'borne' });
  });

  it('an offer or a gift that holds one asks by name; No sends nothing', () => {
    const h = hall('t1522-trade');
    const sent: Command[] = [];
    const asked: unknown[] = [];
    let yes = false;
    const session = { civ: 'hillfolk', traderId: 0, give: [], take: [], starSteelAsked: false };
    const trade = { session: () => session, sessionOpen: () => true };
    const readers = Object.assign(Object.create(h.w.readers) as typeof h.w.readers, { of: (id: string) => id === '20' ? trade : h.w.readers.of(id as never) });
    const screen = new TradeSessionScreen({ readers, registry: h.w.game.registry, strings, submit: (c) => { sent.push(c); }, commandTick: () => {}, back: () => {},
      confirm: (id, params, answer) => { asked.push([id, params]); answer(yes); } });
    const at = screen as unknown as { column: (side: string) => { stacks: unknown[] }; give: Map<EntityId, number>; offer(gift: boolean): void };
    at.column = (side) => ({ stacks: side === 'fortress' ? [{ id: h.axe, count: 1 }, { id: h.spear, count: 1 }] : [] });
    at.give.set(h.axe, 1);
    at.offer(true);
    expect(asked).toEqual([['c_trade_artifact', { artifact: 'Stormfell, bronze great axe' }]]);
    expect(sent).toEqual([]);
    yes = true;
    at.offer(false);
    expect(sent).toHaveLength(1);
    at.give.clear();
    at.give.set(h.spear, 1);
    at.offer(false);
    expect([asked.length, sent.length]).toEqual([2, 2]);
  });
});

describe('T-1522 the bearer\'s thought, the lines and the hint', () => {
  it('a bearer is glad of it, by its name, while it bears it', () => {
    const h = hall('t1522-thought');
    h.w.game.world.applyCommand({ type: 'SetBearer', itemId: h.axe, dwarfId: h.asa });
    h.w.step(TICKS_PER_HOUR + 1);
    const glad = (id: EntityId) => h.w.readers.of<MoraleReader>('15').thoughts(id).find((t) => t.id === 'bears_artifact');
    expect(glad(h.asa)).toMatchObject({ text: 'Stormfell is mine to carry.', value: 2 });
    expect(glad(h.liv)).toBeUndefined();
    expect(h.w.readers.of<CombatReader>('16').borneBy(h.asa)).toEqual([h.axe]);
  });

  it('where it fell is an alert that names the tile, and an order given is no line', () => {
    const h = hall('t1522-fell');
    h.w.game.world.applyCommand({ type: 'SetBearer', itemId: h.axe, dwarfId: h.asa });
    const at = h.w.game.world.entities.get(h.asa, C.Position)!;
    killCreature((h.w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(h.w.game.world.scheduler.byId('17')), h.asa, 'killed');
    h.w.step(20);
    const log = new AnnouncementLog(strings, h.w.game.registry);
    log.register(h.w.game.world.registrations.announcements);
    const lines = h.w.events('BearerSet').map((e) => log.announce(e, h.w.readers, h.w.tick)?.line);
    expect(lines.filter((l) => l !== undefined).map((l) => [l.severity, l.text])).toEqual([['alert', `Stormfell, a bronze great axe, lies where Asa Forgehall fell, at (${at.x},${at.y},z${at.z}).`]]);
  });
});
