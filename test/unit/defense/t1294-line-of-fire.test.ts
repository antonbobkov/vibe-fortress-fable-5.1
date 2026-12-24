/**
 * T-1294: the line of fire. 19 looks at what the hostile shooters in sight can shoot into; a
 * fortress path pays for those tiles, a sheltering civilian's retreat tile is one out of them, and a
 * civilian is offered no job worked under fire. Without a shooter nothing changes.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Equipment } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { DefenseReader } from '@systems/defense';
import { FIRE_LINE_REFRESH_TICKS } from '@systems/defense/constants';
import { retreatTile } from '@systems/defense/retreat';
import type { ItemsReader } from '@systems/items';
import { assignHostileSkills } from '@systems/threats/gear';
import { Compositor } from '@render/compositor';
import { Palette } from '@render/palette';
import { partyDoingWords } from '@ui/raid-lines';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from '../ui/ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

function arena(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

/** Hand `id` a launcher and its ammunition, carried and owned. */
function arm(w: TestWorld, id: EntityId): void {
  const p = w.game.world.entities.get(id, C.Position)!;
  const at = w.index(p.x, p.y, p.z);
  const bow = w.spawnItem('bow', 'yew', at, 1, 1);
  const shots = w.spawnItem('arrow', 'oak', at, 25, 1);
  for (const item of [bow, shots]) {
    w.game.world.services.items?.attachToCarrier(item, id);
    w.game.world.services.items?.setOwner(item, id);
  }
  const old = w.game.world.entities.get(id, C.Equipment);
  const eq: Equipment = {
    weapon: bow, shield: 0,
    armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: old?.clothing ?? { body: 0, legs: 0, feet: 0, over: 0 }, quiver: shots,
  };
  w.game.world.entities.add(id, C.Equipment, eq);
}

