/**
 * The hunt of 2026-12-29, the last: a list of dwarves left open while time runs. One of them dies, the rows
 * under it move up, and `Enter` must still take the dwarf the cursor was put on (24 § Input model).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { ArtifactDesign } from '@core/artifacts';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { killCreature } from '@systems/health/tick';
import type { ItemsSystem } from '@systems/items';
import type { CombatReader } from '@systems/combat';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;
const LAYOUT = computeLayout(120, 60, true);
const NAMES = ['Asa Forgehall', 'Bera Oakhand', 'Dagny Coalbeard', 'Eir Stonebrow', 'Finn Marblefoot'];

function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const dwarves = NAMES.map((name, k) => w.spawnDwarf({ at: w.index(20 + k, 30, Z), name }));
  const sent: Command[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { sent.push(cmd); w.game.world.applyCommand(cmd); },
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => LAYOUT, precondition: () => true, registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  const lines = (): string[] => { const s = surface(120, 60); f.draw(s); return s.lines(); };
  const text = (): string => lines().join('\n');
  const keys = (...all: string[]): void => { for (const k of all) f.key(press(k)); };
  const click = (words: string): void => {
    const all = lines();
    const row = all.findIndex((l) => l.includes(words, LAYOUT.sidebar?.col));
    expect(row, words).toBeGreaterThanOrEqual(0);
    f.pointerDown({ col: (all[row] as string).indexOf(words, LAYOUT.sidebar?.col), row, button: 0, shift: false, ctrl: false, alt: false, meta: false });
  };
  const dies = (id: EntityId): void => {
    killCreature((w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('17')), id, 'killed');
    w.step(1);
  };
  return { w, f, dwarves, sent, lines, text, keys, click, dies };
}

describe('a list of dwarves left open while one of them dies', () => {
  it('Military, [a] add: the dwarf the cursor was on joins the squad, not the one who moved up into the row', () => {
    const h = hall('last-pick-add');
    h.w.game.world.applyCommand({ type: 'CreateSquad', name: 'The Axes' });
    h.f.openPanel('military');
    h.keys('a', 'ArrowDown', 'ArrowDown');
    h.text();
    h.dies(h.dwarves[0] as EntityId);
    h.text();
    h.keys('Enter');
    expect(h.sent.at(-1)).toMatchObject({ type: 'SetSquadMembers', members: [h.dwarves[2]] });
  });

  it('Military, [r] remove: the member the cursor was on leaves', () => {
    const h = hall('last-pick-remove');
    h.w.game.world.applyCommand({ type: 'CreateSquad', name: 'The Axes' });
    const squad = h.w.readers.of<CombatReader>('16').squads()[0]!;
    h.w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: squad.id, members: h.dwarves });
    h.f.openPanel('military');
    h.keys('r', 'ArrowDown', 'ArrowDown');
    h.text();
    h.dies(h.dwarves[1] as EntityId);
    h.keys('Enter');
    expect(h.sent.at(-1)).toMatchObject({ type: 'SetSquadMembers', members: [h.dwarves[0], h.dwarves[3], h.dwarves[4]] });
  });

  it('Units, [t] title: the chooser closes when its dwarf dies, and the title goes to nobody else', () => {
    const h = hall('last-pick-title');
    h.f.openPanel('units');
    h.keys('ArrowDown', 't');
    expect(h.text()).toContain('Title for Bera Oakhand');
    h.dies(h.dwarves[1] as EntityId);
    h.keys('Enter');
    expect(h.sent).toEqual([]);
    expect(h.text()).not.toContain('Title for');
  });

  it('a coffin\'s owner: it is kept for the dwarf the cursor was on', () => {
    const h = hall('last-pick-coffin');
    const coffin = h.w.build('coffin', h.w.index(30, 30, Z), 'granite');
    h.f.building.open(coffin);
    h.f.openPanel('building');
    h.keys('w', 'ArrowDown', 'ArrowDown', 'ArrowDown');
    h.text();
    h.dies(h.dwarves[0] as EntityId);
    h.keys('Enter');
    expect(h.sent.at(-1)).toEqual({ type: 'AssignCoffin', coffinId: coffin, dwarfId: h.dwarves[2] });
  });

  it('a workshop\'s worker: it is given to the dwarf the cursor was on', () => {
    const h = hall('last-pick-worker');
    const shop = h.w.build('carpenter', h.w.index(30, 30, Z), 'granite');
    h.w.step(1);
    h.f.openBuilding(shop);
    h.keys('w', 'ArrowDown', 'ArrowDown', 'ArrowDown');
    const on = /[►▸] [●○] (\w+)/.exec(h.text())?.[1];
    expect(on).toBeDefined();
    const above = h.f.orders.workerRows(h.f.ctx, shop)[1]?.dwarfId as EntityId;
    h.dies(above);
    h.keys('Enter');
    expect(h.sent.at(-1)).toEqual({ type: 'SetWorkshopWorker', workshopId: shop, dwarfId: h.dwarves.find((id) => h.w.readers.entities.get(id, C.Creature)?.name.startsWith(on as string)) });
  });

  it('an artifact\'s bearer: it goes to the dwarf the cursor was on', () => {
    const h = hall('last-pick-bearer');
    const core = (h.w.game.world.scheduler.byId('13') as ItemsSystem).core;
    const design: ArtifactDesign = { type: 'great_axe', material: 'bronze', traits: ['old_edge'], name: 'Stormfell' };
    const axe = core.layArtifact(design, 1, h.w.index(26, 30, Z), { road: 'vault', how: 'vault' });
    h.f.openTarget({ kind: 'item', id: axe });
    h.text();
    h.keys('b', 'ArrowDown', 'ArrowDown');
    expect(h.text()).toMatch(/► Dagny Coalbeard/);
    h.dies(h.dwarves[0] as EntityId);
    expect(h.text()).toMatch(/► Dagny Coalbeard/);
    h.keys('Enter');
    expect(h.sent.at(-1)).toEqual({ type: 'SetBearer', itemId: axe, dwarfId: h.dwarves[2] });
  });

  it('a slab\'s name: another of the dead buried meanwhile, the name the cursor was on is cut', () => {
    const h = hall('last-pick-slab');
    for (const id of h.dwarves.slice(0, 3)) {
      h.dies(id);
      h.w.until(() => h.w.events('CorpseCreated').some((e) => e['creatureId'] === id), 60);
      const corpse = h.w.events('CorpseCreated').find((e) => e['creatureId'] === id)?.['id'] as EntityId;
      h.w.game.world.services.items?.destroy(corpse, 'burned');
      h.w.step(1);
    }
    const slab = (): EntityId => h.w.spawnItem('memorial_slab', 'granite', h.w.index(24, 26, Z));
    const [one, other] = [h.w.build('memorial_slab', h.w.index(24, 24, Z), 'granite', 0, slab()), slab()];
    h.f.building.open(one);
    h.f.openPanel('building');
    h.keys('w');
    const rows = (): string[] => h.f.building.lines(h.f.ctx).filter((l) => l.run !== undefined).map((l) => l.id);
    const [first, second] = rows();
    h.keys('ArrowDown');
    h.text();
    // Another slab is ordered cut for the first of the names: it leaves the list.
    expect(h.w.game.world.applyCommand({ type: 'NameSlab', itemId: other, dwarfId: Number(first?.slice(5)) })).toEqual({ ok: true });
    expect(rows()).not.toContain(first);
    h.keys('Enter');
    expect(h.sent.at(-1)).toMatchObject({ type: 'NameSlab', dwarfId: Number(second?.slice(5)) });
  });
});

describe('Animals: a name half typed', () => {
  it('goes to the animal it was begun for, though that one died meanwhile and another stands in its row', () => {
    const h = hall('last-name-dies');
    const dog = h.w.spawnTame('dog', h.w.index(10, 10, Z));
    h.w.game.world.applyCommand({ type: 'NameAnimal', animalId: dog, name: 'Bramble' });
    const other = h.w.spawnTame('dog', h.w.index(12, 10, Z));
    h.w.game.world.applyCommand({ type: 'NameAnimal', animalId: other, name: 'Crag' });
    h.w.step(1);
    h.f.openPanel('animals');
    h.text();
    expect(h.f.animals.selected(h.f.ctx)).toBe(dog);
    h.keys('n', 'x');
    h.dies(dog);
    h.text();
    h.keys('Enter');
    expect(h.sent.filter((c) => c.type === 'NameAnimal' && c['animalId'] === other)).toEqual([]);
    expect(h.w.readers.entities.get(other, C.Creature)?.name).toBe('Crag');
  });

  it('ends when another row is clicked, and when no animal is left to draw the field for', () => {
    const h = hall('last-name-click');
    const pets = ['Bramble', 'Crag'].map((name, k) => {
      const id = h.w.spawnTame('dog', h.w.index(10 + k, 10, Z));
      h.w.game.world.applyCommand({ type: 'NameAnimal', animalId: id, name });
      return id;
    });
    h.w.step(1);
    h.f.openPanel('animals');
    h.keys('n', 'x');
    h.click('Crag');
    expect(h.f.animals.name.focused).toBe(false);
    h.keys('n');
    expect(h.f.animals.name).toMatchObject({ focused: true, value: 'Crag' });
    for (const id of pets) h.dies(id);
    h.text();
    expect(h.f.animals.name.focused).toBe(false);
  });
});

describe('the Build list left open while a study is worked out', () => {
  it('the building in hand stays the one chosen, not the one that moved into its row', () => {
    const h = hall('last-pick-build');
    h.w.studies();
    h.w.build('mason', h.w.index(30, 30, Z));
    h.w.step(1);
    h.f.openPanel('build');
    h.f.build.choose('w');
    h.f.build.list.selected = h.f.build.rows(h.f.ctx).findIndex((r) => r.id === 'mason');
    h.keys('Enter');
    h.text();
    expect(h.f.build.active).toBe(true);
    h.w.completeStudy('ws_craftdwarf');
    h.w.step(1);
    expect(h.f.build.rows(h.f.ctx).map((r) => r.id)).toContain('craftdwarf');
    expect(h.f.build.current(h.f.ctx)?.id).toBe('mason');
  });
});
