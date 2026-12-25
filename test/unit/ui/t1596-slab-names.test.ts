/**
 * T-1596: a memorial slab's name (14 § Burial, A name on a slab). Add order asks whose it is, a blank slab
 * says it has none and has one cut from its own page or from Look, and a ghost whose body is lost goes, by
 * keys and by mouse. One dead dwarf has one slab, a burial takes the order back, and an old blank slab serves.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { WorkshopsReader } from '@systems/workshops';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const LAYOUT = computeLayout(120, 60, true);

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let k = 0; k < 4; k += 1) w.spawnItem(k % 2 === 0 ? 'drink' : 'fine_meal', k % 2 === 0 ? 'ale' : 'dimcap', w.index(8, 10 + k, z), 200);
  const sent: Command[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => { sent.push(cmd); expect(w.game.world.applyCommand(cmd)).toEqual({ ok: true }); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => LAYOUT, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const smith = w.spawnDwarf({ at: w.index(12, 10, z), name: 'Sigrun Oakhand', skills: { engraving: 8, masonry: 8 } });
  const f = new FortressScreen(host, keymap, strings);
  const lines = (): string[] => { const s = surface(120, 60); f.draw(s); return s.lines(); };
  /** The sidebar's text in one line, its wraps undone. */
  const text = (): string => lines().map((l) => l.slice(LAYOUT.sidebar?.col ?? 0).replace(/[│▲▼█░]/g, ' ').trim()).join(' ').replace(/\s+/g, ' ');
  /** A press of the left button on some text of the sidebar. */
  const click = (words: string): void => {
    const all = lines();
    const row = all.findIndex((l) => l.includes(words, LAYOUT.sidebar?.col));
    expect(row, words).toBeGreaterThanOrEqual(0);
    f.pointerDown({ col: (all[row] as string).indexOf(words, LAYOUT.sidebar?.col), row, x: 0, y: 0, button: 0, shift: false, ctrl: false } as never);
  };
  const buildings = w.readers.of<BuildingsReader>('14');
  const named = (itemId: EntityId): EntityId | undefined => w.readers.of<ItemsReader>('13').get(itemId)?.memorialDwarfId;
  const orders = () => w.readers.of<WorkshopsReader>('12').allOrders().map((o) => o.order);
  const apply = (cmd: Command) => w.game.world.applyCommand(cmd);
  /** A dwarf dies and nothing is left of the body. */
  const lose = (name: string): EntityId => {
    const id = w.spawnDwarf({ at: w.index(20, 20, z), name });
    w.step(1);
    kill(id);
    const corpse = w.events('CorpseCreated').find((e) => e['creatureId'] === id)?.['id'] as EntityId;
    w.game.world.services.items?.destroy(corpse, 'burned');
    w.step(1);
    expect(buildings.memorialEligible(id)).toBe(true);
    return id;
  };
  const kill = (id: EntityId): void => {
    const hp = w.game.world.entities.get(id, C.Body)!.parts[1]!.maxHp;
    w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
    w.until(() => w.events('CorpseCreated').some((e) => e['creatureId'] === id), 60);
  };
  const type = (word: string): void => { for (const ch of word) f.key(press(ch)); };
  const slabBuilding = (item?: EntityId): EntityId => w.build('memorial_slab', w.index(24, 24, z), 'granite', 0, item ?? w.spawnItem('memorial_slab', 'granite', w.index(24, 26, z)));
  return { w, f, sent, smith, text, click, buildings, named, orders, apply, lose, kill, type, slabBuilding };
}

