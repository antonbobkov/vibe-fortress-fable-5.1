/**
 * T-1526, 23 § Compositor and § Graphical mode, an artifact's mark: gold on the map in both modes, on
 * one that lies loose and on whoever has one on it, a foe's in its own colours; none in a container,
 * and nothing at all drawn for it on a map without one.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { loadContent } from '@content/loader';
import type { ArtifactDesign } from '@core/artifacts';
import { C, ItemFlag } from '@core/components';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import { glyphChars } from '@render/atlas';
import { Compositor } from '@render/compositor';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SceneLayers } from '@render/scene/scene';
import { ARTIFACT_MARK_KEY } from '@render/sprites/art/artifact';
import { SpriteAtlas } from '@render/sprites/atlas';
import type { ItemsSystem } from '@systems/items';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const AXE: ArtifactDesign = { type: 'great_axe', material: 'bronze', traits: ['bloodletter'], name: 'Stormfell' };
const registry = loadContent();
const palette = new Palette(registry);

function world(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  const core = (w.game.world.scheduler.byId('13') as ItemsSystem).core;
  const at = (dx: number): number => w.index(20 + dx, 20, Z);
  return { w, core, at, lay: (dx: number, flags = 0): EntityId => core.layArtifact(AXE, 3, at(dx), { road: 'vault', flags }) };
}

describe('T-1526 an artifact on the map', () => {
  it('ASCII: gold on its ground; a bearer keeps its letter over that ground, a foe is dark red on gold', () => {
    const { w, core, at, lay } = world('t1526-ascii');
    lay(0);
    const dwarf = w.spawnDwarf({ at: at(2) });
    const foe = w.spawnCreature('gloam_captain', at(4), 'hostile:gloam');
    w.spawnCreature('gloam_captain', at(6), 'hostile:gloam');
    core.attachToCarrier(lay(3), dwarf);
    core.attachToCarrier(lay(3, ItemFlag.Foreign), foe);
    const chest = w.spawnItem('chest', 'oak', at(8));
    core.putIn(lay(8), chest);
    // No sidebar: the map fills the screen from its corner.
    const cells = new Compositor({ registry, palette }).compose(w.readers, { camX: 10, camY: 10, z: Z, sidebarOpen: false, cursor: null }, 60, 40);
    const cell = (tile: number): ReturnType<typeof cells.get> => { const p = w.readers.map.unpack(tile); return cells.get(p.x - 10, p.y - 10); };
    const color = (id: string): unknown => palette.color(id);
    expect(cell(at(0))).toMatchObject({ fg: color('artifact_gold'), bg: color('artifact_ground') });
    expect(cell(at(2)).bg).toEqual(color('artifact_ground'));
    expect(cell(at(2)).fg).not.toEqual(color('artifact_gold'));
    expect(cell(at(4))).toMatchObject({ fg: color('artifact_captain'), bg: color('artifact_gold') });
    for (const other of [6, 8]) expect([color('artifact_ground'), color('artifact_gold')]).not.toContainEqual(cell(at(other)).bg);
  });

  it('T-1540: a captain on his archers\' tile comes first, and marks it at every turn of theirs, in both modes', () => {
    const { w, core, at, lay } = world('t1540-shared');
    const archers = [0, 1, 2].map(() => w.spawnCreature('gloam_archer', at(4), 'hostile:gloam'));
    const captain = w.spawnCreature('gloam_captain', at(4), 'hostile:gloam');
    core.attachToCarrier(lay(3, ItemFlag.Foreign), captain);
    const scene = new SceneLayers(registry);
    scene.beginFrame(w.readers, { animFrame: 0, reducedMotion: true });
    expect(scene.creatures(at(4)).map((c) => c.entity)).toEqual([captain, ...archers]);
    const p = w.readers.map.unpack(at(4));
    const shown = [0, 2, 4, 6].map((animFrame) =>
      new Compositor({ registry, palette }).compose(w.readers, { camX: 10, camY: 10, z: Z, sidebarOpen: false, cursor: null, animFrame }, 60, 40).get(p.x - 10, p.y - 10));
    for (const cell of shown) expect(cell).toMatchObject({ fg: palette.color('artifact_captain'), bg: palette.color('artifact_gold') });
  });

  it('marks the tile of one that lies under a body, which keeps its own colour', () => {
    const { w, at, lay } = world('t1526-body');
    lay(0);
    const body = w.spawnItem('corpse', 'granite', at(0));
    w.game.world.entities.add(body, C.Corpse, { species: registry.table('creatures').index('gloam_captain'), diedTick: 0, wornItems: [], dwarfName: null });
    const scene = new SceneLayers(registry);
    scene.beginFrame(w.readers, { animFrame: 0, reducedMotion: true });
    expect(scene.items(at(0))).toMatchObject({ entity: body, artUnder: true });
    expect(scene.items(at(0))?.art).toBeUndefined();
  });

  /** The map's sprite pictures of a scene round (20, 20), by an atlas made once. */
  const drawer = (w: TestWorld): { sprites: () => SpriteOp[]; stars: () => number; rims: () => SpriteOp[]; id: (key: string, anim?: string, facing?: number) => number } => {
    const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
    const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const sprites = (): SpriteOp[] => {
      const camera = new IsoCamera(w.readers.map);
      camera.resize(640, 480);
      camera.centreOn(20, 20, Z);
      const list = renderer.build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
      return list.levels.flatMap((l) => [...l.layers.flatMap((k) => k.ops), ...l.moving]).filter((op): op is SpriteOp => op.kind === 'sprite');
    };
    const id = (key: string, anim = 'idle', facing = 0): number => atlas.frame(atlas.resolve(key), anim, 0, facing).id;
    return { sprites, id, stars: () => sprites().filter((op) => op.frame.id === id(ARTIFACT_MARK_KEY)).length, rims: () => sprites().filter((op) => op.rim === palette.color('artifact_gold')) };
  };

  it('graphics: a gold rim round the one on the ground and round the piece a dwarf bears, a star on a foe who has one; none without one', () => {
    const { w, core, at, lay } = world('t1526-star');
    const { stars, rims, id: frame } = drawer(w);
    const dwarf = w.spawnDwarf({ at: at(2) });
    const captain = w.spawnCreature('gloam_captain', at(6), 'hostile:gloam');
    w.spawnItem('great_axe', 'bronze', at(-2));
    expect([stars(), rims().length]).toEqual([0, 0]);
    const id = lay(0);
    w.step(1);
    expect(stars()).toBe(0);
    expect(rims().map((op) => op.frame.id)).toEqual([frame('item:great_axe')]);
    const borne = lay(3);
    core.attachToCarrier(borne, dwarf);
    const eq = w.game.world.entities.get(dwarf, C.Equipment);
    if (eq === undefined) throw new Error('no kit');
    eq.weapon = borne;
    w.step(1);
    expect(stars()).toBe(0);
    expect(rims()).toHaveLength(2);
    core.attachToCarrier(lay(3, ItemFlag.Foreign), captain);
    w.step(1);
    expect(stars()).toBe(1);
    expect(rims()).toHaveLength(2);
    core.destroy(id, 'melted');
    w.step(1);
    expect(rims()).toHaveLength(1);
  });

  it('graphics: the rim is the artifact\'s alone, on top or behind another thing; one that does not show has a star', () => {
    const { w, at, lay } = world('t1526-heap');
    const { stars, rims, id: frame } = drawer(w);
    lay(0);
    w.spawnItem('raw_stone', 'granite', at(0));
    lay(4);
    const body = (dx: number): void => {
      const id = w.spawnItem('corpse', 'granite', at(dx));
      w.game.world.entities.add(id, C.Corpse, { species: registry.table('creatures').index('gloam_captain'), diedTick: 0, wornItems: [], dwarfName: null });
    };
    body(4);
    expect(rims().map((op) => op.frame.id)).toEqual([frame('item:great_axe'), frame('item:great_axe')]);
    expect(stars()).toBe(0);
    // Under two bodies the axe is not drawn: the star says it is there.
    body(4);
    w.step(1);
    expect(rims()).toHaveLength(1);
    expect(stars()).toBe(1);
  });
});
