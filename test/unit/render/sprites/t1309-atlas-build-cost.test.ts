/**
 * T-1309: the atlas's build made cheaper without changing a pixel. `drawBox` tests only the columns a
 * face can lie in, and a workshop piece's relit mirror is made with the piece and replayed when the atlas
 * asks for it. Each is held here to what it replaced: the boxes to the old drawing, pixel for pixel and
 * call for call, and a replayed mirror to one drawn afresh.
 */
import { describe, expect, it } from 'vitest';
import { hash01 } from '@render/sprites/raster';
import { LayeredRaster } from '@render/sprites/atlas';
import {
  type Box,
  drawBox,
  drawMirrorLit,
  type Face,
  type FaceShader,
  type Point,
  project,
  Raster,
  type SpriteBasis,
  STEEP_OBJECT_BASIS,
  STEEP_TILE_BASIS,
  tileOrigin,
} from '@render/sprites/raster';
import { SPRITES, type SpriteDef } from '@render/sprites/registry';
import '@render/sprites/art/workshops';

/** `drawBox` as it was before T-1309: every pixel of the box's bounds tested against each face. */
function drawBoxBefore(r: Raster, origin: Point, b: SpriteBasis, box: Box, shader: FaceShader, alpha = 1, faces: Readonly<Record<Face, boolean>> = { top: true, u: true, v: true }): void {
  const { u, v, z, du, dv, dz } = box;
  let cu = b.bx * b.cy - b.cx * b.by;
  let cv = b.cx * b.ay - b.ax * b.cy;
  let cz = b.ax * b.by - b.bx * b.ay;
  if (cz < 0) {
    cu = -cu;
    cv = -cv;
    cz = -cz;
  }
  const eps = 1e-6 * (Math.abs(cu) + Math.abs(cv) + Math.abs(cz));
  type V3 = readonly [number, number, number];
  const lin = (e: V3): [number, number] => [e[0] * b.ax + e[1] * b.bx + e[2] * b.cx, e[0] * b.ay + e[1] * b.by + e[2] * b.cy];
  const list: { face: Face; o: V3; e1: V3; e2: V3 }[] = [];
  if (faces.top && dz >= 0 && cz > eps) list.push({ face: 'top', o: [u, v, z + dz], e1: [du, 0, 0], e2: [0, dv, 0] });
  if (faces.u && dz > 0 && cu > eps) list.push({ face: 'u', o: [u + du, v, z + dz], e1: [0, dv, 0], e2: [0, 0, -dz] });
  if (faces.v && dz > 0 && cv > eps) list.push({ face: 'v', o: [u, v + dv, z + dz], e1: [du, 0, 0], e2: [0, 0, -dz] });
  if (list.length === 0) return;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const pu of [u, u + du]) {
    for (const pv of [v, v + dv]) {
      for (const pz of [z, z + dz]) {
        const s = project(origin, b, pu, pv, pz);
        x0 = Math.min(x0, s.x);
        x1 = Math.max(x1, s.x);
        y0 = Math.min(y0, s.y);
        y1 = Math.max(y1, s.y);
      }
    }
  }
  const prepared = list
    .map((f) => {
      const so = project(origin, b, f.o[0], f.o[1], f.o[2]);
      const s1 = lin(f.e1);
      const s2 = lin(f.e2);
      return { face: f.face, so, s1, s2, det: s1[0] * s2[1] - s1[1] * s2[0] };
    })
    .filter((f) => Math.abs(f.det) > 1e-9);
  for (let py = Math.floor(y0); py < Math.ceil(y1); py += 1) {
    for (let px = Math.floor(x0); px < Math.ceil(x1); px += 1) {
      for (const f of prepared) {
        const qx = px + 0.5 - f.so.x;
        const qy = py + 0.5 - f.so.y;
        const al = (qx * f.s2[1] - qy * f.s2[0]) / f.det;
        const be = (f.s1[0] * qy - f.s1[1] * qx) / f.det;
        if (al < 0 || al >= 1 || be < 0 || be >= 1) continue;
        const c = shader(f.face, al, be, px, py);
        if (c >= 0) r.set(px, py, c, alpha);
        break;
      }
    }
  }
}

