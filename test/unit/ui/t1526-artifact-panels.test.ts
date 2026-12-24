/**
 * T-1526, 24 § Inspection and § Panels, artifacts in the panels: the item view's rows, the Stocks
 * panel's Artifacts tab with the ones away, the trade screen's rows, an ill-omened one's too, and the hint at the first.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { ArtifactDesign } from '@core/artifacts';
import { C, ItemFlag, type Item } from '@core/components';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsSystem } from '@systems/items';
import type { TradeReader } from '@systems/trade';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import type { PanelContext } from '@ui/panels/context';
import { drawItemView } from '@ui/panels/look';
import { drawStocksPanel, StocksPanel } from '@ui/panels/stocks';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

const STORMFELL: ArtifactDesign = { type: 'great_axe', material: 'bronze', traits: ['bloodletter', 'killer'], kind: 'bat', name: 'Stormfell' };
const MIREBROW: ArtifactDesign = { type: 'mace', material: 'iron', traits: ['old_edge', 'dread_song'], quirk: 'gloam_forged', name: 'Mirebrow' };
const DEEPHAND: ArtifactDesign = { type: 'pick', material: 'steel', traits: ['rock_eager'], name: 'Deephand' };
const RUSTMOURN: ArtifactDesign = { type: 'helm', material: 'iron', traits: ['stalwart'], quirk: 'ill_omened', name: 'Rustmourn' };

function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const core = (w.game.world.scheduler.byId('13') as ItemsSystem).core;
  const seen: { item: EntityId[]; tile: TileIndex[] } = { item: [], tile: [] };
  const ctx: PanelContext = { readers: w.readers, registry: w.game.registry, strings, submit: () => {}, focusOn: (t) => { seen.tile.push(t); }, look: () => {}, openPanel: () => {},
    shiftClick: () => false, inspectItem: (id) => { seen.item.push(id); } };
  return { w, core, ctx, seen, at: (x: number) => w.index(x, 12, Z) };
}

/** Put an artifact in a dwarf's hands as its bearer, as 16 will. */
function bear(h: ReturnType<typeof hall>, id: EntityId, dwarf: EntityId): void {
  h.core.attachToCarrier(id, dwarf);
  const item = h.w.game.world.entities.get(id, C.Item) as Item;
  h.w.game.world.entities.add(id, C.Item, { ...item, art: { ...item.art!, bearerId: dwarf } });
}

const drawn = (cols: number, rows: number, draw: (s: ReturnType<typeof surface>) => void): string[] => {
  const s = surface(cols, rows);
  draw(s);
  return s.lines().map((line) => line.trimEnd());
};

