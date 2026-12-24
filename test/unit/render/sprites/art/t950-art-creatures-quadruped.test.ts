import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import {
  ADULT_FRAMES,
  GREAT_FRAME,
  isGreat,
  QUADRUPED_BUILDS,
  QUADRUPED_CLASSES,
  QUADRUPED_SPRITES,
  QUADRUPED_YOUNG,
  quadrupedClass,
  YOUNG_FRAMES,
  youngSize,
} from '@render/sprites/art/creatures-quadruped';
import { OUTLINE_COLOR, Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { drawnFacings, SPRITES, type SpriteDef } from '@render/sprites/registry';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));

interface CreatureRow {
  readonly id: string;
  readonly plan: string;
  readonly size: number;
  readonly breeding?: unknown;
}
const creatures = registry.table<CreatureRow>('creatures');
const quadrupeds = creatures.ids().map((id) => creatures.byId(id) as CreatureRow).filter((r) => r.plan === 'quadruped');

function drawFrame(def: SpriteDef, facing: number, anim: string, frame: number): Raster {
  const r = new Raster(def.size.w, def.size.h);
  def.draw(r, { facing, anim, frame, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(def.anchor, STEEP_TILE_BASIS) });
  return r;
}

/** The edges of its frame a drawing touches: none when it is drawn inside it. */
function edgesTouched(r: Raster): string {
  let out = '';
  for (let x = 0; x < r.width; x += 1) if (r.alphaAt(x, 0) !== 0) out += 'top ';
  for (let x = 0; x < r.width; x += 1) if (r.alphaAt(x, r.height - 1) !== 0) out += 'bottom ';
  for (let y = 0; y < r.height; y += 1) if (r.alphaAt(0, y) !== 0) out += 'left ';
  for (let y = 0; y < r.height; y += 1) if (r.alphaAt(r.width - 1, y) !== 0) out += 'right ';
  return Array.from(new Set(out.trim().split(' '))).join(' ');
}

