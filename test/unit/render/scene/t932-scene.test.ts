/**
 * T-932: the scene layers under the compositor (`01-architecture/graphical-mode.md` § `SceneLayers`,
 * 23 § Graphical mode › Scene). On scenes like the render goldens', every tile's scene record agrees
 * with the cell the compositor draws: the creature drawn is the scene's shown creature, the item drawn
 * is `items(i)`'s top item (or its packed charge), the building glyph is the scene building's pattern
 * cell or state. Then the hand-made cases of each rule the scene owns.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import { STATUS_ROWS } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { glyphChars } from '@render/atlas';
import { LOG_ROWS } from '@render/constants';
import { Compositor, OVERLAY_STOCKPILE_USAGE, OVERLAY_TEMPERATURE, type ViewState } from '@render/compositor';
import { Palette } from '@render/palette';
import { CreatureRank, SceneTerrainFlag } from '@render/scene/types';
import { patternCell } from '@render/things';
import { BuildingsSystem } from '@systems/buildings';
import { stageLength } from '@systems/plants';
import { rect } from '../../../scenarios/m1-helpers';
import { TestWorld } from '../../../scenarios/test-world';

const registry = loadContent();
const palette = new Palette(registry);
const chars = glyphChars(registry);
const Z = FLAT_TEST_SURFACE_Z;

function glyph(ch: string): number {
  const at = chars.indexOf(ch);
  return at < 0 ? chars.indexOf('?') : at;
}

function rowGlyph(table: string, id: string): number {
  const row = registry.table<{ id: string; glyph?: string }>(table).byId(id);
  return glyph(Array.from(row?.glyph ?? '?')[0] ?? '?');
}

const patternRows = (typeId: string): readonly string[] => {
  const pattern = registry.table<{ id: string; pattern?: string }>('buildings').byId(typeId)?.pattern ?? '';
  return registry.table<{ id: string; rows: readonly string[] }>('patterns').byId(pattern)?.rows ?? [];
};

/** The glyph a scene building's record says the compositor draws. */
function buildingGlyph(b: NonNullable<ReturnType<Compositor['scene']['building']>>): number {
  switch (b.role) {
    case 'pattern': return glyph(patternCell(patternRows(b.typeId), b.orientation, b.dx, b.dy));
    case 'door': return glyph(b.state === 'open' ? '/' : '+');
    case 'lever': return glyph(b.state === 'on' ? '\\' : '/');
    case 'bridge': return glyph(b.state === 'raised' ? '▓' : '═');
    case 'trap': return glyph('^');
    case 'plate': case 'hearth': case 'well': case 'floodgate': case 'cage': case 'plain': return rowGlyph('buildings', b.typeId);
  }
}

interface Agreement { creatures: number; items: number; buildings: number; patterns: number }

/**
 * Compose a view and check every map tile's scene record against the cell drawn. Returns how many
 * tiles each layer decided, so a scene that exercises nothing fails.
 */
function agree(w: TestWorld, view: ViewState, cols: number, rows: number): Agreement {
  const compositor = new Compositor({ registry, palette });
  const cells = compositor.compose(w.readers, view, cols, rows);
  const scene = compositor.scene;
  const map = w.readers.map;
  const seen: Agreement = { creatures: 0, items: 0, buildings: 0, patterns: 0 };
  const rect = compositor.layout.map;
  for (let row = 0; row < rect.rows; row += 1) {
    for (let col = 0; col < rect.cols; col += 1) {
      const x = view.camX + col;
      const y = view.camY + row;
      if (!map.inBounds(x, y, view.z)) continue;
      const i = map.index(x, y, view.z);
      const drawn = cells.get(rect.col + col, rect.row + row).glyph;
      if (!scene.discovered(i) || scene.projectile(i) !== null || map.kindAt(i) === TileKind.Open) continue;
      const here = scene.creatures(i);
      if (here.length > 0) {
        const shown = here[scene.cycle(here.length)];
        if (shown === undefined) throw new Error('no shown creature');
        const blink = ((scene.animFrame >> 1) & 1) === 1;
        const expected = shown.unconscious && blink ? glyph('_') : rowGlyph('creatures', shown.speciesId);
        expect([x, y, drawn]).toEqual([x, y, expected]);
        seen.creatures += 1;
        continue;
      }
      const it = scene.items(i);
      if (it !== null) {
        const expected = it.charge !== null ? rowGlyph('items', it.charge) : rowGlyph('items', it.typeId ?? '');
        expect([x, y, drawn]).toEqual([x, y, expected]);
        seen.items += 1;
        continue;
      }
      const b = scene.building(i);
      if (b !== null) {
        expect([x, y, b.typeId, drawn]).toEqual([x, y, b.typeId, buildingGlyph(b)]);
        seen.buildings += 1;
        if (b.role === 'pattern') seen.patterns += 1;
      }
    }
  }
  return seen;
}