describe('T-1596 Add order asks whose name the slab bears', () => {
  it('by keys: the only dead dwarf is chosen already, the order\'s row says the name, and the slab placed sends the ghost off', () => {
    const t = setup('t1596-order-keys');
    const gloin = t.lose('Gloin Runepick');
    t.w.until(() => t.w.events('Lingered').length > 0, 6 * TICKS_PER_DAY);
    const mason = t.w.build('mason', t.w.index(14, 14, z), 'granite');
    t.w.spawnItem('raw_stone', 'granite', t.w.index(16, 18, z));
    t.w.step(1);
    t.f.workshopId = mason;
    t.f.openPanel('workshop');
    t.f.key(press('n'));
    t.type('memorial');
    expect(t.text()).toContain('For Gloin Runepick (has not left)');
    expect(t.text()).not.toContain('Quantity');
    t.f.key(press('Enter'));
    expect(t.sent.at(-1)).toMatchObject({ type: 'AddWorkOrder', order: { recipeId: 'make_memorial_slab', mode: 'once', remaining: 1, memorialDwarfId: gloin } });
    expect(t.text()).toContain('Memorial slab for Gloin Runepick');
    // One name, one slab: neither a second order nor a name on a blank one, and this one's count stands.
    expect(t.apply({ type: 'AddWorkOrder', workshopId: 0, order: { recipeId: 'make_memorial_slab', mode: 'once', remaining: 1, memorialDwarfId: gloin } })).toMatchObject({ ok: false });
    expect(t.apply({ type: 'NameSlab', itemId: t.w.spawnItem('memorial_slab', 'marble', t.w.index(24, 28, z)), dwarfId: gloin })).toEqual({ ok: false, reason: 'precondition_failed' });
    t.w.until(() => t.w.events('ItemCrafted').some((e) => e['recipeId'] === 'make_memorial_slab'), 2 * TICKS_PER_DAY);
    t.f.onEvents(t.w.events('WorkOrderCompleted'));
    t.f.openPanel('orders');
    expect(t.text()).toContain('Memorial slab for Gloin Runepick');
    // The builder takes the slab with the name, not the blank one.
    expect(t.apply({ type: 'PlaceBuilding', buildingType: 'memorial_slab', origin: t.w.index(24, 24, z), orientation: 0, materialChoice: null })).toEqual({ ok: true });
    t.w.until(() => t.w.events('LaidToRest').length > 0, 4 * TICKS_PER_DAY);
    expect(t.w.events('LaidToRest')[0]).toMatchObject({ dwarfId: gloin });
    t.w.until(() => t.w.readers.of<DwarvesReader>('10').lingerers().length === 0, 2 * TICKS_PER_DAY);
  });

  it('by mouse: of several, Enter asks whose, a click on the field steps through them, and the last is nobody\'s', () => {
    const t = setup('t1596-order-mouse');
    const first = t.lose('Gloin Runepick'), second = t.lose('Orm Ashbrow');
    t.f.openPanel('orders');
    t.click('[n]');
    t.type('memorial');
    expect(t.text()).toContain('whose name? (2 to choose from)');
    t.f.key(press('Enter'));
    expect(t.sent).toEqual([]);
    t.click('whose name?');
    expect(t.text()).toContain('For Gloin Runepick');
    t.click('Gloin Runepick');
    expect(t.text()).toContain('For Orm Ashbrow');
    t.click('[Enter] add');
    expect(t.sent.at(-1)).toMatchObject({ order: { memorialDwarfId: second } });
    // The other is the only one left; past it stands a blank slab, with its count again.
    t.f.key(press('n'));
    t.type('memorial');
    expect(t.text()).toContain('For Gloin Runepick');
    t.click('Gloin Runepick');
    expect(t.text()).toContain('nobody yet: a blank slab');
    expect(t.text()).toContain('Quantity');
    t.f.key(press('Enter'));
    expect(t.sent.at(-1)).not.toHaveProperty('order.memorialDwarfId');
    expect(t.orders().map((o) => o.memorialDwarfId)).toEqual([second, undefined]);
    expect(t.buildings.memorialFree(first)).toBe(true);
  });
});

