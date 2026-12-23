/**
 * T-1493: the raise spell and the risen (`25-runecraft.md` § Spells, § Summons, The risen, § Hexers,
 * The bone-caller; `13` § Corpses; `14` § Burial). The caller here is a hexer with a bone in its wand.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { C, type Creature, type Party } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { contentRegistry } from '@content/loader';
import { Compositor } from '@render/compositor';
import { Palette } from '@render/palette';
import type { BuildingsReader } from '@systems/buildings/reader';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items';
import type { MagicReader } from '@systems/magic';
import { BONECALLER_RUNE, MAX_SUMMONS_PER_CASTER, SUMMON_TICKS } from '@systems/magic/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { epitaphAt } from '@ui/epitaph';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const items = (w: TestWorld): ItemsReader => w.readers.of<ItemsReader>('13');
const magic = (w: TestWorld): MagicReader => w.readers.of<MagicReader>('25');
const buildings = (w: TestWorld): BuildingsReader => w.readers.of<BuildingsReader>('14');
const flat = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
const ctxOf = (w: TestWorld): TickContext =>
  (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId('17') as GameSystem);

function party(w: TestWorld, state: Party['state'] = 'engage'): EntityId {
  const id = w.game.world.entities.create('party');
  w.game.world.entities.add<Party>(id, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state, goalTile: w.index(20, 20, Z), goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 2,
  });
  return id;
}

/** A member with a bone in its wand and a bone-caller's rune, walled in so it stays where it is. */
function caller(w: TestWorld, partyId: EntityId, x: number, y: number): EntityId {
  const id = spawnHostileMember(w.game.world, registry, w.game.world.rngFor('18'), partyId, 'gloam_hexer', 'hexer', w.index(x, y, Z), 3, false);
  const e = w.game.world.entities;
  const wand = e.get(id, C.Equipment)!.weapon;
  e.add(wand, C.Item, { ...e.get(wand, C.Item)!, stone: registry.table('materials').index('bone') });
  e.add(id, C.Rune, { ...e.get(id, C.Rune)!, current: BONECALLER_RUNE * 1000 });
  for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const) w.carve(w.index(x + dx, y + dy, Z), TileKind.Fortification);
  return id;
}

/** A body of a species lying at a tile, as its death left it; the corpse item's id. */
function body(w: TestWorld, species: string, tile: TileIndex, before?: (id: EntityId) => void): EntityId {
  const id = species === 'dwarf' ? w.spawnDwarf({ at: tile }) : w.spawnCreature(species, tile, 'hostile:gloam');
  before?.(id);
  killCreature(ctxOf(w), id, 'killed');
  w.step(2);
  return w.events('CorpseCreated').at(-1)!['itemId'] as EntityId;
}

/** A dwarf the caller holds as its target, walled off so that nobody ends the scene. */
function prey(w: TestWorld, x: number, y: number): EntityId {
  const id = w.spawnDwarf({ at: w.index(x, y, Z) });
  for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const) w.carve(w.index(x + dx, y + dy, Z), TileKind.Fortification);
  return id;
}

const raised = (w: TestWorld): EntityId[] => w.events('Raised').map((e) => e['id'] as EntityId);

