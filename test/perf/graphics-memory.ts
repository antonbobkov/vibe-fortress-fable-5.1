/**
 * T-1052: the bytes the graphical map holds (performance-budget.md § Rendering budget): the sprite
 * atlas's pages (their bytes and their canvases), the tint cache's canvases and rasters, and the
 * canvas backend's kept layer canvases with the composer's base and frame canvases (with T-1051's
 * spare ones and those of a view drawn ahead, as "ahead"). Every canvas
 * and raster counts width × height × 4.
 *
 * The caches are private to the backend and the tint cache; this reads them through their field
 * names, as a measurement, and changes nothing.
 */

import type { CanvasBackend } from '@render/iso/backend-canvas';
import type { SpriteAtlas } from '@render/sprites/atlas';

interface Sized {
  readonly width: number;
  readonly height: number;
}

/** The fields read: `CanvasBackend`'s `tints`, `tintSheet`, `kept` and `composer`, the tint cache's LRUs and the composer's surfaces. */
interface BackendFields {
  readonly tints: { readonly canvases: { readonly map: Map<string, Sized> }; readonly rasters: { readonly map: Map<string, Sized> } };
  /** T-1090: the tinted frames on shared pages. */
  readonly tintSheet: { readonly size: number; readonly bytes: number };
  readonly kept: Map<string, { readonly canvas: Sized }>;
  readonly composer: {
    readonly base: { readonly canvas: Sized } | null;
    readonly frame: { readonly canvas: Sized } | null;
    readonly spareBase: { readonly canvas: Sized } | null;
    readonly spareFrame: { readonly canvas: Sized } | null;
    readonly ready: { readonly base: { readonly canvas: Sized }; readonly frame: { readonly surface: { readonly canvas: Sized } } | null } | null;
  } | null;
}

const bytes = (s: Sized | null | undefined): number => (s === null || s === undefined ? 0 : s.width * s.height * 4);
const sum = (xs: Iterable<Sized>): number => {
  let n = 0;
  for (const x of xs) n += bytes(x);
  return n;
};

/** The atlas's bytes: its pages' rasters, and their canvases when made. */
export interface AtlasBytes {
  readonly pages: number;
  readonly pageBytes: number;
  readonly pageCanvasBytes: number;
}

export function atlasBytes(atlas: SpriteAtlas, withCanvases: boolean): AtlasBytes {
  return { pages: atlas.pages.length, pageBytes: sum(atlas.pages), pageCanvasBytes: withCanvases ? sum(atlas.canvases()) : 0 };
}

/** One canvas backend's caches. */
export interface BackendBytes {
  readonly tintCanvases: number;
  readonly tintCanvasBytes: number;
  readonly tintRasterBytes: number;
  readonly keptLayers: number;
  readonly keptLayerBytes: number;
  readonly baseBytes: number;
  readonly frameBytes: number;
  /** The composer's spare canvases and those of a view drawn ahead. */
  readonly aheadBytes: number;
  /** T-1115: the canvases of the creatures' layered pictures drawn as one. */
  readonly stackBytes: number;
}

export function backendBytes(backend: CanvasBackend): BackendBytes {
  const b = backend as unknown as BackendFields;
  const kept = [...b.kept.values()].map((k) => k.canvas);
  return {
    tintCanvases: b.tints.canvases.map.size + b.tintSheet.size,
    tintCanvasBytes: sum(b.tints.canvases.map.values()) + b.tintSheet.bytes,
    tintRasterBytes: sum(b.tints.rasters.map.values()),
    keptLayers: kept.length,
    keptLayerBytes: sum(kept),
    baseBytes: bytes(b.composer?.base?.canvas),
    frameBytes: bytes(b.composer?.frame?.canvas),
    aheadBytes: bytes(b.composer?.spareBase?.canvas) + bytes(b.composer?.spareFrame?.canvas) + bytes(b.composer?.ready?.base.canvas) + bytes(b.composer?.ready?.frame?.surface.canvas),
    stackBytes: backend.stackBytes,
  };
}

/** A backend's bytes in all. */
export const backendTotal = (b: BackendBytes): number => b.tintCanvasBytes + b.tintRasterBytes + b.keptLayerBytes + b.baseBytes + b.frameBytes + b.aheadBytes + b.stackBytes;

/** Bytes as MB, two decimals. */
export const mb = (n: number): string => (n / (1024 * 1024)).toFixed(2);
