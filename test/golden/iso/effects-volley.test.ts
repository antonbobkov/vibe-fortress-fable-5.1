/**
 * T-943 picture golden `iso/effects-volley` (23 § Graphical mode › Projectiles and effects): a
 * scripted volley on the played fixture's surface by the wagon. Dwarves and goblin raiders are set
 * down by direct setup, and what 16, 25 and 03 say is scripted through readers that say so: a
 * swordsdwarf's blow at a warrior who bleeds (the arc, the hit, the spray), a staff's cast and its
 * Emberbolt in flight with its trail, a hexer's Dread landing on a dwarf, an arrow, a bolt and a
 * sling stone in flight, a stain left by a raider who fell and one under a warrior who bleeds, and a
 * charge blowing its face (03's `Blasted`; the Dread's landing is its `SpellCast`). Three
 * builds of one renderer play it (the memory, then the blows, then the volley); the last is drawn
 * at two turns, and once with Reduced motion.
 *
 * Its own file, not an `iso-*.json` of T-935's golden loop. Rewritten only by
 * `npm run golden:update -- iso/effects-volley`; the PNGs go to `out/golden-iso/`.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { HeadlessGame } from '@app/headless';
import { C, type Item, type Projectile } from '@core/components';
import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import type { Raster } from '@render/sprites/raster';
import { hashOf, isoAtlas, isoFixture, isoRegistry, type IsoView, writePng } from './iso-harness';

const NAME = 'effects-volley';
const file = fileURLToPath(new URL(`${NAME}.json`, import.meta.url));

interface VolleyView extends IsoView {
  readonly reducedMotion: boolean;
}

interface VolleyGolden {
  readonly $note: string;
  readonly fixture: string;
  readonly views: readonly VolleyView[];
}

function updating(): boolean {
  const v = process.env['DEEPHOLM_GOLDEN_UPDATE'];
  return v === `iso/${NAME}` || v === NAME || v === 'all';
}

function bound(t: object, p: string | symbol): unknown {
  const v = Reflect.get(t, p) as unknown;
  return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
}

const Z = 27;

/** The scripted fight: what 16, 25 and 03 are made to say, and the entities set down. */
class Volley {
  readonly blows = new Map<EntityId, number>();
  readonly targets = new Map<EntityId, EntityId>();
  readonly weapons = new Map<EntityId, EntityId>();
  readonly spells = new Map<EntityId, { id: string; kind: string; range: number }>();
  readonly readers: ReaderSet;

  constructor(readonly game: HeadlessGame) {
    const base = game.world.readers;
    const combat = {
      lastEngagementTick: (id: EntityId) => this.blows.get(id),
      targetOf: (id: EntityId) => this.targets.get(id) ?? 0,
      weaponOf: (id: EntityId) => this.weapons.get(id) ?? 0,
    };
    const magic = { spellOf: (item: EntityId) => this.spells.get(item), summonsOf: () => [] };
    const of = (id: string): unknown => {
      const r = base.of<object>(id);
      const over: Record<string, object> = { '16': combat, '25': magic };
      const o = over[id];
      if (o === undefined) return r;
      return new Proxy(r, { get: (t, p) => (typeof p === 'string' && p in o ? (o as Record<string, unknown>)[p] : bound(t, p)) });
    };
    this.readers = new Proxy(base, { get: (t, p) => (p === 'of' ? of : p === 'has' ? (id: string) => id === '25' || base.has(id) : bound(t, p)) });
  }

  tile(x: number, y: number): TileIndex {
    return this.game.map.index(x, y, Z);
  }

  creature(speciesId: string, x: number, y: number, faction: string): EntityId {
    expect(this.game.map.kindAt(this.tile(x, y)), `(${x}, ${y})`).toBe(TileKind.Floor);
    return this.game.world.services.spawn.creature(this.game.registry.table('creatures').index(speciesId), this.tile(x, y), faction);
  }

  item(itemId: string, material: string): EntityId {
    const e = this.game.world.entities;
    const id = e.create('item');
    const reg = this.game.registry;
    e.add(id, C.Item, { type: reg.table('items').index(itemId), material: reg.table('materials').index(material), quality: 0, wear: 0, carriedBy: 0, containedIn: 0 } as unknown as Item);
    return id;
  }

  wound(id: EntityId, bleed: number): void {
    const body = this.game.world.entities.get(id, C.Body) as { parts: { wounds: unknown[] }[] };
    body.parts[1]?.wounds.push({ type: 'cut', severity: 'light', bleed });
  }

  /** A projectile from `(x0, y0)` toward `(x1, y1)` on the level, a straight line, at `progress`. */
  shoot(x0: number, y0: number, x1: number, y1: number, progress: number, extra: Partial<Projectile>): EntityId {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    const line: TileIndex[] = [];
    for (let k = 1; k <= n; k += 1) line.push(this.tile(x0 + Math.round(((x1 - x0) * k) / n), y0 + Math.round(((y1 - y0) * k) / n)));
    const e = this.game.world.entities;
    const id = e.create('projectile');
    e.add(id, C.Projectile, { itemId: 0, from: this.tile(x0, y0), to: line.at(-1) as TileIndex, progress, shooterId: 0, targetId: 0, hitRoll: 0, damage: 1, damageType: 'pierce', line, ...extra } as Projectile);
    e.add(id, C.Position, this.game.map.unpack(line[progress - 1] as TileIndex));
    return id;
  }
}

