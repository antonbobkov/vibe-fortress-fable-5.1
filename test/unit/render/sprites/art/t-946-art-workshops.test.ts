import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { PIECE_ANCHOR, PIECE_SIZE, pieceAnim, WORK_FRAMES, WORKSHOP_FOOTPRINTS } from '@render/sprites/art/workshops';
import { SpriteAtlas } from '@render/sprites/atlas';
import { OUTLINE_COLOR, type Raster } from '@render/sprites/raster';
import { drawnFacing, SpriteRegistry, SPRITES } from '@render/sprites/registry';

interface BuildingRow {
  readonly id: string;
  readonly footprint: { readonly w: number; readonly h: number };
  readonly tags: readonly string[];
}

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));
const buildings = registry.table<BuildingRow>('buildings');
const multiTile = buildings
  .ids()
  .map((id) => buildings.byId(id) as BuildingRow)
  .filter((row) => row.footprint.w * row.footprint.h > 1);

/** The workshops' sprites alone, so the atlas is the batch's. */
function workshopSprites(): SpriteRegistry {
  const reg = new SpriteRegistry();
  for (const id of Object.keys(WORKSHOP_FOOTPRINTS)) reg.define(SPRITES.get(`building:${id}`) as never);
  return reg;
}

const atlas = SpriteAtlas.build(registry, palette, null, { masks, sprites: workshopSprites() });

function drawn(r: Raster): number {
  let n = 0;
  for (let y = 0; y < r.height; y += 1) for (let x = 0; x < r.width; x += 1) if (r.alphaAt(x, y) > 0) n += 1;
  return n;
}

/** A workshop's pieces put together as the map lays them, in a facing (the buildings layer's rule). */
function assemble(id: string, facing: number, working: boolean): Raster {
  const { w, h } = WORKSHOP_FOOTPRINTS[id] as { w: number; h: number };
  const s = atlas.resolve(`building:${id}`);
  const out = atlas.pixels(atlas.frame(s, pieceAnim(0, 0), 0, 0)).crop(0, 0, 4 * 32 + 8, 4 * 24 + PIECE_SIZE.h);
  out.data.fill(0);
  const ox = out.width / 2;
  const oy = PIECE_SIZE.h - 12;
  const tiles: [number, number][] = [];
  for (let u = 0; u < w; u += 1) for (let v = 0; v < h; v += 1) tiles.push([u, v]);
  tiles.sort((a, b) => a[0] + a[1] - b[0] - b[1] || a[0] - b[0]);
  for (const [u, v] of tiles) {
    const [a, b] = drawnFacing(2, facing).flip ? [v, u] : [u, v];
    const name = working && s.def?.frames[pieceAnim(a, b, true)] !== undefined ? pieceAnim(a, b, true) : pieceAnim(a, b);
    const ref = atlas.frame(s, name, 0, facing);
    out.draw(atlas.pixels(ref), ox + (u - v) * 16 - ref.anchor.x, oy + (u + v) * 12 - ref.anchor.y);
  }
  return out;
}