describe('T-1596 a name is cut in a blank slab', () => {
  it('by keys on its own page: it says it has no name, [w] has the name cut, and the ghost goes', () => {
    const t = setup('t1596-blank-keys');
    const gloin = t.lose('Gloin Runepick');
    t.w.until(() => t.w.events('Lingered').length > 0, 6 * TICKS_PER_DAY);
    const slab = t.slabBuilding();
    t.w.step(1);
    t.f.openBuilding(slab);
    expect(t.text()).toContain('No name is cut in it, so it gives nobody rest. One can be cut.');
    t.f.key(press('w'));
    const itemId = t.buildings.get(slab)?.itemId ?? 0;
    expect(t.sent).toEqual([{ type: 'NameSlab', itemId, dwarfId: gloin }]);
    expect(t.text()).toContain('The name of Gloin Runepick is to be cut in it.');
    // Withdrawn, then ordered again; the order plays on from a save.
    t.f.key(press('w'));
    expect(t.buildings.slabCut(itemId)).toBeNull();
    t.f.key(press('w'));
    const later = roundTrip(t.w.game).game;
    expect(later.world.readers.of<BuildingsReader>('14').slabCut(itemId)).toMatchObject({ dwarfId: gloin });
    t.w.until(() => t.w.events('SlabNamed').length > 0, TICKS_PER_DAY);
    expect(t.w.events('SlabNamed')[0]).toMatchObject({ dwarfId: gloin, where: 'standing', byId: t.smith });
    expect(t.named(itemId)).toBe(gloin);
    t.w.until(() => t.w.events('LaidToRest').length > 0, TICKS_PER_DAY);
    expect(t.text()).toContain('Gloin Runepick');
    expect(t.text()).not.toContain('cut a name');
    t.w.until(() => t.w.readers.of<DwarvesReader>('10').lingerers().length === 0, 2 * TICKS_PER_DAY);
  });

  it('by mouse on its own page: of several dead it asks whose', () => {
    const t = setup('t1596-blank-mouse');
    t.lose('Gloin Runepick');
    const orm = t.lose('Orm Ashbrow');
    const slab = t.slabBuilding();
    t.w.step(1);
    t.f.openBuilding(slab);
    t.click('[w] cut a name');
    expect(t.text()).toContain('Whose name?');
    t.click('Orm Ashbrow');
    expect(t.sent).toEqual([{ type: 'NameSlab', itemId: t.buildings.get(slab)?.itemId, dwarfId: orm }]);
    t.w.until(() => t.w.events('Buried').some((e) => e['dwarfId'] === orm), TICKS_PER_DAY);
    // With nobody chosen, Esc leaves the choice and the page stays.
    expect(t.f.building.choosing).toBe(false);
  });

  it('in stock, from Look by [b] and by its button: the log says to place it', () => {
    const t = setup('t1596-stock');
    const gloin = t.lose('Gloin Runepick');
    const slab = t.w.spawnItem('memorial_slab', 'granite', t.w.index(24, 26, z));
    t.w.step(1);
    t.f.openTarget({ kind: 'item', id: slab });
    expect(t.text()).toContain('No name is cut in it');
    t.f.key(press('b'));
    expect(t.buildings.slabCut(slab)).toMatchObject({ dwarfId: gloin });
    t.click('[b] do not cut it');
    expect(t.buildings.slabCut(slab)).toBeNull();
    t.click('[b] cut a name');
    t.w.until(() => t.w.events('SlabNamed').length > 0, TICKS_PER_DAY);
    const log = new AnnouncementLog(strings, t.w.game.registry, t.f.ui);
    log.register(t.w.game.world.registrations.announcements);
    expect(lineText(log.announce(t.w.events('SlabNamed')[0]!, t.w.readers, t.w.tick)!.line, strings)).toBe('The name of Gloin Runepick is cut in a memorial slab. Place it [b > Furniture] to give rest.');
    expect(t.text()).toContain('Bears the name of Gloin Runepick. Place it');
    expect(t.w.events('Buried')).toEqual([]);
    t.slabBuilding(slab);
    t.w.until(() => t.w.events('Buried').some((e) => e['dwarfId'] === gloin), 20);
  });

  it('a dwarf buried meanwhile leaves the slab blank and takes the work order back', () => {
    const t = setup('t1596-buried');
    const gloin = t.lose('Gloin Runepick'), orm = t.lose('Orm Ashbrow');
    const slab = t.w.spawnItem('memorial_slab', 'granite', t.w.index(24, 26, z));
    const other = t.w.spawnItem('memorial_slab', 'granite', t.w.index(26, 26, z));
    t.apply({ type: 'SetLabor', dwarfId: t.smith, labor: 'crafts', on: false });
    expect(t.apply({ type: 'NameSlab', itemId: slab, dwarfId: gloin })).toEqual({ ok: true });
    expect(t.apply({ type: 'NameSlab', itemId: other, dwarfId: gloin })).toEqual({ ok: false, reason: 'precondition_failed' });
    expect(t.apply({ type: 'AddWorkOrder', workshopId: 0, order: { recipeId: 'make_memorial_slab', mode: 'once', remaining: 1, memorialDwarfId: orm } })).toEqual({ ok: true });
    for (const dwarfId of [gloin, orm]) t.w.game.world.emit({ type: 'Buried', dwarfId, name: '', coffinId: 1, tombTier: 'none' });
    for (const d of (t.w.game.world.scheduler.byId('14') as unknown as { burial: { dead: Map<number, { buried: boolean }> } }).burial.dead.values()) d.buried = true;
    t.w.step(12);
    expect(t.buildings.slabCut(slab)).toBeNull();
    expect(t.named(slab)).toBeUndefined();
    expect(t.orders()).toEqual([]);
    t.f.openTarget({ kind: 'item', id: slab });
    expect(t.text()).toContain('None of the dead waits for one.');
    expect(t.text()).not.toContain('[b] cut a name');
  });
});