/** A shader that logs every call and paints each face its own colour, with holes and half-covered pixels. */
function logged(log: string[]): FaceShader {
  return (face, a, b, px, py) => {
    log.push(`${face} ${a} ${b} ${px} ${py}`);
    if (hash01(px, py, 7) < 0.08) return -1;
    return face === 'top' ? 0xc08040 + Math.floor(a * 40) : face === 'u' ? 0x406080 + Math.floor(b * 40) : 0x80c040;
  };
}

describe('T-1309 the atlas build, cheaper with the same pixels', () => {
  it('drawBox calls its shader for the same pixels in the same order, and sets the same bytes, as before', () => {
    const bases = [STEEP_TILE_BASIS, STEEP_OBJECT_BASIS];
    for (let k = 0; k < 400; k += 1) {
      const h = (n: number): number => hash01(k, n, 1309);
      const basis = bases[k % 2] as SpriteBasis;
      const box: Box = { u: h(1) * 2 - 0.5, v: h(2) * 2 - 0.5, z: h(3) * 1.5 - 0.3, du: k % 17 === 0 ? 0 : h(4) * 1.6, dv: k % 19 === 0 ? 0.01 : h(5) * 1.6, dz: k % 5 === 0 ? 0 : h(6) * 1.8 };
      const origin = tileOrigin({ x: 10 + h(7) * 20, y: 30 + h(8) * 20 }, basis);
      const faces = { top: h(9) > 0.1, u: h(10) > 0.1, v: h(11) > 0.1 };
      const alpha = k % 3 === 0 ? 0.6 : 1;
      const before = new Raster(48, 64);
      const after = new Raster(48, 64);
      // A ground under them, so a half-covered pixel blends.
      for (const r of [before, after]) r.rect(0, 0, 48, 64, 0x203040, 0.5);
      const logBefore: string[] = [];
      const logAfter: string[] = [];
      drawBoxBefore(before, origin, basis, box, logged(logBefore), alpha, faces);
      drawBox(after, origin, basis, box, logged(logAfter), alpha, faces);
      expect(logAfter).toEqual(logBefore);
      expect(Buffer.from(after.data).equals(Buffer.from(before.data))).toBe(true);
    }
  });

  // The forge (glowing fire), and the arrival cart, whose tarp is cloth in the accent layer.
  it.each(['building:forge', 'building:wagon'])("a workshop piece's relit mirror, replayed after the piece, is the mirror drawn afresh: %s", (key) => {
    const def = SPRITES.get(key) as SpriteDef;
    const keys = Object.keys(def.frames).sort();
    let compared = 0;
    let accent = false;
    for (const facing of [0, 3]) {
      for (const anim of keys) {
        for (let frame = 0; frame < (def.frames[anim] as number); frame += 1) {
          const draw = (r: LayeredRaster): void => def.draw(r, { facing, anim, frame, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(def.anchor, STEEP_TILE_BASIS), paint: r.paint });
          // As the atlas draws: the piece, then its mirror.
          const plain = new LayeredRaster(def.size.w, def.size.h);
          const sided = drawMirrorLit(false, () => draw(plain));
          const replayed = new LayeredRaster(def.size.w, def.size.h);
          const replayedSided = drawMirrorLit(true, () => draw(replayed));
          // The mirror alone, with nothing drawn before it to replay.
          const fresh = new LayeredRaster(def.size.w, def.size.h);
          const freshSided = drawMirrorLit(true, () => draw(fresh));
          expect(replayedSided).toBe(freshSided);
          expect(sided).toBe(freshSided);
          for (const paint of ['tinted', 'accent', 'glow'] as const) {
            const a = replayed.layer(paint);
            const b = fresh.layer(paint);
            expect(a === null).toBe(b === null);
            if (a !== null && b !== null) expect(Buffer.from(a.data).equals(Buffer.from(b.data))).toBe(true);
            if (paint === 'accent' && a !== null && a.data.some((v, i) => i % 4 === 3 && v > 0)) accent = true;
          }
          compared += 1;
        }
      }
    }
    expect(compared).toBeGreaterThan(key === 'building:forge' ? 18 : 1);
    if (key === 'building:wagon') expect(accent).toBe(true);
  });
});
