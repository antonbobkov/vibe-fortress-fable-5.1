/**
 * T-1196: a fire's light lights a wall's faces, never its cut (23 § Graphical mode › The cut). The rock
 * ringing the played halls' lit hearth hall takes the light on the faces it turns to the lit floor,
 * but the cut on its top keeps the shade it has with no fire light, the underground's, as the rock
 * beyond the ring: no warm patch where the light reached it.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame } from '@app/game-save';
import { loadContent } from '@content/loader';
import { TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { ISO_UNDERGROUND_SHADE } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import { CUT_SECTION, CUT_U_FACE, CUT_V_FACE, IsoCut } from '@render/iso/cut';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { lightParts, lightSources } from '@render/iso/fire-light';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { blue, Palette, red, type Rgb } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import type { BuildingsReader } from '@systems/buildings';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

const warmthOf = (c: Rgb | null): number => (c === null ? 0 : red(c) - blue(c));

describe('T-1196 a fire’s light lights a wall’s faces, not the cut on its top', async () => {
  const { game } = await loadGame(new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm'))), { registry, now: () => 0 });
  const readers = game.world.readers;
  const map = game.map;
  const b = readers.of<BuildingsReader>('14');
  const hearth = b.get(b.hearth());
  if (hearth === undefined) throw new Error('played-halls has no hearth');
  const hz = map.zOf(hearth.origin);
  const plane = map.w * map.h;
  const level = lightParts(readers, lightSources(readers)).parts.get(hz) as Uint8Array;
  const cut = new IsoCut(readers.map);
  cut.setView(hz, 0);
  // The walls of the hearth's level the light reaches whose cut shows and that turn a face to the view; and one it does not reach.
  const lit: [number, number][] = [];
  let dark: [number, number] | null = null;
  for (let y = 0; y < map.h; y += 1) {
    for (let x = 0; x < map.w; x += 1) {
      const i = map.index(x, y, hz);
      if (map.kindAt(i) !== TileKind.Wall || readers.map.isOutdoor(i)) continue;
      const m = cut.mask(x, y, hz);
      if ((m & CUT_SECTION) === 0) continue;
      if ((level[i - hz * plane] ?? 0) > 0 && (m & (CUT_U_FACE | CUT_V_FACE)) !== 0) lit.push([x, y]);
      else if (dark === null && (level[i - hz * plane] ?? 0) === 0) dark = [x, y];
    }
  }
  const draw = (fireLight: boolean): { list: DrawList; camera: IsoCamera } => {
    const renderer = new IsoRenderer({ registry, palette, atlas, fireLight });
    const camera = new IsoCamera(map);
    camera.resize(1920, 1080);
    camera.centreOn(map.xOf(hearth.origin), map.yOf(hearth.origin), hz);
    return { list: renderer.build({ readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 }), camera };
  };
  const withLight = draw(true);
  const noLight = draw(false);
  /** A wall's ops at its anchor on its level: its cut top first, then its faces. */
  const opsAt = (d: { list: DrawList; camera: IsoCamera }, [x, y]: readonly [number, number]): SpriteOp[] => {
    const proj = d.camera.projection;
    const { u, v } = proj.viewOf(x, y);
    const p = proj.projectView(u + 0.5, v + 0.5, hz);
    return (d.list.levels.find((l) => l.z === hz)?.layers ?? []).flatMap((l) => l.ops).filter((op): op is SpriteOp => op.kind === 'sprite' && op.x === p.sx && op.y === p.sy && op.alpha === 1);
  };

  it('finds lit walls round the hall', () => {
    expect(lit.length).toBeGreaterThan(3);
    expect(dark).not.toBeNull();
  });

  it('draws each lit wall’s cut top in the underground’s shade, as with no fire light, unwarmed', () => {
    for (const at of lit) {
      const top = (opsAt(withLight, at)[0] as SpriteOp).tint;
      const plain = (opsAt(noLight, at)[0] as SpriteOp).tint ?? 0xffffff;
      expect(top, `${at}`).toBe(palette.dim(plain, ISO_UNDERGROUND_SHADE));
    }
  });

  it('draws it as the cut of a wall the light does not reach', () => {
    const far = (opsAt(withLight, dark as [number, number])[0] as SpriteOp).tint;
    const farPlain = (opsAt(noLight, dark as [number, number])[0] as SpriteOp).tint ?? 0xffffff;
    expect(far).toBe(palette.dim(farPlain, ISO_UNDERGROUND_SHADE));
  });

  it('still lights the faces the walls turn to the lit floor: warmer than with no fire light', () => {
    let warmer = 0;
    for (const at of lit) {
      const faces = opsAt(withLight, at).slice(1);
      const plain = opsAt(noLight, at).slice(1);
      expect(faces.length, `${at}`).toBe(plain.length);
      faces.forEach((op, k) => {
        if (warmthOf(op.tint) > warmthOf((plain[k] as SpriteOp).tint)) warmer += 1;
      });
    }
    expect(warmer).toBeGreaterThan(0);
  });
});
