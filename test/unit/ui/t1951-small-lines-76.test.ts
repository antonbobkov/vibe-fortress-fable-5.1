/** T-1951 (play-test 76): a dozen lines that say what the player can do, and pages that show what the game knows. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { DefenseSystem } from '@systems/defense';
import type { ItemsReader } from '@systems/items';
import { AnnouncementLog } from '@ui/announcements';
import { STOCKS_USE_ROWS_MAX } from '@ui/constants';
import { BuildingPanel } from '@ui/panels/building';
import type { PanelContext } from '@ui/panels/context';
import { JobsPanel } from '@ui/panels/jobs';
import { drawStocksPanel, StocksPanel } from '@ui/panels/stocks';
import { allCreatures, creatureFact, placeOf } from '@ui/panels/units-all';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings, surface } from './ui-fixture';

function world(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const log = new AnnouncementLog(strings, registry);
  log.register(w.game.world.registrations.announcements);
  const shown: TileIndex[] = [];
  const ctx: PanelContext = { readers: w.readers, registry: w.game.registry, strings, notice: () => {}, submit: () => {}, focusOn: (t) => { shown.push(t); }, look: () => {}, openPanel: () => {}, shiftClick: () => false };
  const page = (id: EntityId): string[] => { const panel = new BuildingPanel(); panel.open(id); return panel.lines(ctx, () => {}).map((l) => l.text); };
  return { w, log, ctx, shown, page };
}

describe('T-1951 small lines of play-test 76', () => {
  it('frostbite says who was out and at what once the hall has a room under a roof, and before that to dig one', () => {
    const { w, log } = world('t1951-frost');
    const dwarf = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Ketil Ironvein' });
    const said = (): string => log.announce({ type: 'Frostbitten', id: dwarf } as never, w.readers, w.tick)?.line.text ?? '';
    expect(said()).toContain('dig a room underground');
    w.digRoom(18, 18, Z - 4, 5, 5);
    for (let y = 17; y <= 23; y += 1) for (let x = 17; x <= 23; x += 1) w.discover(w.index(x, y, Z - 4));
    w.build('hearth', w.index(20, 20, Z - 4), 'granite');
    w.step(200);
    expect(said()).toMatch(/^Ketil Ironvein has frostbite\. Outdoors now: [a-z][^.]*\. The Hearth alert keeps civilians inside on nights as cold as this: \[m\] \[3\]\.$/);
    w.game.world.entities.add(dwarf, C.Soldier, { ...w.game.world.entities.get(dwarf, C.Soldier), onDuty: true } as never);
    expect(said()).toContain('on duty outdoors. Set the squad to Off on nights as cold as this, or give it a post inside');
  });

  it('under the Hearth alert the unburied wait for its end, and no coffin is asked for', () => {
    const { w, log } = world('t1951-hearth');
    w.spawnDwarf({ at: w.index(20, 20, Z) });
    const body = w.spawnItem('corpse', 'bone', w.index(30, 20, Z));
    w.game.world.entities.add(body, C.Corpse, { species: w.game.registry.table('creatures').index('dwarf'), dwarfName: 'Unn', diedTick: 0, memorialized: false } as never);
    w.step(1);
    const said = (day: number): string => log.unburiedAlert(w.readers, day * TICKS_PER_DAY)?.line.text ?? '';
    expect(said(5)).toContain('coffin');
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' })).toEqual({ ok: true });
    expect(said(6)).toBe('1 dead dwarf waits for burial. Nobody goes to them under the Hearth alert: they are buried after it, [m] [1].');
  });

  it('a trap shows its weapon, a sprung cage trap its catch, and a drawbridge whether it is up', () => {
    const { w, page } = world('t1951-traps');
    const weapon = w.build('weapon_trap', w.index(20, 20, Z), 'iron');
    const axe = w.spawnItem('great_axe', 'steel', w.index(20, 20, Z));
    w.step(1);
    (w.game.world.scheduler.byId('19') as DefenseSystem).traps.get(weapon)!.loaded = [axe];
    expect(page(weapon).find((l) => l.startsWith('Weapon: '))).toMatch(/^Weapon: .*steel great axe/);
    const trap = w.build('cage_trap', w.index(40, 40, Z), 'iron');
    expect(page(trap).some((l) => l.startsWith('Caught: '))).toBe(false);
    const troll = w.spawnCreature('trollkin', w.index(39, 40, Z), 'hostile:gloam');
    w.step(1);
    w.movement.teleport(troll, w.index(40, 40, Z));
    w.step(2);
    expect(page(trap)).toContain('Caught: a trollkin, in the cage on the floor here');
    const bridge = w.build('drawbridge', w.index(50, 40, Z), 'granite');
    expect(page(bridge)[1]).toMatch(/ · built · lowered$/);
  });

  it('Units lists who sits in our cages, and goes to the cage; not one a caravan brings', () => {
    const { w, ctx } = world('t1951-caged');
    const at = w.index(30, 30, Z);
    const shut = (species: string, merchant: boolean): EntityId => {
      const id = w.spawnCreature(species, w.index(32, 30, Z), 'wild');
      const cage = w.spawnItem('cage', 'pine', at);
      const e = w.game.world.entities;
      w.game.world.services.spatial?.remove(id, w.index(32, 30, Z));
      e.remove(id, C.Position);
      e.add(id, C.Creature, { ...e.get(id, C.Creature)!, cagedIn: cage });
      w.items.setOccupant?.(cage, id);
      if (merchant) w.items.setFlag(cage, ItemFlag.Merchant, true);
      return id;
    };
    const ours = shut('boar', false);
    const theirs = shut('deer', true);
    const rows = allCreatures(w.readers, w.game.registry);
    expect(rows.find((r) => r.id === ours)).toMatchObject({ kind: 'caged', name: 'boar' });
    expect(rows.some((r) => r.id === theirs)).toBe(false);
    expect(creatureFact(ctx, rows.find((r) => r.id === ours)!)).toBe('In a cage');
    expect(placeOf(w.readers, ours)).toBe(at);
  });

  it('a store that lasts this season and not the next is no reason to farm less', () => {
    const { w, log } = world('t1951-surplus');
    for (let k = 0; k < 2; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, Z) });
    const keep = (item: string, x: number, n: number): EntityId => { const t = w.index(x, 10, Z); w.forceTemperature(t, 20); const id = w.spawnItem(item, 'boar_meat', t, n); w.submit({ type: 'ForbidItem', itemId: id, on: true }); return id; };
    keep('raw_meat', 10, 4);
    keep('cured_meat', 11, 20);
    w.step(4 * TICKS_PER_DAY);
    w.plantCrop(w.index(30, 30, Z), 'turnip');
    const said = (day: number): string => log.rotAlert(w.readers, w.tick + day * TICKS_PER_DAY)?.line.text ?? '';
    const first = said(0);
    keep('cured_meat', 12, 20);
    w.step(1);
    expect(first).toMatch(/22 food, 38 days' eating: cook it, or keep it in barrels on a Food stockpile\.$/);
    expect(said(28)).toMatch(/42 food, 77 days' eating: farm less, or cook it and keep it in barrels\.$/);
  });

  it('Jobs [g] shows the nearest of the things that lie where nobody can go', () => {
    const { w, ctx, shown } = world('t1951-beyond');
    w.spawnDwarf({ at: w.index(20, 20, Z) });
    w.build('hearth', w.index(22, 20, Z), 'granite');
    w.zone('stockpile', [w.index(24, 24, Z)]);
    const panel = new JobsPanel();
    expect(panel.goBeyond(ctx)).toBe(false);
    for (const x of [40, 60]) {
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (dx !== 0 || dy !== 0) w.carve(w.index(x + dx, 20 + dy, Z), TileKind.Wall);
      w.spawnItem('bar', 'iron', w.index(x, 20, Z));
    }
    w.until(() => w.readers.of<ItemsReader>('13').beyondReachCount() === 2, TICKS_PER_DAY);
    expect(panel.goBeyond(ctx)).toBe(true);
    expect(shown).toEqual([w.index(40, 20, Z)]);
  });

  it('the usable line of Stocks has the rows it needs, and the keys under it stay on the panel', () => {
    const { w, ctx } = world('t1951-stocks');
    const straw = (x: number, n: number): EntityId => w.spawnItem('straw', 'barley', w.index(x, 30, Z), n);
    w.items.setFlag(straw(20, 11), ItemFlag.AtDepot, true);
    w.items.setFlag(straw(21, 13), ItemFlag.Forbidden, true);
    w.items.setFlag(straw(22, 12), ItemFlag.Foreign, true);
    w.items.reserve(straw(23, 14), 77);
    const hauler = w.spawnDwarf({ at: w.index(24, 30, Z) });
    w.items.attachToCarrier(straw(24, 1), hauler);
    straw(25, 4);
    const panel = new StocksPanel();
    panel.filter.value = 'straw';
    const s = surface(36, 40);
    drawStocksPanel(s, { col: 0, row: 0, cols: 36, rows: 40 }, panel, ctx);
    const text = s.lines().map((l) => l.trim());
    const from = text.findIndex((l) => l.startsWith('Usable 14 of '));
    expect(from).toBeGreaterThan(0);
    const line = text.slice(from, from + STOCKS_USE_ROWS_MAX).join(' ');
    expect(line).not.toContain('»');
    expect(line).toContain(panel.useLine(ctx).text.split(', ').at(-1)!);
  });
});