/** The m2-buildings-items golden's scene: the wagon and party, a workshop, a planned wall, a bed, a door, items, zones. */
function thingsScene(): { w: TestWorld; camX: number; camY: number; x0: number; y0: number } {
  const w = new TestWorld({ seed: 'm2-buildings-items', world: 'flat-test', embark: 'default' });
  const wagon = w.game.arrival?.wagon;
  if (wagon === undefined) throw new Error('no arrival');
  const x0 = wagon.x + 4;
  const y0 = wagon.y + 3;
  w.build('carpenter', w.index(x0, y0, Z), 'oak');
  w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'wall', origin: w.index(x0 + 4, y0, Z), materialChoice: 'granite' });
  w.build('bed', w.index(x0 + 6, y0, Z), 'oak');
  const granite = registry.table('materials').index('granite');
  w.game.world.services.terrain.setKind(w.index(x0 + 7, y0 + 3, Z), TileKind.Wall, granite);
  w.game.world.services.terrain.setKind(w.index(x0 + 9, y0 + 3, Z), TileKind.Wall, granite);
  w.build('door', w.index(x0 + 8, y0 + 3, Z), 'oak');
  w.spawnItem('log', 'oak', w.index(x0 + 1, y0 + 5, Z));
  w.spawnItem('corpse', 'granite', w.index(x0 + 1, y0 + 5, Z));
  w.spawnItem('raw_stone', 'granite', w.index(x0 + 3, y0 + 5, Z));
  const pile = w.zone('stockpile', rect(w, x0, y0 + 7, Z, 3, 2));
  w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: 'stone' });
  w.zone('bedroom', rect(w, x0 + 5, y0 + 7, Z, 2, 2));
  w.step(1);
  return { w, camX: wagon.x - 4, camY: Math.max(0, wagon.y - 2), x0, y0 };
}

/** The m6-raid golden's scene, with three creatures stacked on one tile. */
function raidScene(): { w: TestWorld; stack: TileIndex; hidden: number } {
  const X = 20;
  const Y = 20;
  const w = new TestWorld({ seed: 'm6-raid', world: 'flat-test', embark: 'none', startTick: 8 * 50 });
  const at = (dx: number, dy: number): number => w.index(X + dx, Y + dy, Z);
  const dwarf = w.spawnDwarf({ at: at(2, 2) });
  const hostile = (id: number, stealthed: boolean): void => w.game.world.entities.add(id, C.Hostile, {
    partyId: 0, role: 'warrior', behaviorState: 'attack', stealthed, spotted: !stealthed, breakingDoorId: 0, breakingSince: 0,
  });
  const enemy = w.spawnCreature('gloam_warrior', at(5, 2), 'hostile:gloam');
  hostile(enemy, false);
  const hidden = w.spawnCreature('gloam_warrior', at(6, 2), 'hostile:gloam');
  hostile(hidden, true);
  w.build('stone_fall_trap', at(6, 4), 'granite');
  const placed = w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'drawbridge',
    origin: at(3, 4), width: 2, height: 1, orientation: 0, materialChoice: 'oak' });
  if (!placed.ok) throw new Error(`bridge: ${placed.reason}`);
  const buildings = w.game.world.scheduler.byId('14') as BuildingsSystem;
  buildings.completeNow(buildings.lastPlacedBuilding, registry.table('materials').index('oak'));
  const projectile = w.game.world.entities.create('projectile');
  w.game.world.entities.add(projectile, C.Projectile, {
    itemId: 0, from: at(3, 2), to: at(5, 2), progress: 1,
    shooterId: dwarf, targetId: enemy, hitRoll: 1, damage: 4, damageType: 'pierce', line: [at(4, 2), at(5, 2)],
  });
  w.game.world.entities.add(projectile, C.Position, { x: X + 4, y: Y + 2, z: Z });
  const stack = at(1, 5);
  w.spawnCreature('wolf', stack, 'wild');
  w.spawnCreature('dog', stack, 'fortress');
  w.spawnDwarf({ at: stack });
  return { w, stack, hidden };
}