function archer(w: TestWorld, x: number, y: number): EntityId {
  const id = w.spawnCreature('gloam_archer', w.index(x, y, Z), 'hostile:gloam');
  assignHostileSkills(w.game.world.entities, w.game.registry, id, 4, false);
  // A raid member, as 18 spawns one; with no party of its own it stands where it is.
  w.game.world.entities.add(id, C.Hostile, { partyId: 0, role: 'archer', behaviorState: 'wait', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
  arm(w, id);
  return id;
}

const defense = (w: TestWorld): DefenseReader => w.readers.of<DefenseReader>('19');

describe('T-1294 the line of fire', () => {
  it('19 marks the tiles an archer in sight can shoot into, not those behind a wall, and none once it is gone', () => {
    const w = arena('t1294-fire-line');
    // A wall two tiles south of the archer hides the tiles behind it.
    w.carve(w.index(40, 42, Z), TileKind.Wall);
    const a = archer(w, 40, 40);
    expect(defense(w).fireLine()).toEqual([]);
    w.step(FIRE_LINE_REFRESH_TICKS + 1);
    expect(defense(w).underFire(w.index(44, 40, Z))).toBe(true);
    expect(defense(w).underFire(w.index(40, 38, Z))).toBe(true);
    expect(defense(w).underFire(w.index(40, 43, Z))).toBe(false);
    expect(defense(w).underFire(w.index(40, 42, Z))).toBe(false);
    w.game.world.entities.destroy(a);
    w.step(FIRE_LINE_REFRESH_TICKS + 1);
    expect(defense(w).fireLine()).toEqual([]);
  });

  it('a fortress path goes around the tiles under fire when there is a way; a hostile path does not', () => {
    const w = arena('t1294-path');
    // A long wall north-south with two gaps: one beside the archer, one far south of it.
    for (let y = 20; y <= 70; y += 1) if (y !== 40 && y !== 62) w.carve(w.index(30, y, Z), TileKind.Wall);
    archer(w, 38, 40);
    const dwarf = w.spawnDwarf({ at: w.index(25, 40, Z) });
    w.step(FIRE_LINE_REFRESH_TICKS + 1);
    const from = w.index(25, 40, Z);
    const to = w.index(36, 58, Z);
    expect(defense(w).underFire(w.index(30, 40, Z))).toBe(true);
    const route = (faction: string): readonly TileIndex[] => {
      const id = w.readers.pathing.requestPath(dwarf, from, to, 'walker', 'job', undefined, { faction });
      w.until(() => w.readers.pathing.pathResult(id).state !== 'pending', 50);
      const r = w.readers.pathing.pathResult(id);
      expect(r.state).toBe('ready');
      return r.state === 'ready' ? r.path : [];
    };
    const hot = (path: readonly TileIndex[]): number => path.filter((t) => defense(w).underFire(t)).length;
    const safe = route('fortress');
    const straight = route('hostile:gloam');
    // The raider's way is the near gap; the dwarf's the far one, longer but mostly out of the fire.
    expect(straight).toContain(w.index(30, 40, Z));
    expect(safe).toContain(w.index(30, 62, Z));
    expect(safe.length).toBeGreaterThan(straight.length);
    expect(hot(safe)).toBeLessThan(hot(straight));
  });

  it('nobody goes to haul what lies under fire, till the shooter is gone', () => {
    const w = arena('t1294-haul');
    const a = archer(w, 30, 40);
    const lies = w.index(40, 40, Z);
    const helm = w.spawnItem('helm', 'iron', lies);
    w.step(FIRE_LINE_REFRESH_TICKS + 1);
    expect(defense(w).underFire(lies)).toBe(true);
    const zoneId = w.zone('stockpile', [w.index(66, 40, Z), w.index(67, 40, Z)]);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId, filter: { categories: ['armor'] } })).toEqual({ ok: true });
    const dwarf = w.spawnDwarf({ at: w.index(64, 40, Z) });
    const tileOf = (): TileIndex => w.readers.of<ItemsReader>('13').tileOf(helm);
    let west = 64;
    for (let k = 0; k < 800; k += 1) {
      w.step(1);
      west = Math.min(west, w.map.xOf(w.movement.tileOf(dwarf)));
    }
    expect(tileOf()).toBe(lies);
    expect(west).toBeGreaterThan(44);
    w.game.world.entities.destroy(a);
    w.until(() => w.map.xOf(tileOf()) >= 66, 1500);
  });

  it('a sheltering civilian\'s retreat tile is out of the fire while one is', () => {
    const w = arena('t1294-retreat');
    const granite = w.game.registry.table('materials').index('granite');
    const terrain = w.game.world.services.terrain;
    for (let x = 0; x < w.map.w; x += 1) if (x !== 40) terrain.setKind(w.index(x, 20, Z), TileKind.Wall, granite);
    for (let y = 14; y < 20; y += 1) for (let x = 34; x < 47; x += 1) terrain.setFlag(w.index(x, y, Z), TileFlag.Outdoor, false);
    w.build('door', w.index(40, 20, Z), 'oak');
    const dwarf = w.spawnDwarf({ at: w.index(40, 24, Z) });
    w.step(1);
    const ctx = { world: w.game.world, readers: w.readers, registry: w.game.registry } as unknown as Parameters<typeof retreatTile>[0];
    const nearest = retreatTile(ctx, dwarf);
    expect(w.map.yOf(nearest)).toBe(19);
    // The hall's west part, the doorway with it, is under fire: the tile taken is east of it.
    const fire = new Set<TileIndex>();
    for (let y = 14; y < 20; y += 1) for (let x = 34; x <= 41; x += 1) fire.add(w.index(x, y, Z));
    const tile = retreatTile(ctx, dwarf, -1, (t) => fire.has(t));
    expect(tile).toBeGreaterThanOrEqual(0);
    expect(fire.has(tile)).toBe(false);
    expect(w.map.xOf(tile)).toBe(42);
    // A kept tile under fire is given up the same way.
    expect(fire.has(retreatTile(ctx, dwarf, w.index(40, 18, Z), (t) => fire.has(t)))).toBe(false);
    expect(fire.has(nearest)).toBe(true);
    // With every tile under fire it takes the one it would have, as before.
    expect(retreatTile(ctx, dwarf, -1, () => true)).toBe(nearest);
  });

  it('the glyph map shows a tile under fire on a red ground, and a waiting band whose archer holds a target is shooting', () => {
    const w = arena('t1294-show');
    const compose = (x: number, y: number) => new Compositor({ registry, palette: new Palette(registry) })
      .compose(w.readers, { camX: x, camY: y, z: Z, sidebarOpen: false, cursor: null, animFrame: 0 }, 3, 8).get(0, 0);
    w.discover(w.index(44, 40, Z));
    w.step(FIRE_LINE_REFRESH_TICKS);
    const cold = compose(44, 40);
    const a = archer(w, 40, 40);
    w.step(FIRE_LINE_REFRESH_TICKS);
    expect(defense(w).underFire(w.index(44, 40, Z))).toBe(true);
    const hot = compose(44, 40);
    expect(hot.bg).not.toEqual(cold.bg);
    expect((hot.bg >> 16) & 0xff).toBeGreaterThan((cold.bg >> 16) & 0xff);
    // The band waits at the door; its archer shoots.
    const party = { civ: 'gloam', purpose: 'raid', members: [a], leaderId: a, state: 'loiter', goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: 0, loot: [], edge: 'n', size: 1 } as unknown as Parameters<typeof partyDoingWords>[2];
    expect(partyDoingWords(strings, w.readers, party, w.game.registry)).not.toBe('shooting');
    const dwarf = w.spawnDwarf({ at: w.index(44, 40, Z) });
    w.game.world.services.combat?.setTarget(a, dwarf);
    expect(partyDoingWords(strings, w.readers, party, w.game.registry)).toBe('shooting');
  });
});