describe('T-946 art: the multi-tile workshops', () => {
  it('draws every multi-tile building of the content, at its footprint', () => {
    expect(multiTile.length).toBe(29);
    expect(Object.keys(WORKSHOP_FOOTPRINTS).sort()).toEqual(multiTile.map((r) => r.id).sort());
    for (const row of multiTile) expect(WORKSHOP_FOOTPRINTS[row.id]).toEqual({ w: row.footprint.w, h: row.footprint.h });
  });

  it('gives every row of the batch art of its own', () => {
    for (const row of multiTile) {
      const s = atlas.resolve(`building:${row.id}`);
      expect(s.coverage, row.id).toBe('own');
      expect(s.tint).toBe('material');
    }
    expect(atlas.coverage().building.own).toBe(29);
  });

  it('defines one piece per footprint tile in two drawn facings, each frame 34 x 72 with the tile top centre at (17, 58)', () => {
    for (const row of multiTile) {
      const def = SPRITES.get(`building:${row.id}`);
      expect(def, row.id).toBeDefined();
      if (def === undefined) continue;
      expect(def.size).toEqual({ w: 34, h: 72 });
      expect(def.anchor).toEqual({ x: 17, y: 58 });
      expect(def.facings).toBe(2);
      const pieces = Object.keys(def.frames).filter((a) => !a.includes('/'));
      expect(pieces.length).toBe(row.footprint.w * row.footprint.h);
      for (let u = 0; u < row.footprint.w; u += 1) for (let v = 0; v < row.footprint.h; v += 1) expect(def.frames[pieceAnim(u, v)]).toBe(1);
      for (const [anim, n] of Object.entries(def.frames)) if (anim.endsWith('/work')) expect(n).toBe(WORK_FRAMES);
    }
    expect(PIECE_SIZE).toEqual({ w: 34, h: 72 });
    expect(PIECE_ANCHOR).toEqual({ x: 17, y: 58 });
  });

  it('gives a working loop to the workshops that burn, and to those that move', () => {
    const loops = (id: string): number => Object.keys(SPRITES.get(`building:${id}`)?.frames ?? {}).filter((a) => a.endsWith('/work')).length;
    for (const row of multiTile) if (row.tags.includes('fire')) expect(loops(row.id), row.id).toBeGreaterThan(0);
    for (const id of ['loom', 'mechanic', 'carpenter', 'farmers_workshop', 'alchemist', 'runeforge']) expect(loops(id), id).toBeGreaterThan(0);
    for (const id of ['mason', 'bowyer', 'wagon', 'nitre_bed']) expect(loops(id), id).toBe(0);
  });

  it('draws every frame inside its frame: something in each piece, nothing touching the top', () => {
    for (const row of multiTile) {
      const s = atlas.resolve(`building:${row.id}`);
      const def = s.def;
      if (def === null) throw new Error(row.id);
      for (const [anim, n] of Object.entries(def.frames)) {
        for (let f = 0; f < n; f += 1) {
          for (const facing of [0, 3]) {
            const ref = atlas.frame(s, anim, f * ISO_FRAME_MS, facing);
            expect([ref.w, ref.h]).toEqual([34, 72]);
            const px = atlas.pixels(ref);
            expect(drawn(px), `${row.id} ${anim} ${f} ${facing}`).toBeGreaterThan(80);
            for (let x = 0; x < px.width; x += 1) expect(px.alphaAt(x, 0), `${row.id} ${anim} top row`).toBe(0);
          }
        }
      }
    }
  });

  it('moves in its working loop and shows its far sides from the back', () => {
    const s = atlas.resolve('building:forge');
    const work = (f: number): Raster => atlas.pixels(atlas.frame(s, pieceAnim(0, 0, true), f * ISO_FRAME_MS, 0));
    const still = atlas.pixels(atlas.frame(s, pieceAnim(0, 0), 0, 0));
    expect(Buffer.from(work(0).data).equals(Buffer.from(still.data))).toBe(false);
    expect(Buffer.from(work(0).data).equals(Buffer.from(work(1).data))).toBe(false);
    const front = atlas.pixels(atlas.frame(s, pieceAnim(0, 0), 0, 0));
    const back = atlas.pixels(atlas.frame(s, pieceAnim(0, 0), 0, 3));
    expect(Buffer.from(front.data).equals(Buffer.from(back.data))).toBe(false);
  });

  it('puts the pieces back together with no outline along the cuts between them', () => {
    // The trade depot's floor is bare where the pieces (1, 0), (2, 0), (1, 1) and (2, 1) meet, at view (2, 1), and at its mirror (1, 2):
    // the floor runs on across both cuts there, with no outline.
    for (const facing of [0, 1, 2, 3]) {
      const r = assemble('trade_depot', facing, false);
      for (const [u, v] of [[2, 1], [1, 2]] as const) {
        const x = r.width / 2 + (u - v) * 16;
        const y = PIECE_SIZE.h - 12 + (u + v - 1) * 12 - 1;
        for (const [dx, dy] of [[0, 1], [-3, 3], [3, 3]] as const) {
          const p = r.get(x + dx, y + dy);
          const at = `facing ${facing} at (${u}, ${v}) + ${dx},${dy}`;
          expect(p.a, at).toBe(1);
          expect(p.c, at).not.toBe(OUTLINE_COLOR);
        }
      }
    }
  });

  it('draws the same bytes every time', () => {
    const [once, again] = [0, 1].map(() => SpriteAtlas.build(registry, palette, null, { masks, sprites: workshopSprites() }).drawAll()) as [SpriteAtlas, SpriteAtlas];
    expect(again.pages.length).toBe(once.pages.length);
    once.pages.forEach((p, i) => expect(Buffer.from(p.data).equals(Buffer.from((again.pages[i] as Raster).data))).toBe(true));
  });
});
