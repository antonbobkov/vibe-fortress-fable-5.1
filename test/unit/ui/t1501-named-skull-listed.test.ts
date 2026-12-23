/**
 * T-1501: a thing with a name of its own is listed by it in Stocks, the depot, the trade session, a
 * chest and a stockpile, never merged with its like; and the trade says beside the revenant's skull what
 * selling it does (`trade-session.md`, 18 § The revenant).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { RevenantRest, RevenantState } from '@systems/threats/revenant';
import type { TradeReader } from '@systems/trade';
import { BuildingPanel } from '@ui/panels/building';
import { DepotPanel, drawDepotPanel } from '@ui/panels/depot';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import type { TreeNode } from '@ui/widgets';
import { keymap, strings, surface } from './ui-fixture';

const NAME = 'Hrolf Notchbrow';
const WHOSE = `the skull of ${NAME}`;
const ENDS = 'sold, he will not rise here again';

/** Two plain skulls, the revenant's and a relic, all in one building. */
function setup(type: 'trade_depot' | 'chest', state: RevenantRest = 'unburied') {
  const w = new TestWorld({ seed: 't1501', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const building = w.build(type, w.index(20, 20, Z));
  w.game.world.entities.add(building, C.Container, { contents: [], capacity: Number.MAX_SAFE_INTEGER, classId: 'wagon' });
  const put = (item: string, material: string, name?: string): EntityId => {
    const id = w.spawnItem(item, material, { containerId: building });
    if (name !== undefined) w.game.world.services.items?.setName?.(id, name);
    return id;
  };
  const plain = [put('skull', 'bone'), put('skull', 'bone')];
  const skull = put('skull', 'bone', NAME);
  const relic = put('warhammer', 'iron', 'Grimsong');
  const goods = [...plain, skull, relic];
  const revenant: RevenantState = { name: NAME, skullId: skull, home: w.index(20, 20, Z), state, risen: 0, felled: 0, risenYear: 0 };
  (w.game.world.scheduler.byId('18') as unknown as { revenant: RevenantState }).revenant = revenant;
  const trade: TradeReader = {
    ...w.readers.of<TradeReader>('20'), activeCaravan: () => ({ civ: 'hillfolk', state: 'atDepot', daysRemaining: 3 }), depotItems: () => goods,
    merchantItems: () => [], reputation: () => 0, marginPercent: () => 10, price: () => 1, valuation: () => 1, depotHauls: () => 0,
  };
  const readers = new Proxy(w.readers, { get: (t, key) => key === 'of' ? (id: string) => (id === '20' ? trade : t.of(id)) : Reflect.get(t, key) }) as ReaderSet;
  const host: FortressHost = {
    readers, registry: w.game.registry, ui: defaultUiState(Z), submit: () => {}, speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {},
    home: () => {}, zoom: () => {}, layout: () => computeLayout(120, 60, true), precondition: () => true, registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  const session = new TradeSessionScreen({ readers, registry: w.game.registry, submit: () => {}, commandTick: () => {}, back: () => {} });
  const tradeText = (): string => { const s = surface(160, 40); session.draw(s); return s.lines().join('\n'); };
  return { w, f, building, tradeText };
}

describe('T-1501 a named skull is listed by its name', () => {
  it('in the trade session, on a row of its own with what selling it does', () => {
    const text = setup('trade_depot').tradeText();
    expect(text).toMatch(/ 2 bone skulls /);
    expect(text).toMatch(new RegExp(` ${WHOSE} `));
    expect(text).toContain('Grimsong, iron warhammer');
    expect(text.split(ENDS)).toHaveLength(2);
    expect(setup('trade_depot', 'gone').tradeText()).not.toContain(ENDS);
  });

  it('at the depot, in a chest and in Stocks', () => {
    const { f, building } = setup('trade_depot');
    const depot = new DepotPanel();
    depot.select(f.ctx, building);
    const s = surface(80, 40);
    drawDepotPanel(s, { col: 0, row: 0, cols: 80, rows: 40 }, depot, f.ctx, () => {});
    const text = s.lines().join('\n');
    expect(text).toMatch(/ 2 bone skulls /);
    expect(text).toMatch(new RegExp(` ${WHOSE} `));
    expect(text).toContain('Grimsong, iron warhammer');

    f.stocks.filter.value = 'hrolf';
    const names = (nodes: readonly TreeNode[]): string[] => nodes.flatMap((n) => [n.name, ...names(n.children)]);
    expect(names(f.stocks.visibleForest(f.ctx))).toEqual(['bone', 'skull', `${NAME} ×1`]);
    f.stocks.filter.value = 'grimsong';
    expect(names(f.stocks.visibleForest(f.ctx)).at(-1)).toMatch(/^Grimsong, .*iron ×1$/);

    const chest = setup('chest');
    const panel = new BuildingPanel();
    panel.open(chest.building);
    const lines = panel.lines(chest.f.ctx).map((l) => l.text);
    expect(lines).toContain(`bone 3: skull ×2, ${WHOSE}`);
  });
});
