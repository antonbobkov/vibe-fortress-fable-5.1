/**
 * T-1643 and T-1642 item 2 (play-test 42): small lines that puzzled a newcomer. Who has taken the
 * dormitory, what is done about an infection, a caravan with no Broker, hints that wait until they are
 * true, words the Orders search knows, and how to look for stone and ore.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { FLUID_TYPE_BIT, TileFlag } from '@core/map3d';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const layout = computeLayout(120, 50, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => w.submit(c),
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => layout, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const screen = new FortressScreen(host, keymap, strings);
  const tell = (event: Record<string, unknown>): string[] => {
    const from = screen.log.lines.length;
    screen.onEvents([event as unknown as GameEvent]);
    return screen.log.lines.slice(from).map((l) => l.text);
  };
  return { w, screen, tell, ui: host.ui };
}

describe('T-1643 small lines', () => {
  it('a dormitory given to one dwarf says so, with its beds; a room of one bed does not, and the Thane has that one (T-1740)', () => {
    const { w, screen } = setup('t1643-beds');
    w.digRoom(10, 10, Z, 6, 3);
    const tiles = (x: number, n: number) => Array.from({ length: n }, (_, k) => w.index(x + k, 11, Z));
    const thane = w.spawnDwarf({ at: w.index(30, 30, Z), name: 'Sigrun Silverborn' });
    w.game.world.entities.add(thane, C.Title, { title: 'thane' });
    w.spawnDwarf({ at: w.index(31, 30, Z), name: 'Gorm Golddelve' });
    w.zone('bedroom', tiles(10, 3));
    w.zone('bedroom', tiles(14, 1));
    for (const x of [10, 11, 12, 14]) w.build('bed', w.index(x, 11, Z), 'oak');
    w.game.world.onEvents((events) => screen.onEvents(events));
    w.until(() => w.events('RoomAssigned').length > 1, 3 * TICKS_PER_DAY);
    w.step(1);
    expect(w.events('RoomAssigned').map((e) => e['beds'])).toEqual([1, 3]);
    expect(w.events('RoomAssigned')[0]).toMatchObject({ dwarfId: thane });
    expect(screen.log.lines.filter((l) => l.key === 'announce.bedroom_taken').map((l) => l.text))
      .toEqual(['Gorm Golddelve has taken Bedroom #1, all 3 beds of it. Beds with no bedroom are for anyone.']);
  });

  it('an infection says who cleans it and with what, or that there is nothing or nobody', () => {
    const { w, tell } = setup('t1643-infection');
    const hurt = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Snorri Saltward' });
    const medic = w.spawnDwarf({ at: w.index(22, 20, Z), name: 'Eydis Grimshield' });
    const medicine = (id: number, on: boolean) => expect(w.game.world.applyCommand({ type: 'SetLabor', dwarfId: id, labor: 'medicine', on }).ok).toBe(true);
    medicine(medic, false);
    const infected = { type: 'InfectionStarted', id: hurt };
    expect(tell(infected)).toEqual(['Snorri Saltward has developed an infection, and no one else has Medicine enabled to clean it: turn it on in [l] Labors.']);
    medicine(medic, true);
    expect(tell(infected)).toEqual(['Snorri Saltward has developed an infection, and there is no brightleaf or brimstone salve in store to clean it with. Buy some from a caravan [c].']);
    w.spawnItem('brightleaf', 'brightleaf', w.index(24, 20, Z), 5);
    expect(tell(infected)).toEqual(['Snorri Saltward has developed an infection, and there is no bucket to bring the medic water in: order one at a carpenter\'s workshop.']);
    w.spawnItem('bucket', 'oak', w.index(25, 20, Z));
    expect(tell(infected)).toEqual(['Snorri Saltward has developed an infection: the medic will clean it with brightleaf (5 in store).']);
  });

  it('a caravan at the depot of a hall with no Broker says to appoint one', () => {
    const { w, tell } = setup('t1643-broker');
    const dwarf = w.spawnDwarf({ at: w.index(20, 20, Z) });
    const depot = w.build('trade_depot', w.index(30, 30, Z), 'oak');
    const at = { type: 'CaravanAtDepot', civ: 'hillfolk', partyId: 0, depotId: depot };
    expect(tell(at)[0]).toMatch(/^The Hillfolk caravan is at Trade depot #1: \[c\] or the depot to trade\. No Broker: appoint one in Units \[u\]\.$/);
    expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: dwarf, title: 'broker' })).toEqual({ ok: true });
    expect(tell(at)[0]).not.toContain('No Broker');
  });

  it('the pallet hint counts no cloth that is kept for wounds, and the magma hint waits for magma', () => {
    const { w, tell, ui } = setup('t1643-hints');
    w.zone('hospital', [w.index(10, 10, Z), w.index(11, 10, Z)]);
    w.step(1);
    w.spawnItem('cloth', 'flax_cloth', w.index(20, 20, Z), 1);
    const slept = { type: 'Slept', id: w.spawnDwarf({ at: w.index(21, 20, Z) }), onFloor: true };
    tell(slept);
    expect(ui.hintPending).not.toContain('hint_pallet');
    w.spawnItem('reed', 'reed', w.index(20, 21, Z), 3);
    tell(slept);
    expect(ui.hintPending).toContain('hint_pallet');

    const tile = w.index(20, 20, 12);
    tell({ type: 'CavernBreached', cavern: 2, tile, open: true });
    tell({ type: 'TilesDiscovered', tiles: [tile] });
    expect(ui.hintPending).not.toContain('hint_magma');
    w.map.fluid[tile] = FLUID_TYPE_BIT | 7;
    tell({ type: 'TilesDiscovered', tiles: [tile] });
    expect(ui.hintPending).toContain('hint_magma');
  });

  it('the Orders search knows beer, food and plant', () => {
    const { w, screen } = setup('t1643-search');
    for (const [k, type] of ['still', 'kitchen'].entries()) w.build(type, w.index(20 + 6 * k, 20, Z));
    w.step(1);
    screen.openPanel('orders');
    screen.orders.picker.open = true;
    const found = (filter: string): string[] => {
      screen.orders.picker.filter = filter;
      return screen.orders.pickerRows(screen.ctx).flatMap((row) => ('recipe' in row ? [row.recipe.id] : []));
    };
    expect(found('beer')).toContain('brew');
    expect(found('food')).toContain('cook_easy_meal');
    expect(found('plant')).toContain('brew');
    expect(found('zzz')).toEqual([]);
  });
});

describe('T-1643 and T-1642 how to look for stone and ore', () => {
  it('the first workshop with no stone, and the first smelter with no ore, say how to look, once', () => {
    const { w, tell } = setup('t1642-ore');
    const mason = w.build('mason', w.index(20, 20, Z));
    const smelter = w.build('smelter', w.index(26, 20, Z), 'granite');
    w.step(1);
    expect(tell({ type: 'WorkshopBlocked', workshopId: mason, reason: 'missing_input', input: 'raw_stone' })[1]).toBe('☼ Not every tile of rock gives a stone: about three in ten do. Dig on.');
    // The rocks seen so far decide what is said of them.
    const seen = new Set<string>();
    for (let i = 0; i < w.map.w * w.map.h * w.map.d; i += 1) if ((w.map.flagsAt(i) & TileFlag.Discovered) !== 0) seen.add(w.game.registry.table<{ id: string }>('materials').byIndex(w.map.materialAt(i))?.id ?? '');
    const idle = { type: 'WorkshopBlocked', workshopId: smelter, reason: 'missing_input', input: 'ore' };
    const text = tell(idle)[1] ?? '';
    expect(text).toMatch(/^☼ Ore runs in veins, .+\[k\] names it\. .+ Cut a stair four levels down and a narrow tunnel from it to each side/);
    expect(text).not.toContain('{');
    for (const rock of ['sandstone', 'limestone', 'granite', 'basalt']) expect(text.includes(rock)).toBe(seen.has(rock));
    expect(tell({ ...idle, input: 'ore' })).toHaveLength(0);
  });

  it('play-test 48: so does the mason\'s workshop that waits for ore to work the smelter out', () => {
    const { w, tell } = setup('t48-ore');
    const mason = w.build('mason', w.index(20, 20, Z));
    w.step(1);
    expect(tell({ type: 'WorkshopBlocked', workshopId: mason, reason: 'missing_input', input: 'ore' })[1]).toMatch(/^☼ Ore runs in veins/);
  });

  it('the Orders search that first says ore is needed shows the same hint', () => {
    const { w, screen } = setup('t1642-search');
    w.build('smelter', w.index(26, 20, Z), 'granite');
    w.step(1);
    screen.openPanel('orders');
    screen.orders.picker.open = true;
    const draw = (): void => { screen.draw(surface(120, 50)); };
    draw();
    expect(screen.log.lines.some((l) => l.text.startsWith('☼ Ore runs'))).toBe(false);
    screen.orders.picker.filter = 'hematite';
    draw();
    draw();
    expect(screen.log.lines.filter((l) => l.text.startsWith('☼ Ore runs'))).toHaveLength(1);
  });
});
