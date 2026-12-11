/**
 * T-996: the body plans' shared creature pictures (`body:<plan>`, `art/creatures-base.ts`). Each
 * plan of `bodyPlans.json` has one, in greys for its species' colour, with the creatures'
 * animations and two drawn facings; a creature row with no art of its own resolves through its plan.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { BODY_BASES, BODY_KEYS } from '@render/sprites/art/creatures-base';
import { SpriteAtlas } from '@render/sprites/atlas';
import { Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { type SpriteDef, SpriteRegistry, SPRITES } from '@render/sprites/registry';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));
const FRAMES = { idle: 2, walk: 4, attack: 3, hurt: 1, lying: 1, asleep: 1 };

function draw(def: SpriteDef, anim: string, frame: number, facing: number): Raster {
  const r = new Raster(def.size.w, def.size.h);
  def.draw(r, { facing, anim, frame, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(def.anchor, STEEP_TILE_BASIS) });
  return r;
}

describe('T-996 the body plans\' creature pictures', () => {
  it('defines one body picture for each plan of bodyPlans.json, from a species of that plan', () => {
    const plans = registry.table<{ id: string }>('bodyPlans').ids().slice().sort();
    expect(BODY_KEYS).toEqual(plans.map((p) => `body:${p}`));
    const species = registry.table<{ id: string; plan: string }>('creatures');
    for (const [plan, base] of Object.entries(BODY_BASES)) expect(species.byId(base)?.plan, base).toBe(plan);
  });

  it('draws every animation frame in both facings, as its species is drawn for a tint, the humanoid turned to greys', () => {
    for (const key of BODY_KEYS) {
      const def = SPRITES.get(key) as SpriteDef;
      const base = SPRITES.get(`creature:${BODY_BASES[key.slice('body:'.length)] as string}`) as SpriteDef;
      // A species drawn for its colour's tint is the plan's picture as it is; one drawn in colour is turned to greys.
      const greys = base.tint !== 'species';
      expect(def.tint, key).toBe('species');
      expect(def.facings, key).toBe(2);
      expect(def.frames, key).toEqual(FRAMES);
      for (const [anim, n] of Object.entries(FRAMES)) {
        for (let f = 0; f < n; f += 1) {
          for (const facing of [0, 3]) {
            const r = draw(def, anim, f, facing);
            let opaque = 0;
            for (let p = 0; p < r.width * r.height; p += 1) {
              if ((r.data[p * 4 + 3] as number) === 0) continue;
              opaque += 1;
              if (greys) expect(r.data[p * 4] === r.data[p * 4 + 1] && r.data[p * 4 + 1] === r.data[p * 4 + 2], `${key} ${anim} ${f} grey`).toBe(true);
            }
            expect(opaque, `${key} ${anim} ${f} ${facing}`).toBeGreaterThan(0);
            if (!greys) expect(Array.from(r.data), `${key} ${anim} ${f} ${facing}`).toEqual(Array.from(draw(base, anim, f, facing).data));
          }
        }
      }
    }
  });

  it('resolves a creature row with no art of its own through its plan, in its species\' colour', () => {
    const sprites = new SpriteRegistry();
    for (const key of BODY_KEYS) sprites.define(SPRITES.get(key) as SpriteDef);
    const atlas = SpriteAtlas.build(registry, palette, null, { masks, sprites });
    const species = registry.table<{ id: string; plan: string; fg: string }>('creatures');
    for (const id of species.ids()) {
      const row = species.byId(id) as { plan: string; fg: string };
      const s = atlas.resolve(`creature:${id}`);
      expect(s.via, id).toBe(`body:${row.plan}`);
      expect(s.coverage, id).toBe('shared');
      expect(s.fg, id).toBe(palette.has(row.fg) ? palette.color(row.fg) : null);
    }
  });
});