function viewAt(camX: number, camY: number, extra: Partial<ViewState> = {}): ViewState {
  return { camX, camY, z: Z, sidebarOpen: false, cursor: null, ...extra };
}

describe('T-932 the scene agrees with the compositor on the golden scenes', () => {
  it('the buildings-and-items scene: every creature, item and building drawn is the scene\'s', () => {
    const { w, camX, camY } = thingsScene();
    const seen = agree(w, viewAt(camX, camY), 28, 14 + LOG_ROWS + STATUS_ROWS);
    expect(seen.creatures).toBeGreaterThan(0);
    expect(seen.items).toBeGreaterThan(1);
    expect(seen.patterns).toBeGreaterThan(8);
    expect(seen.buildings).toBeGreaterThan(seen.patterns);
    // And with the door locked and the stockpile-usage overlay on.
    const door = w.readers.of<{ byType(t: string): number[] }>('14').byType('door')[0] as number;
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
    agree(w, viewAt(camX, camY, { overlays: ['designations', 'zones', OVERLAY_STOCKPILE_USAGE] }), 28, 14 + LOG_ROWS + STATUS_ROWS);
  });

  it('the raid scene, on the frames that cycle a stacked tile and blink the unconscious', () => {
    const { w } = raidScene();
    for (const animFrame of [0, 1, 2, 4, 6]) {
      const seen = agree(w, viewAt(20, 20, { animFrame }), 12, 8 + LOG_ROWS + STATUS_ROWS);
      expect(seen.creatures).toBeGreaterThan(2);
      expect(seen.buildings).toBeGreaterThan(1);
    }
    const dwarf = w.readers.entities.with(C.Brain)[0] as number;
    const body = w.game.world.entities.get(dwarf, C.Body);
    if (body === undefined) throw new Error('no body');
    body.conscious = false;
    agree(w, viewAt(20, 20, { animFrame: 2 }), 12, 8 + LOG_ROWS + STATUS_ROWS);
    agree(w, viewAt(20, 20, { animFrame: 2, reducedMotion: true }), 12, 8 + LOG_ROWS + STATUS_ROWS);
  });
});