describe('T-950 the quadrupeds\' art', () => {
  it('has a build for every quadruped row, in its row\'s size class; a build may wait for its row', () => {
    const ids = QUADRUPED_BUILDS.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(quadrupeds.filter((r) => !ids.includes(r.id)).map((r) => r.id)).toEqual([]);
    for (const b of QUADRUPED_BUILDS) {
      const row = creatures.byId(b.id);
      if (row === undefined) continue;
      expect(row.plan, b.id).toBe('quadruped');
      expect(quadrupedClass(b.size).name, b.id).toBe(quadrupedClass(row.size).name);
    }
  });

  it('draws the young of every quadruped that breeds', () => {
    expect(quadrupeds.filter((r) => r.breeding !== undefined && !QUADRUPED_YOUNG.includes(r.id)).map((r) => r.id)).toEqual([]);
  });

  it('registers creature:<id> and creature-young:<id> with the frames, facings, tint and frame size of their class', () => {
    expect(QUADRUPED_SPRITES).toHaveLength(QUADRUPED_BUILDS.length + QUADRUPED_YOUNG.length);
    for (const def of QUADRUPED_SPRITES) {
      expect(SPRITES.get(def.key)).toBe(def);
      const young = def.key.startsWith('creature-young:');
      const id = def.key.slice(def.key.indexOf(':') + 1);
      const b = QUADRUPED_BUILDS.find((x) => x.id === id) as (typeof QUADRUPED_BUILDS)[number];
      const cls = !young && isGreat(b) ? GREAT_FRAME : quadrupedClass(young ? youngSize(b.size) : b.size);
      expect(def.size, def.key).toEqual({ w: cls.w, h: cls.h });
      expect(def.anchor).toEqual(cls.anchor);
      expect(def.facings).toBe(2);
      expect(def.tint).toBe('species');
      expect(def.frames).toEqual(young ? YOUNG_FRAMES : ADULT_FRAMES);
    }
    expect(ADULT_FRAMES).toEqual({ idle: 2, walk: 4, attack: 3, hurt: 1, lying: 1, asleep: 1 });
    expect(YOUNG_FRAMES).toEqual({ idle: 2, walk: 4 });
    expect(QUADRUPED_CLASSES.map((c) => [c.name, c.w, c.h])).toEqual([
      ['tiny', 24, 20],
      ['small', 34, 26],
      ['medium', 38, 34],
      ['large', 48, 40],
      ['huge', 60, 48],
    ]);
  });

  it('draws every frame of every facing inside its frame, in greys and the outline, the front and back drawings different', () => {
    // The parts these keep in colours of their own (a horn, a face, an eye that shines) are no greys.
    const painted = new Set(QUADRUPED_BUILDS.filter((b) => [b.hornColor, b.faceColor, b.eyeShine, b.incisors, b.saddle].some((v) => v !== undefined)).flatMap((b) => [`creature:${b.id}`, `creature-young:${b.id}`]));
    const clipped: string[] = [];
    for (const def of QUADRUPED_SPRITES) {
      for (const anim of Object.keys(def.frames)) {
        for (let f = 0; f < (def.frames[anim] as number); f += 1) {
          const drawn = drawnFacings(def.facings).map((facing) => drawFrame(def, facing, anim, f));
          for (const r of drawn) {
            expect(r.empty(), `${def.key} ${anim} ${f}`).toBe(false);
            const edges = edgesTouched(r);
            if (edges !== '') clipped.push(`${def.key} ${anim} ${f}: ${edges}`);
            for (let at = 0; at < r.data.length; at += 4) {
              if ((r.data[at + 3] as number) === 0) continue;
              const c = ((r.data[at] as number) << 16) | ((r.data[at + 1] as number) << 8) | (r.data[at + 2] as number);
              const greyPixel = r.data[at] === r.data[at + 1] && r.data[at + 1] === r.data[at + 2];
              if (!greyPixel && !painted.has(def.key)) expect(c, `${def.key}: a pixel neither grey nor the outline`).toBe(OUTLINE_COLOR);
            }
          }
          expect(Buffer.from((drawn[0] as Raster).data).equals(Buffer.from((drawn[1] as Raster).data)), `${def.key} ${anim} ${f}`).toBe(false);
        }
      }
    }
    expect(clipped, 'frames that touch their edge').toEqual([]);
  });

  it('shows a different picture for each frame of an animation', () => {
    for (const def of QUADRUPED_SPRITES) {
      const walk = [0, 1, 2, 3].map((f) => Buffer.from(drawFrame(def, 0, 'walk', f).data).toString('base64'));
      expect(new Set(walk).size, def.key).toBeGreaterThanOrEqual(3);
      const idle = [0, 1].map((f) => Buffer.from(drawFrame(def, 0, 'idle', f).data).toString('base64'));
      expect(new Set(idle).size, def.key).toBe(2);
    }
  });

  it('gives every quadruped row art of its own in the game\'s atlas (the sheet\'s coverage count)', () => {
    const atlas = SpriteAtlas.build(registry, palette, null, { masks });
    for (const row of quadrupeds) {
      const s = atlas.resolve(`creature:${row.id}`);
      expect(s.coverage, row.id).toBe('own');
      expect(s.tint).toBe('species');
      expect(s.fg).not.toBeNull();
    }
    for (const id of QUADRUPED_YOUNG) expect(atlas.resolve(`creature-young:${id}`).coverage === 'glyph').toBe(false);
    expect(atlas.coverage().creature.own).toBeGreaterThanOrEqual(quadrupeds.length);
  });

  it('draws the same bytes every time', () => {
    const def = QUADRUPED_SPRITES[0] as SpriteDef;
    expect(Buffer.from(drawFrame(def, 3, 'attack', 1).data).equals(Buffer.from(drawFrame(def, 3, 'attack', 1).data))).toBe(true);
  });
});
