/**
 * The picture goldens of the graphical map (`01-architecture/graphical-mode.md` § Testing): a
 * fixture, played some ticks, drawn by the iso renderer through the raster backend at a camera,
 * hashed. `npm run golden:update -- iso-<name>` rewrites a golden's hashes and writes its PNGs
 * under `out/golden-iso/` for the reviewer to look at; a failing compare writes them too.
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import { encodePng } from '@app/screenshot';
import { loadGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { loadContent } from '@content/loader';
import { TileKind } from '@core/map3d';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import type { Raster } from '@render/sprites/raster';

/** One view of a golden: the camera and the hash of what it draws. */
export interface IsoView {
  /** The tile at the view's centre. */
  readonly centre: readonly [number, number];
  readonly z: number;
  readonly turn: number;
  readonly zoom: number;
  /** The view's size, px. */
  readonly w: number;
  readonly h: number;
  readonly hash?: string;
}

export interface IsoGolden {
  readonly $note: string;
  /** A save under `test/fixtures/`. */
  readonly fixture: string;
  /** Ticks played after the load. */
  readonly ticks: number;
  /** A direct setup applied after the ticks: `raid`, a Gloam raid of six standing by the wagon. */
  readonly setup?: 'raid';
  readonly views: readonly IsoView[];
}

void ART_MODULES;

let registryCache: Registry | null = null;
let atlasCache: SpriteAtlas | null = null;

export function isoRegistry(): Registry {
  registryCache ??= loadContent();
  return registryCache;
}

/** The atlas as the game builds it, every art module loaded, with the bundled font's glyphs. */
export function isoAtlas(): SpriteAtlas {
  if (atlasCache !== null) return atlasCache;
  const registry = isoRegistry();
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  atlasCache = SpriteAtlas.build(registry, new Palette(registry), null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
  return atlasCache;
}

/** One view drawn through the raster backend. */
export function drawView(readers: ReaderSet, view: Omit<IsoView, 'hash'>, animMs = 0): Raster {
  const registry = isoRegistry();
  const palette = new Palette(registry);
  const atlas = isoAtlas();
  const renderer = new IsoRenderer({ registry, palette, atlas });
  const camera = new IsoCamera(readers.map);
  camera.resize(view.w, view.h);
  camera.zoom = view.zoom;
  camera.turnBy(toTurn(view.turn));
  camera.centreOn(view.centre[0], view.centre[1], view.z);
  const list = renderer.build({ readers, view: { reducedMotion: animMs === 0 }, camera, marks: [], animMs });
  return new RasterBackend(atlas).draw(list);
}

export function hashOf(r: Raster): string {
  return createHash('sha256').update(r.data).digest('hex');
}

/** A raster as a PNG (its colour, its coverage dropped: the background is opaque). */
export function pngOf(r: Raster): Uint8Array {
  const rgb = new Uint8Array(r.width * r.height * 3);
  for (let p = 0; p < r.width * r.height; p += 1) {
    rgb[p * 3] = r.data[p * 4] as number;
    rgb[p * 3 + 1] = r.data[p * 4 + 1] as number;
    rgb[p * 3 + 2] = r.data[p * 4 + 2] as number;
  }
  return encodePng({ width: r.width, height: r.height, rgb }, (d) => deflateSync(d));
}

export function writePng(file: string, r: Raster): void {
  mkdirSync(resolve(file, '..'), { recursive: true });
  writeFileSync(file, pngOf(r));
}

/** A fixture loaded and played, with its setup. */
export async function isoFixture(g: Pick<IsoGolden, 'fixture' | 'ticks' | 'setup'>): Promise<HeadlessGame> {
  const { game } = await loadGame(new Uint8Array(readFileSync(resolve('test/fixtures', g.fixture))), { registry: isoRegistry(), now: () => 0 });
  if (g.ticks > 0) game.step(g.ticks);
  if (g.setup === 'raid') raidAtWagon(game);
  return game;
}

/**
 * A raid at the fortress, set down by direct setup: a Gloam party of six arrives as the threats
 * system has a raid arrive, and its members stand on the open ground north-east of the wagon, the
 * nearest free floor tiles of the surface to a point five tiles north and four east of it, rather
 * than at the map's edge. They are raiders (the party's purpose is `raid`), so they wear the
 * raider's rings (23 § Graphical mode › Creatures).
 */
export function raidAtWagon(game: HeadlessGame): void {
  const world = game.world;
  const map = game.map;
  const wagon = game.arrival?.wagon;
  if (wagon === undefined) throw new Error('raidAtWagon: the fixture has no wagon');
  const rng = world.rngFor('18');
  const { pendingSpawns } = arriveParty(world as never, game.registry, rng, 'raid', 'gloam', 6, 'e', world.readers.calendar.tick, 0, 1, false);
  const taken = new Set<number>();
  const gx = wagon.x + 4;
  const gy = wagon.y - 5;
  const z = wagon.z;
  for (const p of pendingSpawns) {
    let tile = -1;
    for (let r = 0; r < 12 && tile < 0; r += 1) {
      for (let dy = -r; dy <= r && tile < 0; dy += 1) {
        for (let dx = -r; dx <= r && tile < 0; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || (dx + dy) % 2 !== 0) continue;
          const x = gx + dx;
          const y = gy + dy;
          if (!map.inBounds(x, y, z)) continue;
          const i = map.index(x, y, z);
          if (taken.has(i) || map.kindAt(i) !== TileKind.Floor || world.readers.of<{ at(i: number): number }>('14').at(i) !== 0) continue;
          tile = i;
        }
      }
    }
    if (tile < 0) throw new Error('raidAtWagon: no free ground by the wagon');
    taken.add(tile);
    spawnHostileMember(world as never, game.registry, rng, p.partyId, p.species, p.role, tile, p.gearTier, p.isCaptain);
  }
}
