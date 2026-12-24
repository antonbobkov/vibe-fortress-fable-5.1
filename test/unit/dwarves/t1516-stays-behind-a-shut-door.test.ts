/**
 * T-1516: a civilian whose foe is kept off by a shut door does not run out to it: it runs to the far end
 * of what is shut away with it, and hides there (10 § Behavior selection, step 1, Shut away from the foe).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { C, type Brain, type Hostile } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { DefenseReader } from '@systems/defense';
import { shutAway } from '@systems/dwarves/shut-away';
import { creatureActivitySpans } from '@ui/panels/look-activity';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

/** The dead are up at night only. */
const DUSK = 56 * TICKS_PER_DAY + 18 * TICKS_PER_HOUR;
const Y = 30;
const brain = (w: TestWorld, id: EntityId): Brain => w.game.world.entities.get(id, C.Brain) as Brain;
const xOf = (w: TestWorld, id: EntityId): number => w.game.world.entities.get(id, C.Position)?.x ?? -1;

/** A roofed granite passage from (60, 30) to (64, 30), a shut door in its west end at 59, and with `back` one in its east end at 65. */
function room(seed: string, back = false): { w: TestWorld; at: (x: number) => TileIndex } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: DUSK });
  const granite = w.game.registry.table('materials').index('granite');
  for (let x = 59; x <= 65; x++) {
    for (let y = Y - 1; y <= Y + 1; y++) {
      for (const z of [Z, Z + 1]) {
        if (z === Z && y === Y && (x <= 64 || back)) continue;
        w.game.world.services.terrain.setKind(w.index(x, y, z), TileKind.Wall, granite);
      }
    }
  }
  w.build('door', w.index(59, Y, Z), 'granite');
  if (back) w.build('door', w.index(65, Y, Z), 'granite');
  return { w, at: (x) => w.index(x, Y, Z) };
}

/** A hostile that stands where it is put, as one waiting outside. */
function foe(w: TestWorld, species: string, tile: TileIndex, more: Partial<Hostile> = {}): EntityId {
  const id = w.spawnCreature(species, tile, 'hostile:undead');
  w.game.world.entities.add(id, C.Hostile, {
    partyId: 0, role: 'restless', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0, ...more,
  });
  return id;
}

/** Steps with the foe held on its tile; the farthest west the dwarf came. */
function wait(w: TestWorld, dwarf: EntityId, hostile: EntityId, tile: TileIndex, ticks: number): number {
  let west = xOf(w, dwarf);
  for (let k = 0; k < ticks; k++) {
    w.game.world.services.movement?.stopWalking(hostile);
    w.game.world.services.movement?.teleport(hostile, tile);
    w.step(1);
    west = Math.min(west, xOf(w, dwarf));
  }
  return west;
}