describe('T-1493 bone_raise', () => {
  it('a body in sight stands up in what it wore, of no party, and is on its feet a day at most', () => {
    const w = flat('t1493-raise');
    const e = w.game.world.entities;
    let cap = 0;
    const at = w.index(24, 20, Z);
    const corpse = body(w, 'gloam_warrior', at, (id) => {
      cap = w.spawnItem('cap', 'leather', at);
      e.add(id, C.Equipment, { weapon: 0, shield: 0, quiver: 0, armor: { head: cap, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 } });
      w.game.world.services.items?.attachToCarrier(cap, id);
    });
    expect(items(w).bodiesInTheOpen()).toBe(1);
    const c = caller(w, party(w), 20, 20);
    prey(w, 20, 26);
    w.until(() => raised(w).length > 0, 400);
    const [id] = raised(w) as [EntityId];
    expect(w.events('Raised')[0]).toMatchObject({ casterId: c, corpseItemId: corpse, dwarfId: 0, tile: at, first: true });
    expect(w.events('SpellCast')[0]).toMatchObject({ spellId: 'raise', targetId: 0, tile: at });
    expect(e.alive(corpse)).toBe(false);
    expect(e.get(id, C.Equipment)).toMatchObject({ weapon: 0, armor: { head: cap } });
    expect(e.get(id, C.Hostile)).toMatchObject({ partyId: 0, role: 'risen' });
    expect(e.get(id, C.Summoned)!.fadesAt).toBeLessThanOrEqual(w.tick + SUMMON_TICKS);
    expect(magic(w).risenOf(c)).toEqual([id]);
    expect(e.get(c, C.Rune)!.current).toBe((BONECALLER_RUNE - 3) * 1000);
    expect(items(w).bodiesInTheOpen()).toBe(0);
    // It walks for the nearest of the fortress.
    const friend = w.spawnDwarf({ at: w.index(40, 20, Z) });
    const start = w.readers.map.unpack(w.game.world.services.movement!.tileOf(id)).x;
    w.step(120);
    expect(e.alive(friend) && e.alive(id)).toBe(true);
    expect(w.readers.map.unpack(w.game.world.services.movement!.tileOf(id)).x, 'the only one it can reach is east').toBeGreaterThan(start);
    // A stranger leaves the risen row's bones.
    killCreature(ctxOf(w), id, 'killed');
    w.step(2);
    const left = w.events('RisenFell')[0]!;
    expect(left).toMatchObject({ id, dwarfId: 0, cause: 'killed' });
    expect(registry.table('items').byIndex(e.get(left['itemId'] as EntityId, C.Item)!.type)?.id).toBe('bone_pile');
    expect(e.get(cap, C.Item)).toMatchObject({ carriedBy: 0 });
    expect(w.events('CorpseCreated')).toHaveLength(1);
  });

  it('is cast by a party at grips or waiting, not by one on its way', () => {
    for (const [state, n] of [['approach', 0], ['loiter', 1]] as const) {
      const w = flat(`t1493-${state}`);
      body(w, 'gloam_warrior', w.index(24, 20, Z));
      const p = party(w, state);
      caller(w, p, 20, 20);
      prey(w, 20, 26);
      for (let i = 0; i < 60; i += 1) {
        w.game.world.entities.add<Party>(p, C.Party, { ...w.game.world.entities.get(p, C.Party)!, state });
        w.step(1);
      }
      expect(raised(w), state).toHaveLength(n);
    }
  });
});

describe('T-1493 bone_caps', () => {
  it('two at a time, four to a caller, and a rune spent is a caller done', () => {
    const w = flat('t1493-caps');
    for (let i = 0; i < 6; i += 1) body(w, 'gloam_warrior', w.index(22 + i % 3, 18 + i, Z));
    const c = caller(w, party(w), 20, 20);
    prey(w, 20, 26);
    w.step(300);
    expect(magic(w).risenOf(c)).toHaveLength(MAX_SUMMONS_PER_CASTER);
    for (let round = 0; round < 3; round += 1) {
      for (const id of magic(w).risenOf(c)) killCreature(ctxOf(w), id, 'killed');
      w.step(300);
    }
    expect(raised(w)).toHaveLength(4);
    expect(w.game.world.entities.get(c, C.Rune)!.current).toBeLessThan(3000);
    expect(items(w).raisableBodies()).toHaveLength(2);
  });
});

describe('T-1493 bone_not_raisable', () => {
  it('beasts, giants, the dead, bones, a child of the hall and what lies in a box stay down', () => {
    const w = flat('t1493-not');
    const tile = w.index(24, 20, Z);
    for (const species of ['dog', 'restless_dead', 'troll'].filter((s) => registry.table('creatures').index(s) > 0)) body(w, species, tile);
    const child = body(w, 'dwarf', tile);
    const e = w.game.world.entities;
    expect(items(w).raisableAt(child)).toBe(tile);
    e.add(child, C.Corpse, { ...e.get(child, C.Corpse)!, juvenile: true });
    const boxed = body(w, 'gloam_warrior', tile);
    e.add(boxed, C.Item, { ...e.get(boxed, C.Item)!, containerId: child });
    expect(items(w).raisableBodies()).toEqual([]);
    const warrior = body(w, 'gloam_warrior', tile);
    expect(items(w).raisableBodies()).toEqual([warrior]);
    w.until(() => items(w).raisableAt(warrior) < 0, 40 * TICKS_PER_DAY);
    expect(items(w).raisableBodies(), 'bones are past it').toEqual([]);
  });
});

