/**
 * T-1573: how the map shows the great beasts (18 § Great beasts), a hidden one's eyes, a magpie's nest
 * and vermin among goods (08 § Habits, § Vermin), in both modes and in the hover line.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { glyphChars } from '@render/atlas';
import { Compositor } from '@render/compositor';
import { EYES_BLINK_PERIOD_MS, FLUID_ANIM_MS, ISO_FRAME_MS, ISO_GREAT_RING, ISO_NEST_UP_PX, ISO_VERMIN_AT } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawOp, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import type { ThreatsReader } from '@systems/threats';
import { tileContents } from '@ui/panels/look';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const strings = new Strings();
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const BLINK = EYES_BLINK_PERIOD_MS / FLUID_ANIM_MS - 1;

function world(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: (START_HOUR + 4) * TICKS_PER_HOUR });
  const at = (dx: number, up = 0): TileIndex => w.index(20 + dx, 20, Z + up);
  const foe = (species: string, tile: TileIndex) => {
    const id = w.spawnCreature(species, tile, 'hostile:beast');
    const hostile = { partyId: 0, role: 'beast', behaviorState: 'approach', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 };
    w.game.world.entities.add(id, C.Hostile, hostile);
    return { id, hostile: w.game.world.entities.get(id, C.Hostile) as typeof hostile };
  };
  const cell = (tile: TileIndex, animFrame = 0, reducedMotion = false) => {
    const p = w.readers.map.unpack(tile);
    return new Compositor({ registry, palette }).compose(w.readers, { camX: 10, camY: 10, z: p.z, sidebarOpen: false, cursor: null, animFrame, reducedMotion }, 60, 40).get(p.x - 10, p.y - 10);
  };
  const ops = (animMs = 0, reducedMotion = true): DrawOp[] => {
    const camera = new IsoCamera(w.readers.map);
    camera.resize(640, 480);
    camera.centreOn(20, 20, Z);
    const list = new IsoRenderer({ registry, palette, atlas }).build({ readers: w.readers, view: { reducedMotion }, camera, marks: [], animMs });
    return list.levels.flatMap((l) => [...l.layers.flatMap((k) => k.ops), ...l.moving]);
  };
  const drawn = (key: string, animMs = 0, reducedMotion = true): SpriteOp[] => {
    const def = atlas.resolve(key).def;
    if (def === undefined || def === null) throw new Error(`no ${key}`);
    const ids = new Set(Object.entries(def.frames).flatMap(([anim, n]) => Array.from({ length: n ?? 0 }, (_, k) => Array.from({ length: 4 }, (_f, f) => atlas.frame(atlas.resolve(key), anim, k * ISO_FRAME_MS, f).id)).flat()));
    return ops(animMs, reducedMotion).filter((op): op is SpriteOp => op.kind === 'sprite' && ids.has(op.frame.id));
  };
  const hover = (tile: TileIndex): string => tileContents(w.readers, registry, strings, tile);
  return { w, at, foe, cell, ops, drawn, hover };
}

const color = (id: string): number => palette.color(id) as number;
const ch = (c: string): number => glyphChars(registry).indexOf(c);

describe('T-1573 a great beast on the map', () => {
  it('is white on red in glyphs, on a ring wider than its tile in graphics; another foe is as it was', () => {
    const { w, at, foe, cell, ops } = world('t1573-great');
    foe('hill_giant', at(0));
    w.spawnCreature('gloam_warrior', at(4), 'hostile:gloam');
    expect(cell(at(0))).toEqual({ glyph: ch('J'), fg: color('white'), bg: color('hostile') });
    expect(cell(at(4))).toMatchObject({ fg: color('hostile') });
    const rings = ops().filter((op) => op.kind === 'diamond' && op.color === palette.color('hostile')).map((op) => (op.kind === 'diamond' ? `${op.w}x${op.h}` : ''));
    expect(new Set(rings)).toEqual(new Set([ISO_GREAT_RING.join('x'), '22x12']));
  });

  it('sits by the gate and at its meal until it is struck', () => {
    const { at, foe, ops } = world('t1573-feast');
    const { hostile } = foe('hill_giant', at(0));
    const shows = (anim: string, frame: number): boolean => {
      const giant = atlas.resolve('creature:hill_giant');
      const ids = [0, 1, 2, 3].map((f) => atlas.frame(giant, anim, frame * ISO_FRAME_MS, f).id);
      return ops().some((op) => op.kind === 'sprite' && ids.includes(op.frame.id));
    };
    hostile.behaviorState = 'approach';
    expect(shows('feast', 0)).toBe(false);
    for (const state of ['sit', 'eat']) {
      hostile.behaviorState = state;
      expect(shows('feast', 0), state).toBe(true);
    }
    hostile.behaviorState = 'attack';
    expect(shows('feast', 0)).toBe(false);
  });

  it('over an outdoor tile a red mark, up to five levels up, over what stands there', () => {
    const { w, at, foe, cell, drawn, hover } = world('t1573-above');
    const ground = cell(at(0));
    const { hostile } = foe('hill_giant', at(0, 2));
    w.spawnDwarf({ at: at(0) });
    expect(cell(at(0))).toEqual({ glyph: ch('▲'), fg: color('hostile'), bg: ground.bg });
    expect(drawn('mark:above')).toHaveLength(1);
    expect(hover(at(0))).toMatch(/ · hill giant, 2 levels up$/);
    hostile.stealthed = true;
    expect(cell(at(0)).glyph).toBe(ch('☺'));
    expect(drawn('mark:above')).toHaveLength(0);
  });
});

describe('T-1573 two eyes in the dark', () => {
  it('shows them, and nothing else, of a hidden great beast that stands still near; they blink but with Reduced motion', () => {
    const { w, at, foe, cell, drawn, hover } = world('t1573-eyes');
    const { hostile } = foe('hill_giant', at(0));
    hostile.stealthed = true;
    const ground = cell(at(0));
    expect(drawn('mark:eyes')).toHaveLength(0);
    w.spawnDwarf({ at: at(5) });
    expect(cell(at(0))).toEqual({ glyph: ch(':'), fg: color('red'), bg: ground.bg });
    expect(cell(at(0), BLINK).glyph).not.toBe(ch(':'));
    expect(cell(at(0), BLINK, true).glyph).toBe(ch(':'));
    expect([drawn('mark:eyes', 100, false).length, drawn('mark:eyes', 300, false).length, drawn('mark:eyes', 100, true).length]).toEqual([0, 1, 1]);
    expect(drawn('creature:hill_giant')).toHaveLength(0);
    expect(hover(at(0))).toMatch(/ · Two eyes in the dark$/);
    // Spotted, it is a beast.
    hostile.spotted = true;
    expect(drawn('mark:eyes')).toHaveLength(0);
    expect(cell(at(0)).glyph).toBe(ch('J'));
  });

  it('18 names it within 12 tiles of an outer door or of one of the hall under the sky, standing still; never a thief', () => {
    const { w, at, foe } = world('t1573-eyes-who');
    const eyes = (): readonly EntityId[] => w.readers.of<ThreatsReader>('18').hiddenEyes();
    const beast = foe('hill_giant', at(0));
    const thief = foe('gloam_snatcher', at(1));
    beast.hostile.stealthed = thief.hostile.stealthed = true;
    expect(eyes()).toEqual([]);
    const far = w.spawnDwarf({ at: at(13) });
    expect(eyes()).toEqual([]);
    w.game.world.entities.destroy(far);
    const near = w.spawnDwarf({ at: at(12) });
    expect(eyes()).toEqual([beast.id]);
    const motion = w.game.world.entities.get(beast.id, C.Motion);
    if (motion === undefined) throw new Error('no motion');
    w.game.world.entities.add(beast.id, C.Motion, { ...motion, pathId: 7 });
    expect(eyes()).toEqual([]);
    w.game.world.entities.add(beast.id, C.Motion, { ...motion, pathId: 0 });
    w.game.world.entities.destroy(near);
    expect(eyes()).toEqual([]);
    for (const y of [19, 21]) w.map.setKind(w.index(14, y, Z), TileKind.Wall, w.map.materialAt(at(0)));
    w.buildUnchecked('door', at(-6), 'oak');
    expect(eyes()).toEqual([beast.id]);
  });
});

describe('T-1573 a nest', () => {
  it('sits in its tree in place of what lies there, bright while it holds a thing', () => {
    const { w, at, cell, drawn, hover } = world('t1573-nest');
    w.map.setKind(at(0), TileKind.Tree, w.map.materialAt(at(0)));
    const ring = w.spawnItem('ring', 'silver', at(0));
    let held = 1;
    Object.assign(w.readers.of<object>('08'), { nests: () => new Map([[at(0), held]]) });
    expect(cell(at(0))).toMatchObject({ glyph: ch('Ö'), fg: color('gold_yellow') });
    const nest = atlas.resolve('mark:nest');
    const shown = drawn('mark:nest');
    expect(shown.map((op) => op.frame.id)).toEqual([atlas.frame(nest, 'full', 0, 0).id]);
    expect(drawn('item:ring')).toHaveLength(0);
    expect(hover(at(0))).toMatch(/, with a magpie's nest: 1 thing$/);
    held = 0;
    w.game.world.entities.destroy(ring);
    expect(cell(at(0))).toMatchObject({ glyph: ch('Ö'), fg: color('nut_brown') });
    expect(drawn('mark:nest').map((op) => op.frame.id)).toEqual([atlas.frame(nest, 'idle', 0, 0).id]);
    expect(ISO_NEST_UP_PX).toBeGreaterThan(0);
  });
});

describe('T-1573 rats in a larder', () => {
  it('stand off the middle of goods and take turns with them; never over a dwarf', () => {
    const { w, at, cell, drawn, hover } = world('t1573-rats');
    const bare = w.spawnCreature('rat', at(4), 'wild');
    w.step(0);
    const middle = drawn('creature:rat')[0];
    w.game.world.entities.destroy(bare);
    w.spawnItem('raw_stone', 'granite', at(0));
    const goods = cell(at(0));
    for (let k = 0; k < 3; k += 1) w.spawnCreature('rat', at(0), 'wild');
    const seen = [0, 2].map((f) => cell(at(0), f).glyph);
    expect(new Set(seen)).toEqual(new Set([ch('r'), goods.glyph]));
    expect(cell(at(0), 0, true).glyph).toBe(ch('r'));
    const rats = drawn('creature:rat');
    expect(rats).toHaveLength(ISO_VERMIN_AT.length);
    expect(new Set(rats.map((op) => `${op.x},${op.y}`)).size).toBe(3);
    expect(middle).toBeDefined();
    expect(hover(at(0))).toMatch(/^1 granite stone · 3 rats$/);
    w.spawnDwarf({ at: at(0) });
    for (const f of [0, 2, 4, 6]) expect(cell(at(0), f).glyph).toBe(ch('☺'));
  });
});

describe("T-1594 the beavers' dam", () => {
  it('is a heap of logs on its floor, lying from bank to bank, and says so', () => {
    const { w, at, cell, drawn, hover } = world('t1594-dam');
    for (let y = 16; y <= 24; y += 1) w.carve(w.index(20, y, Z), TileKind.Open, 0);
    const top = at(0);
    w.carve(top, TileKind.Floor, registry.table('materials').index('oak'));
    w.step(1);
    Object.assign(w.readers.of<object>('08'), { dams: () => new Map([[top, true], [w.map.below(top), true]]) });
    expect(cell(top)).toMatchObject({ glyph: ch('╪'), fg: color('meal_brown'), bg: color('water_bg') });
    // The banks lie west and east: across the picture's v.
    const dam = atlas.resolve('building:beaver_dam');
    expect(drawn('building:beaver_dam').map((op) => op.frame.id)).toEqual([atlas.frame(dam, 'idle', 0, 1).id]);
    expect(hover(top)).toMatch(/, a beavers' dam$/);
  });
});