describe('T-932 the scene\'s rules', () => {
  it('creatures: rank order with ties to the lowest id, a stealthed hostile hidden until spotted', () => {
    const { w, stack, hidden } = raidScene();
    const compositor = new Compositor({ registry, palette });
    compositor.compose(w.readers, viewAt(20, 20), 12, 8 + LOG_ROWS + STATUS_ROWS);
    const scene = compositor.scene;
    expect(scene.creatures(stack).map((c) => c.rank)).toEqual([CreatureRank.Dwarf, CreatureRank.Tame, CreatureRank.Wild]);
    expect(scene.creatures(stack).map((c) => c.speciesId)).toEqual(['dwarf', 'dog', 'wolf']);
    expect(scene.topCreature(stack)).toBe(scene.creatures(stack)[0]?.entity);
    expect(scene.creatures(stack)[0]?.state).toBe('normal');
    expect(scene.creatures(stack)[1]?.state).toBeNull();
    const hiddenAt = w.index(26, 22, Z);
    expect(scene.creatures(hiddenAt)).toEqual([]);
    const enemy = scene.creatures(w.index(25, 22, Z));
    expect(enemy.map((c) => [c.rank, c.hostile])).toEqual([[CreatureRank.Hostile, true]]);
    w.game.world.entities.add(hidden, C.Hostile, { ...w.game.world.entities.get(hidden, C.Hostile)!, spotted: true });
    scene.beginFrame(w.readers, viewAt(20, 20));
    expect(scene.creatures(hiddenAt).map((c) => c.entity)).toEqual([hidden]);
    // Two of one rank: the lower id first.
    const twins = w.index(22, 26, Z);
    const a = w.spawnCreature('wolf', twins, 'wild');
    const b = w.spawnCreature('wolf', twins, 'wild');
    scene.beginFrame(w.readers, viewAt(20, 20));
    expect(scene.creatures(twins).map((c) => c.entity)).toEqual([Math.min(a, b), Math.max(a, b)]);
  });

  it('the one-a-second cycling: frame 0 and reduced motion show the topmost, later seconds each in turn', () => {
    const { w } = raidScene();
    const compositor = new Compositor({ registry, palette });
    const scene = compositor.scene;
    const at = (frame: number, reducedMotion = false): number[] => {
      scene.beginFrame(w.readers, { animFrame: frame, reducedMotion });
      return [1, 2, 3].map((n) => scene.cycle(n));
    };
    expect(at(0)).toEqual([0, 0, 0]);
    expect(at(1)).toEqual([0, 0, 0]);
    expect(at(2)).toEqual([0, 1, 1]);
    expect(at(4)).toEqual([0, 0, 2]);
    expect(at(6)).toEqual([0, 1, 0]);
    expect(at(6, true)).toEqual([0, 0, 0]);
    // The app's clock is past 2^31 (`Date.now() / FLUID_ANIM_MS`): the index stays one of the creatures.
    const big = 2 ** 33 + 6;
    expect(at(big)).toEqual([0, (big / 2) % 2, (big / 2) % 3]);
  });

  it('items: the corpse beats a log, the count and the refuse; a single stone is alone', () => {
    const { w, x0, y0 } = thingsScene();
    const compositor = new Compositor({ registry, palette });
    compositor.compose(w.readers, viewAt(x0 - 8, y0 - 5), 28, 14 + LOG_ROWS + STATUS_ROWS);
    const pair = compositor.scene.items(w.index(x0 + 1, y0 + 5, Z));
    expect(pair).toMatchObject({ typeId: 'corpse', count: 2, more: true, refuse: 'corpse', charge: null, inContainer: false });
    const stone = compositor.scene.items(w.index(x0 + 3, y0 + 5, Z));
    expect(stone).toMatchObject({ typeId: 'raw_stone', count: 1, more: false, refuse: null, units: 1 });
    expect(compositor.scene.items(w.index(x0 + 2, y0 + 5, Z))).toBeNull();
  });

  it('buildings: the pattern offsets, a door\'s state and lock, a planned stage, a built construction is terrain', () => {
    const { w, x0, y0 } = thingsScene();
    const compositor = new Compositor({ registry, palette });
    compositor.compose(w.readers, viewAt(x0 - 8, y0 - 5), 28, 14 + LOG_ROWS + STATUS_ROWS);
    const scene = compositor.scene;
    const offsets = new Set<string>();
    for (let dy = 0; dy < 3; dy += 1) for (let dx = 0; dx < 3; dx += 1) {
      const b = scene.building(w.index(x0 + dx, y0 + dy, Z));
      expect(b).toMatchObject({ typeId: 'carpenter', role: 'pattern', stage: 'built', dx, dy });
      offsets.add(`${b?.dx},${b?.dy}`);
    }
    expect(offsets.size).toBe(9);
    // The wall placed but not built: planned, or constructing once a mason has its materials there.
    expect(['planned', 'constructing']).toContain(scene.building(w.index(x0 + 4, y0, Z))?.stage);
    const doorTile = w.index(x0 + 8, y0 + 3, Z);
    expect(scene.building(doorTile)).toMatchObject({ role: 'door', state: 'closed', locked: false });
    const door = scene.building(doorTile)?.entity as number;
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
    scene.beginFrame(w.readers, {});
    expect(scene.building(doorTile)).toMatchObject({ role: 'door', state: 'closed', locked: true });
    // A built wall is terrain: step 2 draws it, so it has no building record.
    const built = w.index(x0 + 12, y0, Z);
    w.build('wall', built, 'granite');
    scene.beginFrame(w.readers, {});
    expect(w.readers.map.buildingAt(built) === 0 || scene.building(built) === null).toBe(true);
    expect(scene.building(built)).toBeNull();
    expect(scene.terrain(built)).toMatchObject({ kind: TileKind.Wall, finish: 'constructed' });
  });

  it('crops: the stage and the readiness of 07', () => {
    const w = new TestWorld({ seed: 'm4-farm', world: 'flat-test', embark: 'none', startTick: 8 * 50 });
    const ids = [0, 1, 2, 3].map((stage) => w.plantCrop(w.index(20 + stage, 20, Z), 'barley', stage));
    const ripe = ids[3] as number;
    const crop = w.game.world.entities.get(ripe, C.Crop);
    const row = crop === undefined ? undefined : w.plants.facts.row(crop.plant);
    if (crop === undefined || row === undefined) throw new Error('crop missing');
    w.game.world.entities.add(ripe, C.Crop, { ...crop, growth: stageLength(row) });
    const compositor = new Compositor({ registry, palette });
    compositor.scene.beginFrame(w.readers, {});
    const seen = [0, 1, 2, 3].map((k) => compositor.scene.crop(w.index(20 + k, 20, Z)));
    expect(seen.map((c) => [c?.species, c?.stage, c?.ready])).toEqual([
      ['barley', 0, false], ['barley', 1, false], ['barley', 2, false], ['barley', 3, true],
    ]);
    expect(compositor.scene.crop(w.index(25, 20, Z))).toBeNull();
  });

  it('overlays: a designation\'s work state and priority, the toggles, an undiscovered tile keeps only what the player placed', () => {
    const { w, x0, y0 } = thingsScene();
    const dug = w.index(x0 + 2, y0 + 10, Z - 1);
    const hidden = w.index(x0 + 3, y0 + 10, Z - 1);
    w.map.setFlag(dug, TileFlag.Discovered, true);
    w.map.setFlag(hidden, TileFlag.Discovered, false);
    w.submit({ type: 'Designate', tiles: [dug, hidden], kind: 'dig', priority: 4 });
    w.step(1);
    const compositor = new Compositor({ registry, palette });
    const scene = compositor.scene;
    scene.beginFrame(w.readers, { overlays: ['designations', 'zones', OVERLAY_TEMPERATURE] });
    const marks = scene.overlays(dug);
    expect(marks.map((o) => o.kind)).toEqual(['designation', 'temperature']);
    expect(marks[0]).toMatchObject({ kind: 'designation', priority: 4 });
    expect(['queued', 'assigned', 'blocked']).toContain((marks[0] as { work: string }).work);
    expect(scene.overlays(hidden).map((o) => o.kind)).toEqual(['designation']);
    // The zones: the stockpile's tiles carry its zone, and its fullness only with stockpile usage on.
    const pileTile = w.index(x0, y0 + 7, Z);
    expect(scene.overlays(pileTile).map((o) => o.kind)).toEqual(['zone', 'temperature']);
    scene.beginFrame(w.readers, { overlays: ['zones', OVERLAY_STOCKPILE_USAGE], selectedZone: w.readers.of<{ zoneAt(i: number): number }>('14').zoneAt(pileTile) });
    expect(scene.overlays(pileTile)).toEqual([
      expect.objectContaining({ kind: 'zone', type: 'stockpile', selected: true }),
      expect.objectContaining({ kind: 'usage', band: 'good' }),
    ]);
    scene.beginFrame(w.readers, { overlays: [] });
    expect(scene.overlays(pileTile)).toEqual([]);
  });

  it('terrain and lighting: finish, flags and the night step outdoors only', () => {
    const night = new TestWorld({ seed: 't932-night', world: 'flat-test', embark: 'none', startTick: 0 });
    const compositor = new Compositor({ registry, palette });
    const scene = compositor.scene;
    scene.beginFrame(night.readers, {});
    const outside = night.index(20, 20, Z);
    const under = night.index(20, 20, Z - 3);
    expect(night.readers.calendar.isDaylight).toBe(false);
    expect(night.readers.map.isOutdoor(outside)).toBe(true);
    expect(scene.lighting(outside)).toEqual({ night: 1, fog: 0 });
    expect(scene.lighting(under)).toEqual({ night: 0, fog: 0 });
    night.map.setFlag(outside, TileFlag.Grass, true);
    night.map.setFlag(outside, TileFlag.Smoothed, true);
    const t = scene.terrain(outside);
    expect(t.finish).toBe('smoothed');
    expect(t.flags & (SceneTerrainFlag.Grass | SceneTerrainFlag.Outdoor)).toBe(SceneTerrainFlag.Grass | SceneTerrainFlag.Outdoor);
    expect(t.flags & SceneTerrainFlag.Moss).toBe(0);
  });
});
