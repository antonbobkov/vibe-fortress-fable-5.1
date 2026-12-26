/**
 * T-1633 (play-test 43, finding 8): seven small lines about a war that misled. A placement says the room it shuts off
 * and the burial line tells a shut coffin from a missing one; Orders says which end of a priority is first; a party that
 * lies senseless is not "leaving"; the rest of a theft is of kinds; Stocks sends nothing to the depot that is worn; a
 * stair broken by a blast is told when it cuts the halls; and a wall on a stair points at the hatch.
 */
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import { computeLayout } from '@render/cellbuffer';
import type { ItemCore } from '@systems/items';
import { UNBURIED_DAYS } from '@systems/morale/constants';
import type { TerrainSystem } from '@systems/terrain';
import { spawnHostileMember } from '@systems/threats/parties';
import { blockedText } from '@ui/messages';
import { partyActiveText, stolenGoodsText } from '@ui/raid-lines';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { keymap, press, strings } from './ui-fixture';

const TOP = FLAT_TEST_SURFACE_Z;
const Z = TOP - 7;

/** A hall cut in the rock, x 30..50, y 40..44, with its hearth and a dwarf; the log listens from the start. */
function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(30, 40, Z, 21, 5);
  for (let x = 29; x <= 56; x += 1) for (let y = 39; y <= 45; y += 1) w.discover(w.index(x, y, Z));
  w.build('hearth', w.index(34, 42, Z), 'granite');
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { w.submit(cmd); },
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(160, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  const screen = new FortressScreen(host, keymap, strings);
  const dain = w.spawnDwarf({ at: w.index(36, 41, Z), name: 'Dain Pinehammer' });
  w.step(1);
  w.game.world.onEvents((batch) => screen.onEvents(batch));
  const arm = (key: string, id: string): void => {
    screen.openPanel('build');
    screen.build.choose(key);
    screen.build.list.selected = screen.build.rows(screen.ctx).findIndex((row) => row.id === id);
    expect(screen.build.list.selected).toBeGreaterThanOrEqual(0);
    screen.build.arm();
  };
  return { w, screen, dain, arm, texts: (): string[] => screen.log.lines.map((l) => l.text) };
}

