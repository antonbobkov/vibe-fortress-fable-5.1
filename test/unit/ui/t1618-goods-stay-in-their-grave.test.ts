/**
 * T-1618: allowing a type in Stocks leaves the goods that lie in a barrow where they are, and says so; one
 * is allowed by itself, from Look or its own row, and asks first (13 § Forbid, dump, melt, claim; 24
 * § Confirmations, `c_grave_good`). The line of a barrow robbed again names the good and its place.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command } from '@core/commands';
import { C, ItemFlag } from '@core/components';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { ItemsReader } from '@systems/items';
import type { TerrainSystem } from '@systems/terrain';
import type { TradeReader } from '@systems/trade';
import type { WeatherReader } from '@systems/weather';
import { AnnouncementLog } from '@ui/announcements';
import type { PanelContext } from '@ui/panels/context';
import { StocksPanel } from '@ui/panels/stocks';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const items = (w: TestWorld): ItemsReader => w.readers.of<ItemsReader>('13');
const forbidden = (w: TestWorld, id: EntityId): boolean => ((items(w).get(id)?.flags ?? 0) & ItemFlag.Forbidden) !== 0;

/** Two open, quiet barrows at (40,40) and (60,40), a gold ring in each, and a third ring in the yard. */
function quiet(seed: string): { w: TestWorld; rings: EntityId[]; loose: EntityId; type: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const core = (w.game.world.scheduler.byId('03') as TerrainSystem).core;
  for (const x of [40, 60]) {
    core.barrows.push({ centre: w.index(x, 40, Z), stone: w.index(x, 40, Z + 1), openAt: w.index(x, 40, Z), byId: 0, opened: false,
      goods: [{ type: 'ring', material: 'gold', quality: 2, tile: w.index(x, 41, Z) }] });
  }
  w.spawnDwarf({ at: w.index(10, 10, Z) });
  const loose = w.spawnItem('ring', 'gold', w.index(12, 12, Z));
  w.until(() => w.events('BarrowQuieted').length === 2, 1300);
  w.step(1);
  return { w, rings: core.barrows.map((b) => b.laid![0]!), loose, type: w.game.registry.table('items').index('ring') };
}

const toSunset = (w: TestWorld): void => {
  const set = w.readers.of<WeatherReader>('06').daylightHours()[1];
  w.until(() => w.game.world.calendar.hour === set && w.tick % 50 === 3, 1300);
};

describe('T-1618 a grave good is not allowed with its type', () => {
  it('Stocks allows the type, leaves both rings in their graves and says so; its own row asks first', () => {
    const { w, rings, loose, type } = quiet('t1618-stocks');
    const said: string[] = []; const asked: string[] = [];
    const ctx = { readers: w.readers, registry: w.game.registry, strings, submit: (cmd: Command) => { w.game.world.applyCommand(cmd); },
      notice: (text: string) => { said.push(text); }, confirm: (id: string) => { asked.push(id); }, focusOn: () => {} } as unknown as PanelContext;
    const panel = new StocksPanel();
    const node = (id: string): void => { panel.selectedNode = () => id; };
    node(`type:${type}`);
    expect(rings.every((id) => forbidden(w, id))).toBe(true);
    panel.flag(ctx, 'ForbidItem');
    expect(forbidden(w, loose)).toBe(true);
    panel.flag(ctx, 'ForbidItem');
    expect(forbidden(w, loose)).toBe(false);
    expect(rings.every((id) => forbidden(w, id))).toBe(true);
    expect(said[1]).toContain('allowed again: 1 unit. 2 lie in Hillfolk graves and stay there: Look allows them one by one.');
    expect(w.game.world.applyCommand({ type: 'ForbidItem', tiles: [w.index(40, 41, Z)], on: false }).ok).toBe(false);
    node(`item:${rings[0]}`);
    panel.flag(ctx, 'ForbidItem');
    expect(asked).toEqual(['c_grave_good']);
    expect(forbidden(w, rings[0]!)).toBe(true);
  }, 60_000);

  it('Look asks, allows the one, and forbids it again', () => {
    const { w, rings } = quiet('t1618-look');
    const asked: [string, Readonly<Record<string, unknown>>][] = []; let answer = false;
    const host: FortressHost = {
      readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { w.game.world.applyCommand(cmd); },
      speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(120, 60, true), precondition: () => true, registeredPanels: () => w.game.world.registrations.panels,
      announcements: () => w.game.world.registrations.announcements, now: () => 0,
      confirm: (id, params, done) => { asked.push([id, params]); done(answer); },
    };
    const f = new FortressScreen(host, keymap, strings);
    const text = (): string => { const s = surface(120, 60); f.draw(s); return s.lines().join('\n'); };
    f.openTarget({ kind: 'item', id: rings[0]! });
    expect(text()).toContain('[b] let it be taken');
    f.key(press('b'));
    expect(asked[0]).toEqual(['c_grave_good', expect.objectContaining({ good: 'gold ring', x: 40, y: 40, cost: expect.stringMatching(/^ If it is out at sunset, 5 standing goes with it \(/) })]);
    expect(forbidden(w, rings[0]!)).toBe(true);
    answer = true;
    f.key(press('b'));
    expect(forbidden(w, rings[0]!)).toBe(false);
    expect(forbidden(w, rings[1]!)).toBe(true);
    expect(text()).toContain('[b] leave it in its grave');
    f.key(press('b'));
    expect(forbidden(w, rings[0]!)).toBe(true);
    expect(asked).toHaveLength(2);
  }, 60_000);

  it('two barrows robbed in one hour: each line names its good, its place and the standing it took', () => {
    const { w, rings } = quiet('t1618-lines');
    const before = w.readers.of<TradeReader>('20').reputation('hillfolk');
    w.zone('stockpile', [w.index(20, 20, Z), w.index(21, 20, Z)]);
    rings.forEach((id, k) => w.game.world.services.items?.dropAt(id, w.index(20 + k, 20, Z)));
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const lines: string[] = [];
    w.game.world.onEvents((batch) => { for (const e of batch) if (e.type === 'BarrowDisturbed') lines.push(log.announce(e, w.readers, w.tick)!.line.text); });
    toSunset(w);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^The barrow at \(40,40,z32\) is robbed again\. A gold ring lies in Stockpile #1.*: Look puts it back \[b\]\./);
    expect(lines[0]).toContain(`Hillfolk standing: ${before}, now ${before - 5}.`);
    expect(lines[1]).toContain(`Hillfolk standing: ${before - 5}, now ${before - 10}.`);
    expect(w.game.world.entities.get(rings[0]!, C.Item)?.graveOf).toBe(0);
  }, 60_000);
});
