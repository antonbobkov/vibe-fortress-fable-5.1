/**
 * T-1495: the restless dead of the autumn nights let go of a quarry out of their sight or too far from
 * where they rose, come fewer in a fortress's first autumn, and are stopped by a door that is only shut,
 * as the revenant is (18 § Party composition, The dead who rise); and the site panel says so.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z, regionSpec } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { WorldMapCompositor } from '@render/world-map';
import { RESTLESS_FIRST_AUTUMN_PERCENT, RESTLESS_LEASH } from '@systems/threats/constants';
import { inFirstAutumn, raise, risingRows } from '@systems/threats/risings';
import { generate } from '@systems/worldgen';
import { WorldMapScreen } from '@ui/screens/world_map';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, palette, registry, strings, surface } from '../ui/ui-fixture';

const DUSK = 56 * TICKS_PER_DAY + 18 * TICKS_PER_HOUR;
const flat = (seed: string, startTick = DUSK): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
const ctxOf = (w: TestWorld): TickContext =>
  (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId('18') as GameSystem);

/** One dead man standing at a tile, as the night raises them; `rose` absent: one that keeps to no ground. */
function dead(w: TestWorld, species: string, tile: TileIndex, rose?: TileIndex): EntityId {
  const id = w.spawnCreature(species, tile, 'hostile:undead');
  w.game.world.entities.add(id, C.Hostile, {
    partyId: 0, role: 'restless', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0,
    ...(rose === undefined ? {} : { rose }),
  });
  return id;
}
const target = (w: TestWorld, id: EntityId): EntityId => w.game.world.services.combat?.targetOf(id) ?? 0;
const xOf = (w: TestWorld, id: EntityId): number => w.game.world.entities.get(id, C.Position)?.x ?? -1;

/** A granite passage from (60, 30) to (64, 30) with a door in its west end, shut but not locked, and a dwarf at its far end. */
function shutIn(w: TestWorld): EntityId {
  const granite = w.game.registry.table('materials').index('granite');
  const dwarf = w.spawnDwarf({ at: w.index(64, 30, Z) });
  for (let x = 59; x <= 65; x++) {
    for (let y = 29; y <= 31; y++) {
      for (const z of [Z, Z + 1]) {
        if (z === Z && y === 30 && x <= 64) continue;
        w.game.world.services.terrain.setKind(w.index(x, y, z), TileKind.Wall, granite);
      }
    }
  }
  w.build('door', w.index(59, 30, Z), 'granite');
  return dwarf;
}

describe('T-1495 the restless dead keep near where they rose', () => {
  it('goes for a dwarf in sight and near its ground, and for none beyond', () => {
    for (const [away, takes] of [[RESTLESS_LEASH, true], [RESTLESS_LEASH + 1, false]] as const) {
      const w = flat(`t1495-near-${away}`);
      const dwarf = w.spawnDwarf({ at: w.index(30 + away, 30, Z) });
      const id = dead(w, 'restless_dead', w.index(30 + Math.min(away, 5), 30, Z), w.index(30, 30, Z));
      w.step(1);
      expect(target(w, id), `${away} tiles from where it rose`).toBe(takes ? dwarf : 0);
    }
  });

  it('lets go of a quarry too far from where it rose, and stands there', () => {
    const w = flat('t1495-far');
    const dwarf = w.spawnDwarf({ at: w.index(70, 30, Z) });
    const id = dead(w, 'restless_dead', w.index(60, 30, Z), w.index(30, 30, Z));
    w.game.world.services.combat?.setTarget(id, dwarf);
    w.step(1);
    expect(target(w, id)).toBe(0);
    const x = xOf(w, id);
    w.step(200);
    expect(xOf(w, id)).toBe(x);
  });

  it('the revenant and the drowned are held by no such ground', () => {
    for (const species of ['revenant', 'drowned_dead']) {
      const w = flat(`t1495-${species}`);
      const dwarf = w.spawnDwarf({ at: w.index(70, 30, Z) });
      const id = dead(w, species, w.index(60, 30, Z));
      w.step(1);
      expect(target(w, id), species).toBe(dwarf);
    }
  });

  it('only the autumn\'s dead are given the ground they rose on, and a save keeps it', () => {
    const w = flat('t1495-rose');
    w.spawnDwarf({ at: w.index(24, 24, Z) });
    const rows = risingRows(w.game.registry);
    const host = { ctx: ctxOf(w), rng: w.game.world.rngFor('t1495'), renown: 0, traits: ['old_battlefield'], arrivalEdge: 'n' as const };
    const autumn = rows.find((r) => r.id === 'restless_dead')!;
    const e = w.game.world.entities;
    for (const id of raise(host, autumn)) {
      const p = e.get(id, C.Position)!;
      expect(e.get(id, C.Hostile)?.rose).toBe(w.index(p.x, p.y, p.z));
    }
    for (const id of raise(host, { ...autumn, id: 'drowned_dead' })) expect(e.get(id, C.Hostile)?.rose).toBeUndefined();
    w.step(1);
    expect(roundTrip(w.game).game.hash()).toBe(w.hash());
  });
});

