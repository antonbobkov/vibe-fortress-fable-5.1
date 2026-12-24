import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { MONSTER_CREATURES, MONSTER_SPRITES } from '@render/sprites/art/creatures-monsters';
import { OTHER_CREATURES, OTHER_FRAMES, OTHER_SPRITES, SIZE_CLASSES, sizeClass } from '@render/sprites/art/creatures-other';
import { OUTLINE_COLOR, Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { drawnFacings, SPRITES, type SpriteDef } from '@render/sprites/registry';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));

interface CreatureRow {
  readonly id: string;
  readonly plan: string;
  readonly size: number;
}
const creatures = registry.table<CreatureRow>('creatures');
const others = creatures.ids().map((id) => creatures.byId(id) as CreatureRow).filter((r) => r.plan !== 'humanoid' && r.plan !== 'quadruped');

/** The rigs' two tables: the first creatures', and the later animals' and great beasts'. */
const BUILDS = [...OTHER_CREATURES, ...MONSTER_CREATURES];
const DRAWN = [...OTHER_SPRITES, ...MONSTER_SPRITES];

function drawFrame(def: SpriteDef, facing: number, anim: string, frame: number): Raster {
  const r = new Raster(def.size.w, def.size.h);
  def.draw(r, { facing, anim, frame, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(def.anchor, STEEP_TILE_BASIS) });
  return r;
}

/** The edges of its frame a drawing touches: none when it is drawn inside it with a clear pixel round it. */
function edgesTouched(r: Raster): string {
  const out: string[] = [];
  for (let x = 0; x < r.width; x += 1) if (r.alphaAt(x, 0) !== 0) out.push('top');
  for (let x = 0; x < r.width; x += 1) if (r.alphaAt(x, r.height - 1) !== 0) out.push('bottom');
  for (let y = 0; y < r.height; y += 1) if (r.alphaAt(0, y) !== 0) out.push('left');
  for (let y = 0; y < r.height; y += 1) if (r.alphaAt(r.width - 1, y) !== 0) out.push('right');
  return Array.from(new Set(out)).join(' ');
}

const bytes = (r: Raster): string => Buffer.from(r.data).toString('base64');

describe('T-952 the art of the crawlers, serpents, the bird, the fish and the Hollow Maw', () => {
  it('has a build for every creature row that is neither humanoid nor quadruped, in its row\'s size class; a build may wait for its row', () => {
    const ids = BUILDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(others.filter((r) => !ids.includes(r.id)).map((r) => r.id)).toEqual([]);
    for (const c of BUILDS) {
      const row = creatures.byId(c.id);
      if (row === undefined) continue;
      expect(c.plan, c.id).toBe(row.plan);
      expect(sizeClass(c.size).name, c.id).toBe(sizeClass(row.size).name);
    }
  });

  it('registers creature:<id> with the frames, facings, tint and frame size of its class, as the other creature batches do', () => {
    expect(DRAWN).toHaveLength(BUILDS.length);
    expect(OTHER_FRAMES).toEqual({ idle: 2, walk: 4, attack: 3, hurt: 1, lying: 1, asleep: 1 });
    expect(SIZE_CLASSES.map((c) => [c.name, c.w, c.h])).toEqual([
      ['tiny', 24, 20],
      ['small', 34, 26],
      ['medium', 38, 34],
      ['large', 48, 40],
      ['huge', 60, 48],
    ]);
    for (const def of DRAWN) {
      expect(SPRITES.get(def.key)).toBe(def);
      const c = BUILDS.find((x) => `creature:${x.id}` === def.key) as (typeof BUILDS)[number];
      const cls = c.great === true ? def.size : sizeClass(c.size);
      expect(def.size, def.key).toEqual({ w: cls.w, h: cls.h });
      expect(def.anchor.x).toBeGreaterThan(0);
      expect(def.anchor.x).toBeLessThan(cls.w);
      expect(def.anchor.y).toBeGreaterThan(0);
      expect(def.anchor.y).toBeLessThan(cls.h);
      expect(def.facings).toBe(2);
      expect(def.tint).toBe('species');
      expect(def.frames).toEqual(OTHER_FRAMES);
    }
  });

  it('draws every frame of both drawings inside its frame, in greys and the outline, the front and back drawings different', () => {
    // The parts these paint in colours of their own (a flame, a beak) are no greys.
    const painted = new Set(MONSTER_SPRITES.map((d) => d.key));
    const clipped: string[] = [];
    for (const def of DRAWN) {
      for (const anim of Object.keys(def.frames)) {
        for (let f = 0; f < (def.frames[anim] as number); f += 1) {
          const drawn = drawnFacings(def.facings).map((facing) => drawFrame(def, facing, anim, f));
          for (const r of drawn) {
            expect(r.empty(), `${def.key} ${anim} ${f}`).toBe(false);
            const edges = edgesTouched(r);
            if (edges !== '') clipped.push(`${def.key} ${anim} ${f}: ${edges}`);
            for (let at = 0; at < r.data.length; at += 4) {
              if ((r.data[at + 3] as number) === 0) continue;
              const greyPixel = r.data[at] === r.data[at + 1] && r.data[at + 1] === r.data[at + 2];
              if (greyPixel || painted.has(def.key)) continue;
              const c = ((r.data[at] as number) << 16) | ((r.data[at + 1] as number) << 8) | (r.data[at + 2] as number);
              expect(c, `${def.key}: a pixel neither grey nor the outline`).toBe(OUTLINE_COLOR);
            }
          }
          expect(bytes(drawn[0] as Raster) === bytes(drawn[1] as Raster), `${def.key} ${anim} ${f}`).toBe(false);
        }
      }
    }
    expect(clipped, 'frames that touch their edge').toEqual([]);
  });

  it('shows a different picture for each frame of an animation, and a different one in each animation', () => {
    for (const def of DRAWN) {
      const walk = [0, 1, 2, 3].map((f) => bytes(drawFrame(def, 0, 'walk', f)));
      expect(new Set(walk).size, def.key).toBe(4);
      const idle = [0, 1].map((f) => bytes(drawFrame(def, 0, 'idle', f)));
      expect(new Set(idle).size, def.key).toBe(2);
      const attack = [0, 1, 2].map((f) => bytes(drawFrame(def, 0, 'attack', f)));
      expect(new Set(attack).size, def.key).toBe(3);
      const still = ['hurt', 'lying', 'asleep'].map((a) => bytes(drawFrame(def, 0, a, 0)));
      expect(new Set([idle[0], ...still]).size, def.key).toBe(4);
    }
  });

  it('gives every row of the batch art of its own in the game\'s atlas (the sheet\'s coverage count)', () => {
    const atlas = SpriteAtlas.build(registry, palette, null, { masks });
    for (const row of others) {
      const s = atlas.resolve(`creature:${row.id}`);
      expect(s.coverage, row.id).toBe('own');
      expect(s.tint).toBe('species');
      expect(s.fg, row.id).not.toBeNull();
    }
    expect(atlas.coverage().creature.own).toBeGreaterThanOrEqual(others.length);
  });

  it('draws the same bytes every time', () => {
    for (const def of DRAWN) expect(bytes(drawFrame(def, 3, 'attack', 1))).toBe(bytes(drawFrame(def, 3, 'attack', 1)));
  });
});