/** The fight, played through one renderer; the last frame's list drawn. */
async function play(fixture: string, view: VolleyView): Promise<Raster> {
  const game = await isoFixture({ fixture, ticks: 0 });
  const v = new Volley(game);
  const map = game.map;
  const registry = isoRegistry();
  const atlas = isoAtlas();
  const renderer = new IsoRenderer({ registry, palette: new Palette(registry), atlas });
  const camera = new IsoCamera(map);
  camera.resize(view.w, view.h);
  camera.zoom = view.zoom;
  camera.turnBy(toTurn(view.turn));
  camera.centreOn(view.centre[0], view.centre[1], view.z);
  const build = (ms: number): ReturnType<IsoRenderer['build']> =>
    renderer.build({ readers: v.readers, view: { reducedMotion: view.reducedMotion }, camera, marks: [], animMs: view.reducedMotion ? 0 : ms });

  // The face of a charge: a granite block standing on the grass.
  const face = v.tile(61, 91);
  map.setKind(face, TileKind.Wall, registry.table('materials').index('granite'));
  renderer.onEvents([{ type: 'TilesChanged', tiles: [face] } as never]);
  // The fighters.
  const sworddwarf = v.creature('dwarf', 58, 88, 'fortress');
  const warrior = v.creature('gloam_warrior', 59, 88, 'hostile:gloam');
  const caster = v.creature('dwarf', 54, 92, 'fortress');
  const burnt = v.creature('gloam_warrior', 60, 92, 'hostile:gloam');
  const hexer = v.creature('gloam_hexer', 63, 86, 'hostile:gloam');
  const scared = v.creature('dwarf', 60, 85, 'fortress');
  const fallen = v.creature('gloam_warrior', 56, 90, 'hostile:gloam');
  const archer = v.creature('gloam_archer', 64, 90, 'hostile:gloam');
  const crossbow = v.creature('dwarf', 53, 87, 'fortress');
  v.weapons.set(sworddwarf, v.item('short_sword', 'iron'));
  const staff = v.item('staff', 'oak');
  v.weapons.set(caster, staff);
  v.spells.set(staff, { id: 'emberbolt', kind: 'bolt', range: 8 });
  const hexStaff = v.item('staff', 'oak');
  v.weapons.set(hexer, hexStaff);
  v.spells.set(hexStaff, { id: 'dread', kind: 'dread', range: 4 });
  v.targets.set(sworddwarf, warrior);
  v.targets.set(caster, burnt);
  v.targets.set(hexer, scared);
  build(1000);

  // The hexer's Dread and the fallen raider's wound, half a second before the volley.
  v.blows.set(hexer, 100);
  renderer.onEvents([{ type: 'SpellCast', casterId: hexer, spellId: 'dread', targetId: scared, tile: v.tile(60, 85), burned: false } as never]);
  v.wound(fallen, 1);
  build(1300);

  // The volley: the fallen raider is gone, leaving its stain; the blow, the cast, the missiles, the blast.
  game.world.entities.destroy(fallen);
  v.blows.set(sworddwarf, 120);
  v.wound(warrior, 1);
  v.blows.set(caster, 120);
  v.shoot(54, 92, 60, 92, 3, { spell: registry.table('spells').index('emberbolt') as never, damageType: 'ember', targetId: burnt, hitRoll: 1 });
  v.shoot(64, 90, 53, 87, 3, { itemId: v.item('arrow', 'oak'), targetId: crossbow });
  v.shoot(53, 87, 64, 90, 3, { itemId: v.item('bolt', 'iron'), targetId: archer });
  v.shoot(53, 87, 63, 86, 5, { itemId: v.item('sling_stone', 'granite'), targetId: hexer });
  map.setKind(face, TileKind.Floor, registry.table('materials').index('granite'));
  renderer.onEvents([{ type: 'TilesChanged', tiles: [face] } as never, { type: 'Blasted', tile: face, tiles: [face], kegs: 1, cause: 'charge', byId: 0 } as never]);
  build(1900);
  return new RasterBackend(atlas).draw(build(1900 + 150));
}

describe('T-943 golden: projectiles and effects on the graphical map', () => {
  it(`${NAME} matches test/golden/iso/${NAME}.json`, async () => {
    const golden = JSON.parse(readFileSync(file, 'utf8')) as VolleyGolden;
    const views: VolleyView[] = [];
    for (const [n, view] of golden.views.entries()) {
      const r = await play(golden.fixture, view);
      const hash = hashOf(r);
      if (updating() || hash !== view.hash) writePng(`out/golden-iso/${NAME}-${n}${updating() ? '' : '.actual'}.png`, r);
      views.push({ ...view, hash });
    }
    if (updating()) {
      writeFileSync(file, `${JSON.stringify({ ...golden, views }, null, 2)}\n`, 'utf8');
      return;
    }
    expect(views.map((v) => v.hash)).toEqual(golden.views.map((v) => v.hash));
  }, 120_000);
});