describe('T-1493 bone_caller_dies', () => {
  const scene = (seed: string): { w: TestWorld; c: EntityId; id: EntityId } => {
    const w = flat(seed);
    body(w, 'gloam_warrior', w.index(24, 20, Z));
    const c = caller(w, party(w), 20, 20);
    prey(w, 20, 26);
    w.until(() => raised(w).length > 0, 400);
    return { w, c, id: raised(w)[0] as EntityId };
  };

  it.each([
    ['caller_died', (w: TestWorld, c: EntityId) => { killCreature(ctxOf(w), c, 'killed'); }],
    ['caller_caged', (w: TestWorld, c: EntityId) => {
      const e = w.game.world.entities;
      e.add<Creature>(c, C.Creature, { ...e.get(c, C.Creature)!, cagedIn: w.spawnItem('cage', 'iron', w.index(50, 50, Z)) });
    }],
    ['caller_left', (w: TestWorld, c: EntityId) => { w.game.world.entities.destroy(c); }],
  ] as const)('%s: what it raised falls within the hour, and it is said once', (reason, end) => {
    const { w, c, id } = scene(`t1493-${reason}`);
    const wand = w.game.world.entities.get(c, C.Equipment)!.weapon;
    end(w, c);
    w.step(TICKS_PER_HOUR + 2);
    expect(w.game.world.entities.alive(id)).toBe(false);
    expect(w.events('RisenReleased')).toEqual([expect.objectContaining({ casterId: c, count: 1, reason })]);
    expect(w.events('RisenFell').map((e) => e['cause'])).toEqual(['faded']);
    if (reason === 'caller_died') {
      expect(w.game.world.entities.get(wand, C.Item)).toMatchObject({ stoneSplit: true });
      expect(magic(w).spellOf(wand)).toBeUndefined();
    }
  });
});

describe('T-1493 bone_dwarf', () => {
  it('a dwarf raised cannot be buried, and leaves its own bones, with its name, that can', () => {
    const w = flat('t1493-dwarf');
    const at = w.index(24, 20, Z);
    let dwarf = 0;
    const corpse = body(w, 'dwarf', at, (id) => { dwarf = id; });
    const e = w.game.world.entities;
    const { dwarfName, diedTick } = e.get(corpse, C.Corpse)!;
    const c = caller(w, party(w), 20, 20);
    prey(w, 20, 26);
    w.until(() => raised(w).length > 0, 400);
    const [id] = raised(w) as [EntityId];
    expect(w.events('Raised')[0]).toMatchObject({ dwarfId: dwarf, name: dwarfName });
    expect(e.get(id, C.Creature)!.name).toBe(dwarfName);
    expect(e.get(id, C.Risen)).toMatchObject({ dwarfId: dwarf, name: dwarfName, diedTick });
    expect([buildings(w).walks(dwarf), buildings(w).memorialEligible(dwarf)]).toEqual([true, false]);
    killCreature(ctxOf(w), c, 'killed');
    w.step(TICKS_PER_HOUR + 2);
    const left = w.events('RisenFell')[0]!['itemId'] as EntityId;
    expect(e.get(left, C.Corpse)).toMatchObject({ dwarfName, diedTick });
    expect(registry.table('items').byIndex(e.get(left, C.Item)!.type)?.id).toBe('skeleton');
    expect(buildings(w).walks(dwarf)).toBe(false);
    expect(buildings(w).deadOf(left)).toBe(dwarf);
    expect(items(w).raisableAt(left), 'bones are not raised twice').toBe(-1);
    // The hall buries them, and the epitaph is the dwarf's own, of its first death.
    const coffin = w.build('coffin', w.index(30, 20, Z), 'granite');
    w.spawnDwarf({ at: w.index(32, 20, Z) });
    w.until(() => buildings(w).remembered().length > 0, 1500);
    expect(buildings(w).remembered()).toEqual([expect.objectContaining({ dwarfId: dwarf, name: dwarfName, coffinId: coffin,
      facts: expect.objectContaining({ tick: diedTick, cause: 'killed', profession: expect.any(String), trait: expect.any(String) }) })]);
    expect(epitaphAt(w.readers, registry, new Strings(registry), coffin)).toMatch(new RegExp(`^${dwarfName}\\. .*Died of wounds, Year 1\\.`));
  });
});

