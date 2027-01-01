/** Play-test 74: what a hall played in ASCII was told wrongly, or was not told. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import { normalizeKey } from '@platform/input';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import { UNBURIED_DAYS } from '@systems/morale/constants';
import type { DwarvesReader } from '@systems/dwarves';
import type { JobsReader, JobsSystem } from '@systems/jobs';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { noWayText } from '@ui/messages';
import { DesignateTool } from '@ui/panels/designate';
import { StocksPanel } from '@ui/panels/stocks';
import { TRADE_CIVILIZATIONS } from '@ui/panels/civilizations';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { tree, typedChar, type TreeNode } from '@ui/widgets';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 2 * TICKS_PER_DAY });

function screenOf(w: TestWorld): { f: FortressScreen; sent: Command[]; sidebar: () => string } {
  const sent: Command[] = [];
  const layout = computeLayout(100, 60, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { sent.push(cmd); w.submit(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => layout, precondition: () => true, registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  const sidebar = (): string => { const s = surface(100, 60); f.draw(s); return s.lines().map((l) => l.split('│')[1] ?? '').join(' ').replace(/\s+/g, ' '); };
  return { f, sent, sidebar };
}

/** `n` dwarves dead where they stood, and the tick the last fell. */
function dead(w: TestWorld, n: number): number {
  const ids = Array.from({ length: n }, (_, k) => w.spawnDwarf({ at: w.index(20 + 4 * k, 20, Z) }));
  w.step(1);
  for (const dwarf of ids) {
    const hp = w.game.world.entities.get(dwarf, C.Body)!.parts[1]!.maxHp;
    w.game.world.emit({ type: 'DamageDealt', defenderId: dwarf, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
    w.until(() => w.events('CorpseCreated').some((e) => e['creatureId'] === dwarf), 30);
  }
  return w.tick;
}

describe('play-test 74', () => {
  it('an arrow key types nothing into a text field', () => {
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) expect(typedChar(normalizeKey(key))).toBeNull();
    expect(typedChar('ß')).toBe('ß');
  });

  it('the requests are found by words in any order, by the plural and by the kind of goods', () => {
    const w = world('p74-requests');
    const { f } = screenOf(w);
    f.openPanel('civilizations');
    f.civilizations.selected = TRADE_CIVILIZATIONS.indexOf('mountainhome');
    f.key(press('+'));
    const found = (text: string): string[] => {
      f.civilizations.filter.value = text;
      return [...f.civilizations.candidates(f.ctx)];
    };
    expect(found('iron bar')[0]).toBe('bar');
    expect(f.civilizations.candidateRequest(f.ctx)).toEqual({ itemType: 'bar', material: 'iron' });
    expect(found('bolts')).toContain('bolt');
    expect(found('food')).toEqual(expect.arrayContaining(['cheese', 'plant_food']));
    expect(found('iron cheese')).toEqual([]);
  });

  it('a smooth box says what is not rock and what is smooth already', () => {
    const w = world('p74-smooth');
    const granite = w.game.registry.table('materials').index('granite');
    const loam = w.game.registry.table('materials').index('loam');
    for (const [x, material] of [[10, granite], [11, loam], [12, granite]] as const) {
      w.game.world.services.terrain.setKind(w.index(x, 10, Z), TileKind.Wall, material);
      w.discover(w.index(x, 10, Z));
    }
    w.map.setFlag(w.index(12, 10, Z), TileFlag.Smoothed, true);
    const reasons = (kind: 'smooth' | 'engrave'): string[] => {
      const tool = new DesignateTool();
      tool.kind = kind;
      const may = (i: TileIndex, d: Designation): boolean => i === w.index(d === Designation.Smooth ? 10 : 12, 10, Z);
      return tool.plan({ map: w.readers.map, precondition: may }, { x: 10, y: 10, z: Z }, { x: 12, y: 10, z: Z }).skipped.map((r) => `${r.n} ${strings.get(r.reason)}`);
    };
    expect(reasons('smooth')).toEqual(['1 not rock', '1 already smooth']);
    expect(reasons('engrave')).toEqual(['2 not smooth yet']);
  });

  it('a deep row of a list with boxes keeps its name to read', () => {
    const leaf: TreeNode = { id: 'leaf', name: 'turnip wine ×20', children: [] };
    const forest: TreeNode[] = [{ id: 'a', name: 'food', children: [{ id: 'b', name: 'plant', children: [{ id: 'c', name: 'plant food', children: [leaf] }] }] }];
    const draw = (values: string): string[] => {
      const s = surface(30, 6);
      tree(s, { col: 0, row: 0, cols: 30, rows: 5 }, forest, { selected: 0, scroll: 0, expanded: new Set(['a', 'b', 'c']) }, () => 'none', {}, () => [values]);
      return s.lines();
    };
    // Count and value take 14 cells: two cells a level would leave "tu»".
    expect(draw('   20     120☼')[3]).toMatch(/^ {5}turni/);
    // With room for the name the steps stay two cells.
    expect(draw('20')[3]).toMatch(/^ {8}turnip/);
  });

  it('stacks of a type without quality are one row, whatever quality they hold', () => {
    const w = world('p74-stacks');
    for (const q of [0, 1, 2]) w.spawnItem('log', 'oak', w.index(30 + q, 30, Z), 5, q);
    const { f } = screenOf(w);
    const panel = new StocksPanel();
    const names: string[] = [];
    const walk = (nodes: Readonly<ReturnType<StocksPanel['visibleForest']>>): void => { for (const node of nodes) { if (/^oak \u00d7?|^oak$/.test(node.name)) names.push(node.name); else walk(node.children); } };
    walk(panel.visibleForest(f.ctx));
    expect(names).toEqual(['oak']);
  });

  it('the page of a fallen goblin does not say that it is made of skull', () => {
    const w = world('p74-corpse');
    const foe = w.spawnCreature('gloam_warrior', w.index(30, 30, Z), 'hostile');
    w.step(1);
    const hp = w.game.world.entities.get(foe, C.Body)!.parts[1]!.maxHp;
    w.game.world.emit({ type: 'DamageDealt', defenderId: foe, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 3 });
    w.until(() => w.events('CorpseCreated').length > 0, 60);
    const { f, sidebar } = screenOf(w);
    f.ctx.inspectItem?.(w.events('CorpseCreated')[0]!['id'] as EntityId);
    expect(sidebar()).toMatch(/Type +corpse/);
    expect(sidebar()).not.toMatch(/Material/);
  });

  it('at Calm the Military panel does not speak of locked doors', () => {
    const w = world('p74-cloth');
    const granite = w.game.registry.table('materials').index('granite');
    for (let x = 0; x < w.map.w; x += 1) if (x !== 40) w.game.world.services.terrain.setKind(w.index(x, 20, Z), TileKind.Wall, granite);
    const door = w.build('door', w.index(40, 20, Z), 'oak');
    w.build('hearth', w.index(40, 16, Z), 'granite');
    expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' }).ok).toBe(true);
    w.spawnDwarf({ at: w.index(38, 17, Z) });
    w.spawnItem('cloth', 'wool', w.index(46, 26, Z), 3);
    const { f, sidebar } = screenOf(w);
    f.openPanel('military');
    w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' });
    w.step(TICKS_PER_DAY / 2);
    expect(sidebar()).toContain('it lies outside the locked doors');
    // The alert is lowered while the game is paused: the doors open with the next tick.
    w.game.world.applyCommand({ type: 'SetAlert', level: 'calm' });
    expect(sidebar()).toContain('whoever bleeds behind the shut doors cannot be bandaged');
  });

  it('a job behind rock that is marked to be dug is told so, not to mark it', () => {
    const w = world('p74-marked');
    w.spawnDwarf({ at: w.index(8, 20, Z) });
    const granite = w.game.registry.table('materials').index('granite');
    for (let y = 18; y <= 22; y += 1) for (let x = 18; x <= 22; x += 1) if (x !== 20 || y !== 20) w.game.world.services.terrain.setKind(w.index(x, y, Z), TileKind.Wall, granite);
    for (let y = 17; y <= 23; y += 1) for (let x = 17; x <= 23; x += 1) w.discover(w.index(x, y, Z));
    w.step(2);
    const inner = w.index(20, 20, Z);
    w.map.setFlag(inner, TileFlag.Smoothed, false);
    const jobs = w.game.world.scheduler.byId('11') as JobsSystem;
    const job = { type: w.game.registry.table('jobTypes').index('smooth'), data: {}, target: { kind: 'tile', ref: inner }, id: 1 };
    const stub = { ...jobs, workersWithLabor: () => w.readers.of<DwarvesReader>('10').list(), standTiles: () => [inner], peek: () => undefined };
    const readers = new Proxy(w.readers, { get: (target, key) => key === 'of' ? (id: string) => id === '11' ? stub : target.of(id) : Reflect.get(target, key) as unknown }) as ReaderSet;
    const say = (): string | null => noWayText({ readers, registry: w.game.registry, strings }, job as never);
    expect(say()).toMatch(/^No path: undug rock lies at .* Dig through it: \[d\]\.$|^No path: undug rock .* and /);
    w.game.world.applyCommand({ type: 'Designate', kind: 'dig', priority: 5, tiles: [w.index(18, 20, Z), w.index(19, 20, Z), w.index(21, 20, Z), w.index(22, 20, Z), w.index(20, 19, Z), w.index(20, 18, Z), w.index(20, 21, Z), w.index(20, 22, Z)] });
    expect(say()).toMatch(/It is marked to be dug: this waits for the miners\.$/);
  });

  it('a filter that lets no job through says so', () => {
    const w = world('p74-jobs');
    const granite = w.game.registry.table('materials').index('granite');
    w.game.world.services.terrain.setKind(w.index(20, 20, Z), TileKind.Wall, granite);
    w.discover(w.index(20, 20, Z));
    const { f, sidebar } = screenOf(w);
    f.openPanel('jobs');
    expect(sidebar()).toContain('No jobs. Designate');
    w.game.world.applyCommand({ type: 'Designate', kind: 'dig', priority: 5, tiles: [w.index(20, 20, Z)] });
    w.until(() => w.readers.of<JobsReader>('11').list().length > 0, 200);
    f.jobs.filter.value = 'no such job';
    expect(sidebar()).toContain('No job matches the filter.');
  });

  it('training one of a row of animals says that it is one of them', () => {
    const w = world('p74-dogs');
    for (let k = 0; k < 3; k += 1) w.spawnTame('dog', w.index(30 + k, 30, Z));
    const { f, sent } = screenOf(w);
    f.openPanel('animals');
    const notes: string[] = [];
    const ctx = Object.assign(Object.create(f.ctx) as typeof f.ctx, { notice: (text: string) => { notes.push(text); } });
    f.animals.startTrain(ctx);
    expect(f.animals.finishTrain(ctx)).toMatchObject({ type: 'TrainAnimal', kind: 'war' });
    expect(notes).toEqual(['1 of 3 dogs will be trained for war.']);
    expect(sent).toEqual([]);
  });

  it('coffins placed or on order are counted for the dead who wait', () => {
    const w = world('p74-coffins');
    const died = dead(w, 2);
    const late = died + (UNBURIED_DAYS + 1) * TICKS_PER_DAY;
    const line = (tick: number): string | undefined => {
      const log = new AnnouncementLog(strings, w.game.registry);
      log.register(w.game.world.registrations.announcements);
      const done = log.unburiedAlert(w.readers, tick);
      return done === null ? undefined : lineText(done.line, strings);
    };
    expect(line(died + 200)).toMatch(/no coffin is free or in stock/);
    const mason = w.build('mason', w.index(60, 30, Z), 'granite');
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: { recipeId: 'make_coffin_stone', mode: 'once', count: 2 } })).toMatchObject({ ok: true });
    expect(line(died + 200)).toBe('! 2 dead wait for burial: 2 coffins are on order. Build [b > Furniture] sets each in a tomb when it is made.');
    for (const x of [40, 42]) expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'coffin', origin: w.index(x, 30, Z), orientation: 0, materialChoice: 'granite', priority: 5 } as never)).toMatchObject({ ok: true });
    expect(line(died + 200)).toBeUndefined();
    expect(line(late)).toBe('! 2 dead wait for burial: 2 coffins are placed and not built yet.');
  });

  it('a hall short of food and of drink is not told to take its brew down', () => {
    const w = world('p74-dry');
    for (let k = 0; k < 7; k += 1) w.spawnDwarf({ at: w.index(10 + k, 10, Z) });
    const still = w.build('still', w.index(30, 30, Z), 'granite');
    w.spawnItem('plant_food', 'sweetroot', w.index(40, 40, Z), 20);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: still, order: { recipeId: 'brew', mode: 'once', count: 5 } })).toMatchObject({ ok: true });
    const line = (): string | undefined => new AnnouncementLog(strings, w.game.registry).foodOrderAlert(w.readers, w.tick)?.line.text;
    expect(line()).toBe('Food is running low: 20 left, and the hall eats 49 a season. Drink is short too, so the brew drink order at Still #1 goes on taking food: farm, gather or buy more.');
    w.spawnItem('drink', 'ale', w.index(41, 40, Z), 20);
    expect(line()).toMatch(/\[o\] lower or remove it\.$/);
  });
});