describe('T-1526 an artifact in the panels', () => {
  it('its view: strength and traits with their points at the right, its bearer, its past, its place; none of the plain fields', () => {
    const h = hall('t1526-view');
    const dwarf = h.w.spawnDwarf({ at: h.at(8) });
    const name = h.w.readers.entities.get(dwarf, C.Creature)!.name;
    const id = h.core.layArtifact(MIREBROW, 2, h.at(4), { road: 'captain', from: 'a goblin captain', how: 'taken', kills: 31, bearers: ['Dagna Ashbrow', 'Urist Flintfoot', name] });
    bear(h, id, dwarf);
    const view = (): string[] => drawn(38, 40, (s) => drawItemView(s, { col: 0, row: 0, cols: 38, rows: 40 }, h.w.readers, h.w.game.registry, strings, id, Z));
    const lines = view();
    const text = lines.join('\n');
    expect(lines[0]).toMatch(/^ Fine . 708/);
    expect(lines[1]).toMatch(/^ Strength +4$/);
    expect(lines[2]).toMatch(/^ Old edge +3$/);
    expect(lines[3]).toBe('   Its blows do 50% more damage.');
    expect(text).toMatch(/Goblin-forged +-1/);
    expect(text).toContain(`Borne by ${name}`);
    expect(text).toContain('Taken Year 1 from a goblin captain');
    expect(text).toMatch(/Before: Urist Flintfoot, Dagna\s+Ashbrow/);
    expect(text).toMatch(/At \(8, 12/);
    for (const gone of ['Type', 'Material', 'Count', 'Owner', 'Flags', 'Carried by', 'Worn by']) expect(text).not.toContain(gone);
    // Its bearer's by the order it is owned too, and nothing is left to say under its place: no second rule there.
    h.core.setOwner(id, dwarf);
    const owned = view();
    expect(owned.join('\n')).not.toContain('Flags');
    expect(owned.filter((l, k) => l.includes('──') && owned[k + 1]?.includes('──'))).toEqual([]);
    h.core.setOwner(id, 0);
    h.core.dropAt(id, h.at(9));
    const other = h.w.spawnDwarf({ at: h.at(10) });
    h.core.attachToCarrier(id, other);
    expect(view().join('\n')).toContain('Carried by');
  });

  it('Stocks: no tabs without one; then those here, borne first, and those away, the goblins\'s first', () => {
    const h = hall('t1526-stocks');
    const panel = new StocksPanel();
    const draw = (): string[] => drawn(38, 40, (s) => drawStocksPanel(s, { col: 0, row: 0, cols: 38, rows: 40 }, panel, h.ctx));
    h.w.spawnItem('mace', 'iron', h.at(20));
    expect(draw()[0]).toContain('/filter');
    const dwarf = h.w.spawnDwarf({ at: h.at(8) });
    const axe = h.core.layArtifact(STORMFELL, 4, h.at(4), { road: 'vault', how: 'vault' });
    const mace = h.core.layArtifact(MIREBROW, 2, h.at(5), { road: 'vault', how: 'vault' });
    const pick = h.core.layArtifact(DEEPHAND, 3, h.at(6), { road: 'vault', how: 'vault' });
    bear(h, mace, dwarf);
    h.core.destroy(h.core.layArtifact({ ...DEEPHAND, name: 'Grimsong' }, 3, h.at(7), { road: 'vault', how: 'vault' }), 'melted');
    h.core.destroy(pick, 'stolen');
    expect(draw()[0]).toMatch(/\[1\] Goods +\[2\] Artifacts \(2\)/);
    panel.artifacts.setTab(1);
    const lines = draw();
    expect(lines.slice(1, 13).map((l) => l.trim().replace(/ {2,}/g, ' '))).toEqual([
      'Here (2) strength',
      'Mirebrow, iron mace 4', `borne by ${h.w.readers.entities.get(dwarf, C.Creature)!.name}`,
      'Stormfell, bronze great axe 4', `on the ground (4,12,z${h.w.readers.map.unpack(h.at(4)).z})`,
      '',
      'Away (2)',
      expect.stringMatching(/^Deephand, steel pick \d$/), 'with the goblins since Year 1',
      expect.stringMatching(/^Grimsong, steel pick \d$/), 'destroyed, Year 1',
      '',
    ]);
    // One here is looked at and centred on; one away is neither.
    panel.artifacts.move(1, h.ctx);
    panel.artifacts.look(h.ctx);
    panel.artifacts.center(h.ctx);
    expect(h.seen).toEqual({ item: [axe], tile: [h.at(4)] });
    panel.artifacts.move(1, h.ctx);
    panel.artifacts.look(h.ctx);
    panel.artifacts.center(h.ctx);
    expect(h.seen.item.length + h.seen.tile.length).toBe(2);
    // The pick for the depot is of goods alone.
    panel.startDepot(1);
    expect(draw()[0]).toContain('/filter');
  });

  it('trade: first in its column with what it does; an ill-omened one has no price, no buttons and is never offered', () => {
    const h = hall('t1526-trade');
    const theirs = [h.w.spawnItem('mace', 'iron', h.at(20)), h.core.layArtifact(DEEPHAND, 3, h.at(21), { road: 'trader', flags: ItemFlag.Merchant })];
    const bad = h.core.layArtifact(RUSTMOURN, 3, h.at(23), { road: 'vault', how: 'vault' });
    const ours = [h.w.spawnItem('mace', 'iron', h.at(22)), h.core.layArtifact(MIREBROW, 2, h.at(24), { road: 'vault', how: 'vault' }), bad];
    const mocked: TradeReader = { ...h.w.readers.of<TradeReader>('20'), activeCaravan: () => ({ civ: 'mountainhome', state: 'atDepot', daysRemaining: 3 }), merchantItems: () => theirs, depotItems: () => ours,
      reputation: () => 0, marginPercent: () => 10, price: () => 2016, valuation: () => 708, depotHauls: () => 0 };
    const readers = new Proxy(h.w.readers, { get: (target, key) => (key === 'of' ? (id: string) => (id === '20' ? mocked : target.of(id)) : Reflect.get(target, key)) }) as ReaderSet;
    const screen = new TradeSessionScreen({ readers, registry: h.w.game.registry, submit: () => {}, commandTick: () => {}, back: () => {} });
    const lines = drawn(180, 40, (s) => screen.draw(s));
    const [left, right] = [lines.map((l) => l.slice(0, 89)), lines.map((l) => l.slice(90))];
    expect(left[4]).toMatch(/Deephand, steel pick \(superior\) +2016/);
    expect(left[5]).toMatch(/\[-\] 0 \[\+\] {2}Old work\. /);
    expect(right[4]).toMatch(/Mirebrow, iron mace \(fine\) +708/);
    expect(right[5]).toMatch(/\[-\] 0 \[\+\] {2}Its blows do 50% more damage\. A kill with it/);
    expect(right[6]).toMatch(/Rustmourn, iron helm \(superior\) +-$/);
    expect(right[7]?.trim()).toBe('Ill-omened: no trader will take it.');
    screen.setQuantity('fortress', bad, 1);
    expect(screen.quantity('fortress', bad)).toBe(0);
    screen.setQuantity('fortress', ours[1] as EntityId, 1);
    expect(screen.quantity('fortress', ours[1] as EntityId)).toBe(1);
  });

  it('the first artifact gained brings its hint, once', () => {
    const h = hall('t1526-hint');
    const ui = defaultUiState(0);
    const hints = new HintEngine(h.w.game.registry, ui, new AnnouncementLog(strings, h.w.game.registry));
    const gained = { type: 'ArtifactGained', itemId: 1, name: 'Stormfell', how: 'vault' } as unknown as GameEvent;
    hints.onEvents([gained, gained], h.w.readers);
    expect(ui.hintsShown.filter((id) => id === 'hint_artifact')).toHaveLength(1);
  });
});