describe('T-1493 bone_hall_cannot', () => {
  it('no recipe makes the wand, and a dwarf that holds a whole one casts nothing', () => {
    const spells = registry.table<{ id: string; stone: string; wielder?: string }>('spells').rows.filter((r) => r?.wielder === 'hostile');
    expect(spells.map((r) => r.id)).toEqual(['raise']);
    expect(JSON.stringify(registry.table('recipes').rows)).not.toContain('raise');
    const w = flat('t1493-hall');
    const e = w.game.world.entities;
    const dwarf = w.spawnDwarf({ at: w.index(20, 20, Z), skills: { runecraft: 10 } });
    const wand = w.spawnItem('wand', 'oak', w.index(20, 20, Z));
    e.add(wand, C.Item, { ...e.get(wand, C.Item)!, stone: registry.table('materials').index('bone') });
    w.items.attachToCarrier(wand, dwarf);
    e.add(dwarf, C.Equipment, { ...e.get(dwarf, C.Equipment)!, weapon: wand });
    e.add(dwarf, C.Rune, { current: 50_000, max: 50_000 } as never);
    expect(magic(w).spellOf(wand)?.id).toBe('raise');
    expect(magic(w).canCast(dwarf)).toBe(false);
  });
});

describe('T-1493 the risen on the glyph map', () => {
  it('Z in red, a dwarf ☻ in the bright one; the tile flashes for the frame of the raising', () => {
    const w = flat('t1493-glyph');
    w.step(12 * TICKS_PER_HOUR);
    const palette = new Palette(registry);
    const compositor = new Compositor({ registry, palette });
    const at = (tile: TileIndex, frame = 4): { glyph: number; fg: number; bg: number } => {
      const p = w.readers.map.unpack(tile);
      return compositor.compose(w.readers, { camX: p.x, camY: p.y, z: p.z, sidebarOpen: false, cursor: null, animFrame: frame }, 3, 8).get(0, 0);
    };
    const [stranger, dwarf] = [w.index(20, 20, Z), w.index(24, 20, Z)];
    w.spawnCreature('risen', stranger, 'hostile:gloam');
    const id = w.spawnCreature('risen', dwarf, 'hostile:gloam');
    w.game.world.entities.add(id, C.Creature, { ...w.game.world.entities.get(id, C.Creature)!, name: 'Orm Ashbrow' });
    const plain = at(stranger);
    expect([plain.glyph, plain.fg]).toEqual(['Z'.charCodeAt(0), palette.color('hostile')]);
    expect([at(dwarf).glyph, at(dwarf).fg]).toEqual([2, palette.color('hostile_bright')]);
    compositor.onEvents([{ type: 'Raised', tile: stranger } as never], 4);
    expect(at(stranger)).toMatchObject({ glyph: plain.glyph, fg: palette.color('grave_red'), bg: palette.color('bone_white') });
    expect(at(stranger, 5)).toEqual(plain);
  });
});

describe('T-1493 bone_save', () => {
  it('a raising in the middle goes on the same after a save and a load', () => {
    const w = flat('t1493-save');
    body(w, 'dwarf', w.index(24, 20, Z));
    caller(w, party(w), 20, 20);
    prey(w, 20, 26);
    w.spawnDwarf({ at: w.index(34, 20, Z) });
    w.until(() => raised(w).length > 0, 400);
    w.step(10);
    const again = roundTrip(w.game).game;
    w.game.step(200);
    again.step(200);
    expect(again.hash()).toBe(w.hash());
  });
});