describe('T-1495 a fortress\'s first autumn', () => {
  it('is the first after its founding, and a winter founding waits for the next year\'s', () => {
    const w = flat('t1495-autumn');
    const at = (founded: number, day: number): boolean => {
      w.game.world.fortress.embarkTick = founded * TICKS_PER_DAY;
      w.game.world.calendar.setTick(day * TICKS_PER_DAY);
      return inFirstAutumn(ctxOf(w));
    };
    const [season, year] = [DAYS_PER_YEAR / 4, DAYS_PER_YEAR];
    expect([at(0, season), at(0, 2 * season), at(0, 3 * season), at(0, year + 2 * season)]).toEqual([false, true, false, false]);
    expect([at(2 * season + 3, 2 * season + 5), at(3 * season, year + 2 * season), at(3 * season, 2 * year + 2 * season)]).toEqual([true, true, false]);
  });

  it('raises its part of the count, and the whole of it after', () => {
    const w = flat('t1495-count');
    w.spawnDwarf({ at: w.index(24, 24, Z) });
    const autumn = risingRows(w.game.registry).find((r) => r.id === 'restless_dead')!;
    const rise = (renown: number): number =>
      raise({ ctx: ctxOf(w), rng: w.game.world.rngFor('t1495'), renown, traits: ['old_battlefield'], arrivalEdge: 'n' }, autumn).length;
    const part = (n: number): number => Math.max(1, Math.floor((n * RESTLESS_FIRST_AUTUMN_PERCENT) / 100));
    expect([rise(0), rise(72)]).toEqual([part(2), part(8)]);
    w.game.world.calendar.setTick(DUSK + DAYS_PER_YEAR * TICKS_PER_DAY);
    expect([rise(0), rise(72)]).toEqual([2, 8]);
  });
});

describe('T-1495 a shut door stops the dead', () => {
  it.each(['restless_dead', 'revenant'])('a door that is shut and not locked keeps out the %s, and lets a dwarf through', (species) => {
    const w = flat(`t1495-door-${species}`);
    const dwarf = shutIn(w);
    const id = dead(w, species, w.index(56, 30, Z));
    w.step(1);
    const pathing = w.readers.pathing;
    const [out, inside] = [w.index(56, 30, Z), w.index(64, 30, Z)];
    expect(pathing.reachable(inside, out, 'walker')).toBe(true);
    for (let k = 0; k < 600; k++) {
      if (k % 20 === 0) w.game.world.services.combat?.setTarget(id, dwarf);
      w.step(1);
      // She is held at the far end: a frightened dwarf in a dead end runs out by her own door, to him.
      w.game.world.services.movement?.stopWalking(dwarf);
      w.game.world.services.movement?.teleport(dwarf, inside);
      expect(xOf(w, id)).toBeLessThan(59);
    }
    expect(w.events('AttackResolved')).toHaveLength(0);
    expect(w.game.world.entities.alive(dwarf)).toBe(true);
  });

  it('the site panel says so, and shows the whole of it at 1920x1080', () => {
    const world = generate('t1495-site', 32, registry);
    const site = world.regions.find((r) => r.traits.includes('old_battlefield'))
      ?? Object.assign(world.regions.find((r) => r.biome !== 'ocean' && r.biome !== 'glacier')!, { traits: regionSpec('t1495-site', { traits: ['old_battlefield'] }).traits });
    const screen = new WorldMapScreen(world, { embark: () => {}, back: () => {} }, keymap, strings, new WorldMapCompositor(registry, palette), registry);
    screen.cursor = { x: site.id % world.size, y: Math.floor(site.id / world.size) };
    // The cells of 1920x1080: 14 pixels with pictures, 16 without.
    for (const [cols, rows] of [[137, 77], [120, 67]] as const) {
      const s = surface(cols, rows);
      screen.draw(s);
      const drawn = s.lines().map((l) => l.replace(/^.*[│|]/, '')).join(' ').replace(/\s+/g, ' ');
      expect(drawn).toContain('and a shut door stops them.');
      expect(drawn).toContain('until his skull is buried.');
    }
  });
});