describe('T-1633 a coffin in the doorway of a tomb', () => {
  /** A tomb of 3 by 3 east of the hall, one tile of doorway at (51, 42). */
  function tomb(seed: string) {
    const f = hall(seed);
    f.w.digRoom(51, 42, Z, 1, 1);
    f.w.digRoom(52, 41, Z, 3, 3);
    const tiles = [52, 53, 54].flatMap((x) => [41, 42, 43].map((y) => f.w.index(x, y, Z)));
    f.w.zone('tomb', tiles);
    f.w.step(1);
    return f;
  }

  it('the placement says it shuts the tomb off, on the status row and in the log, and is done all the same', () => {
    const f = tomb('t1633-doorway');
    f.arm('f', 'coffin');
    f.screen.place({ x: 53, y: 42, z: Z });
    expect(f.texts().some((t) => t.includes('shuts off'))).toBe(false);
    f.screen.place({ x: 51, y: 42, z: Z });
    expect(f.screen.statusRow2()).toMatch(/shuts off Tomb #1/);
    expect(f.screen.log.lines.at(-1)).toMatchObject({ severity: 'alert' });
    expect(f.screen.log.lines.at(-1)?.text).toMatch(/shuts off Tomb #1 at \(52,41,z25\)/);
  });

  it('the burial line tells the coffins no one can reach from those missing', () => {
    const f = tomb('t1633-shut');
    const inside = f.w.build('coffin', f.w.index(54, 42, Z), 'granite');
    const dead = f.w.spawnDwarf({ at: f.w.index(40, 41, Z), name: 'Asa Forgehall' });
    f.w.step(1);
    const hp = f.w.game.world.entities.get(dead, C.Body)!.parts[1]!.maxHp;
    f.w.game.world.emit({ type: 'DamageDealt', defenderId: dead, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
    // The doorway shut before the body can be carried in.
    const shut = f.w.build('coffin', f.w.index(51, 42, Z), 'granite');
    const b = f.w.game.world.entities.get(shut, C.Building)!;
    f.w.game.world.entities.add(shut, C.Building, { ...b, settings: { ...b.settings, occupantId: 999 } });
    f.w.until(() => f.w.events('CorpseCreated').length > 0, 30);
    f.w.step(2);
    const said = f.screen.log.unburiedAlert(f.w.readers, f.w.tick + UNBURIED_DAYS * TICKS_PER_DAY + 10);
    expect(said?.line.text).toBe('1 dead dwarf waits for burial and 1 coffin stands empty where no one can reach, at (54,42,z25): the coffin at (51,42,z25) stands in the way.');
    expect(said?.line.subject).toBe(inside);
    // Two dead and the one shut coffin: the missing one is asked for, and the shut one told beside it.
    const other = f.w.spawnDwarf({ at: f.w.index(42, 41, Z), name: 'Una Coalmark' });
    f.w.step(1);
    f.w.game.world.emit({ type: 'DamageDealt', defenderId: other, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
    f.w.until(() => f.w.events('CorpseCreated').length > 1, 30);
    f.w.step(2);
    expect(f.screen.log.unburiedAlert(f.w.readers, f.w.tick + UNBURIED_DAYS * TICKS_PER_DAY + 10)?.line.text)
      .toMatch(/^2 dead wait for burial: Tomb #1 is full\. .* 1 coffin stands empty where no one can reach, at \(54,42,z25\): the coffin at \(51,42,z25\) stands in the way\.$/);
  });
});

describe('T-1633 a stair broken by a blast', () => {
  /** A shaft of stairs from the hall down two levels to a lower hall, and a second one when `two`. */
  function stairs(seed: string, two: boolean) {
    const f = hall(seed);
    f.w.digRoom(40, 40, Z - 3, 11, 5);
    for (const x of two ? [44, 50] : [44]) {
      f.w.carve(f.w.index(x, 42, Z), TileKind.StairsDown);
      f.w.carve(f.w.index(x, 42, Z - 1), TileKind.StairsUpDown);
      f.w.carve(f.w.index(x, 42, Z - 2), TileKind.StairsUpDown);
      f.w.carve(f.w.index(x, 42, Z - 3), TileKind.StairsUp);
    }
    for (let z = Z - 3; z <= Z; z += 1) for (let x = 29; x <= 51; x += 1) for (let y = 39; y <= 45; y += 1) f.w.discover(f.w.index(x, y, z));
    f.w.step(2);
    return f;
  }
  const blast = (w: TestWorld, z: number): void => {
    const { world } = w.game;
    const ctx = {
      tick: world.calendar.tick, world, registry: world.registry, readers: world.readers, emit: (e: GameEvent) => world.emit(e),
      rng: world.rngFor('03'), jobs: world.services.jobs, spawn: world.services.spawn, terrain: world.services.terrain,
    } as unknown as TickContext;
    (world.scheduler.byId('03') as TerrainSystem).core.blast({ centre: w.index(44, 42, z), shape: { kind: 'cube' }, strength: 1, cause: 'trap', byId: 0 }, ctx);
    w.step(2);
  };

  it('is told when no other way joins the halls', () => {
    const f = stairs('t1633-stair', false);
    blast(f.w, Z - 1);
    expect(f.texts().filter((t) => t.includes('broken the stair'))).toEqual([
      'The blast has broken the stair at (44,42,z25): the halls below it are cut off from those above.',
    ]);
  });

  it('is no news with another stair beside it', () => {
    const f = stairs('t1633-two', true);
    blast(f.w, Z - 1);
    expect(f.w.events('StairsBlown')).toHaveLength(1);
    expect(f.texts().some((t) => t.includes('broken the stair'))).toBe(false);
  });
});

describe('T-1633 the panels', () => {
  it('a wall on a stair names the hatch that shuts it', () => {
    const f = hall('t1633-wall');
    f.w.carve(f.w.index(44, 42, Z), TileKind.StairsUpDown);
    f.w.carve(f.w.index(44, 42, Z - 1), TileKind.StairsUp);
    for (const z of [Z, Z - 1]) f.w.discover(f.w.index(44, 42, z));
    f.w.step(1);
    f.arm('c', 'wall');
    const said = (z: number): string | null => blockedText(f.screen.ctx, 'wall', f.screen.build.ghost(f.screen.ctx, { x: 44, y: 42, z })!);
    expect(said(Z)).toBe('cannot stand on a stair: a locked hatch [b > Furniture] shuts it');
    expect(said(Z - 1)).toBe('cannot stand on a stair: a locked hatch [b > Furniture] on its upper end shuts it');
  });

  it('a party that lies senseless is told so, and not as leaving', () => {
    const w = new TestWorld({ seed: 't1633-down', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const { entities } = w.game.world;
    const partyId = entities.create('party');
    entities.add(partyId, C.Party, { civ: 'gloam', purpose: 'ambush', members: [], leaderId: 0, state: 'retreat', goalTile: 0, goalEntity: 0,
      arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 3 });
    const members = [0, 1, 2].map((k) => spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'gloam_warrior', 'warriors', w.index(20 + k, 20, TOP), 1, false));
    const party = entities.get(partyId, C.Party) as Party;
    party.leaderId = members[0] as EntityId;
    for (const m of members) (entities.get(m, C.Hostile) as { stealthed: boolean }).stealthed = false;
    const text = (): string => partyActiveText(strings, w.game.registry, w.readers, party);
    const lay = (id: EntityId): void => { const body = entities.get(id, C.Body); if (body !== undefined) body.conscious = false; };
    expect(text()).toMatch(/leaving$/);
    members.slice(1).forEach(lay);
    expect(text()).toMatch(/leaving$/);
    lay(members[0] as EntityId);
    expect(text()).toMatch(/3, unconscious$/);
  });

  it('what a theft does not list is counted in kinds', () => {
    const goods = ['log', 'bar', 'plank', 'barrel', 'bed'].map((name) => ({ name, plural: `${name}s`, n: 12 }));
    expect(stolenGoodsText(strings, goods)).toMatch(/^60 goods: .* and 2 more kinds$/);
    expect(stolenGoodsText(strings, goods.slice(0, 4))).toMatch(/^48 goods: .* and 1 more kind$/);
  });

  it('Orders says which end of the priorities is first', () => {
    expect(strings.get('ui.orders.priority', { n: 5 })).toBe('[p] priority 5 (1 first)');
  });

  it('Stocks marks nothing worn for the depot, and says why', async () => {
    const g = new Game({ canvas: new MockCanvas(), seed: 't1633-worn', registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
    await g.start({ embark: 'default' });
    const { world, readers } = g.host;
    const core = world.services.items as ItemCore;
    const table = g.host.headless.registry;
    const dwarf = world.entities.with(C.Brain)[0] as EntityId;
    const at = readers.map.index(40, 30, g.ui.z);
    const cloak = (): EntityId => core.create(table.table('items').index('cloak'), table.table('materials').index('wool_cloth'), at);
    const worn = [cloak(), cloak()];
    for (const id of worn) core.attachToCarrier(id, dwarf);
    g.host.step(1);
    const panel = g.fortress.stocks;
    panel.startDepot(1);
    g.fortress.openPanel('stocks');
    panel.filter.value = 'cloak';
    while (panel.selectedNode(g.fortress.ctx) === null) panel.move(1, g.fortress.ctx);
    g.fortress.key(press('Space'));
    expect(panel.depotChosen.size).toBe(0);
    expect(g.fortress.statusRow2()).toMatch(/^None picked, \d+ carried: what dwarves wear or carry cannot go to the depot\.$/);
    const spare = cloak();
    g.host.step(1);
    g.fortress.key(press('Space'));
    expect([...panel.depotChosen]).toEqual([spare]);
  });
});