describe('T-1516 a frightened dwarf stays behind a shut door', () => {
  it.each(['restless_dead', 'revenant', 'cave_crawler'])('from the %s outside it runs to the far end of its room and hides there', (species) => {
    const { w, at } = room(`t1516-${species}`);
    const dwarf = w.spawnDwarf({ at: at(61) });
    const hostile = foe(w, species, at(57));
    expect(wait(w, dwarf, hostile, at(57), 400)).toBeGreaterThanOrEqual(61);
    expect(w.events('ThreatNearby').length).toBeGreaterThan(5);
    expect(xOf(w, dwarf)).toBe(64);
    expect(brain(w, dwarf)).toMatchObject({ behavior: 'flee', activity: 'Hiding' });
    const words = creatureActivitySpans({ readers: w.readers, registry: w.game.registry, strings } as never, dwarf).map((s) => s.text).join('');
    expect(words).toMatch(/^Hiding from /);
    expect(roundTrip(w.game).game.hash()).toBe(w.hash());
  });

  it('comes out of hiding when the foe is gone', () => {
    const { w, at } = room('t1516-gone');
    const dwarf = w.spawnDwarf({ at: at(64) });
    const hostile = foe(w, 'revenant', at(57));
    wait(w, dwarf, hostile, at(57), 100);
    expect(brain(w, dwarf).activity).toBe('Hiding');
    w.game.world.entities.destroy(hostile);
    w.step(2);
    expect(brain(w, dwarf).behavior).not.toBe('flee');
  });

  it('knows a sealed hall of two thousand tiles for shut, with one search for all who are in it, and an unsealed one for open', () => {
    for (const sealed of [true, false]) {
      const w = new TestWorld({ seed: `t1516-hall-${sealed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: DUSK });
      const granite = w.game.registry.table('materials').index('granite');
      const wall = (x: number, y: number): void => w.game.world.services.terrain.setKind(w.index(x, y, Z), TileKind.Wall, granite);
      for (let x = 20; x <= 70; x += 1) for (const y of [9, 51]) wall(x, y);
      // Unsealed, a gap in the south end of the west wall.
      for (let y = 10; y <= 50; y += 1) for (const x of [20, 70]) if (x !== 20 || (y !== Y && (sealed || y !== 40))) wall(x, y);
      w.build('door', w.index(20, Y, Z), 'granite');
      const dwarves = [22, 23, 24, 25].map((x) => w.spawnDwarf({ at: w.index(x, Y, Z) }));
      const hostile = foe(w, 'restless_dead', w.index(18, Y, Z));
      w.step(1);
      const ctx = { world: w.game.world, readers: w.readers, registry: w.game.registry } as unknown as TickContext;
      const search = w.readers.pathing.searchEdges;
      let searches = 0;
      w.readers.pathing.searchEdges = (...args) => { searches += 1; return search(...args); };
      const inside = dwarves.map((id) => shutAway(ctx, id, hostile, null));
      w.readers.pathing.searchEdges = search;
      expect(searches).toBe(sealed ? 1 : 0);
      for (const area of inside) expect(area?.(w.index(69, 50, Z)), String(sealed)).toBe(sealed ? true : undefined);
      if (!sealed) continue;
      expect(inside[0]!(w.index(19, Y, Z))).toBe(false);
      for (let k = 0; k < 200; k += 1) {
        wait(w, dwarves[0]!, hostile, w.index(18, Y, Z), 1);
        for (const id of dwarves) expect(xOf(w, id)).toBeGreaterThan(20);
      }
      expect(roundTrip(w.game).game.hash()).toBe(w.hash());
    }
  });

  it('leaves by another door from a foe that opens doors, breaks them or is at work on one, and from one inside with it', () => {
    for (const [species, more, x] of [['gloam_warrior', {}, 57], ['hollow_stalker', {}, 57], ['restless_dead', { breakingDoorId: 1 }, 57], ['restless_dead', {}, 60]] as const) {
      const { w, at } = room(`t1516-out-${species}-${x}-${'breakingDoorId' in more}`, true);
      const dwarf = w.spawnDwarf({ at: at(63) });
      const hostile = foe(w, species, at(x), more);
      let east = 0;
      for (let k = 0; k < 200; k++) { wait(w, dwarf, hostile, at(x), 1); east = Math.max(east, xOf(w, dwarf)); }
      expect(east, species).toBeGreaterThan(65);
    }
  });

  it('eats what is in the room at a critical hunger, and goes out for food only when the room has none', () => {
    for (const inside of [true, false]) {
      const { w, at } = room(`t1516-hunger-${inside}`);
      const dwarf = w.spawnDwarf({ at: at(64) });
      const hostile = foe(w, 'restless_dead', at(57));
      wait(w, dwarf, hostile, at(57), 60);
      // The nearer meal lies outside, across the wall.
      w.spawnItem('easy_meal', 'dimcap', w.index(66, Y, Z), 1);
      if (inside) w.spawnItem('easy_meal', 'dimcap', at(60), 1);
      w.setNeed(dwarf, 'hunger', 90);
      let west = 64;
      for (let k = 0; k < 600 && !w.events('MealEaten').some((e) => e['id'] === dwarf); k++) west = Math.min(west, wait(w, dwarf, hostile, at(57), 1));
      if (inside) {
        expect(w.events('MealEaten').some((e) => e['id'] === dwarf)).toBe(true);
        expect(west).toBeGreaterThanOrEqual(60);
      } else expect(west).toBeLessThan(60);
    }
  });

  it('at a critical want of rest sleeps where it hides', () => {
    const { w, at } = room('t1516-rest');
    const dwarf = w.spawnDwarf({ at: at(64) });
    const hostile = foe(w, 'restless_dead', at(57));
    wait(w, dwarf, hostile, at(57), 60);
    w.setNeed(dwarf, 'rest', 96);
    expect(wait(w, dwarf, hostile, at(57), 300)).toBeGreaterThanOrEqual(60);
    expect(brain(w, dwarf), 'sleeps on below the critical mark').toMatchObject({ behavior: 'need', activity: 'sleep' });
  });

  it('under the hearth alert does not go to a hall past the foe, and keeps to one inside with it', () => {
    for (const [hall, behavior] of [[[50, 51, 52, 53], 'flee'], [[61, 62, 63, 64], 'retreat']] as const) {
      const { w, at } = room(`t1516-alert-${behavior}`);
      // The hearth stands in a nook beside the passage, or in the open.
      const nook = w.index(hall[2], Y - 1, Z);
      if (hall[2] === 63) w.game.world.services.terrain.setKind(nook, TileKind.Floor, w.game.registry.table('materials').index('granite'));
      w.build('hearth', nook, 'granite');
      expect(w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'hearth_hall', tiles: [nook, ...hall.map(at)] }).ok).toBe(true);
      const dwarf = w.spawnDwarf({ at: at(64) });
      const hostile = foe(w, 'restless_dead', at(57));
      wait(w, dwarf, hostile, at(57), 60);
      expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
      w.step(1);
      expect(hall.map(at)).toContain(w.readers.of<DefenseReader>('19').retreatTile(dwarf));
      expect(wait(w, dwarf, hostile, at(57), 300), behavior).toBeGreaterThanOrEqual(60);
      expect(brain(w, dwarf).behavior).toBe(behavior);
    }
  });
});
