/**
 * `03` § Discovery, hearsay: a place under the mountain that nobody of the fortress has seen and
 * somebody else knows of (21 § The traveller snowed in). A sealed vault can be told of, or marked on
 * the map, which discovers its shell; so can a vein, whose tiles are discovered whole.
 */
import { TileFlag } from '@core/map3d';
import type { HiddenPlace } from '@core/system';
import type { TileIndex } from '@core/types';
import { isRock, type TerrainCore } from './api';
import type { VaultState } from './state';

/** A vein of fewer tiles is not worth a mark. */
export const HEARSAY_VEIN_TILES = 6;
/** The tiles past which more of a vein make a mark no better. */
export const HEARSAY_VEIN_ENOUGH = 24;
/** Tiles from the hearth at which a vein is worth half of one beside it. */
export const HEARSAY_FAR = 24;

/** The middle of a vault's roof. */
function roofOf(core: TerrainCore, v: VaultState): TileIndex {
  return core.host.map.index((v.x0 + v.x1) >> 1, (v.y0 + v.y1) >> 1, v.z1);
}

/** The first vault, in the order generation laid them, whose wardstone nobody has seen; null for none. */
export function hiddenVault(core: TerrainCore): HiddenPlace | null {
  const v = core.vaults.find((vault) => vault.seenAt < 0 && !vault.opened);
  return v === undefined ? null : { kind: 'vault', what: v.kind, tile: roofOf(core, v) };
}

/**
 * The best vein no tile of which is discovered: its material's worth times its tiles, less for each
 * tile of its way from `near`. Deepsilver is left out: who knows where it lies does not say.
 */
function hiddenVein(core: TerrainCore, near: TileIndex): { tile: TileIndex; tiles: TileIndex[]; material: string } | null {
  const { map } = core.host;
  const { facts } = core.host;
  const rows = facts.registry.table<{ id: string; value: number }>('materials');
  const [nx, ny, nz] = [map.xOf(near), map.yOf(near), map.zOf(near)];
  const far = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - nx), Math.abs(map.yOf(t) - ny)) + Math.abs(map.zOf(t) - nz);
  const isVein = (t: TileIndex): boolean => {
    const material = map.materialAt(t);
    const kind = facts.classOf(material);
    return (kind === 'ore' || kind === 'gem') && !facts.isDeepsilver(material) && isRock(map.kindAt(t));
  };
  const seen = new Uint8Array(map.tileCount);
  let best: { tile: TileIndex; tiles: TileIndex[]; material: string } | null = null;
  let most = 0;
  for (let i = 0; i < map.tileCount; i += 1) {
    if (seen[i] === 1 || !isVein(i)) continue;
    const material = map.materialAt(i);
    const tiles = [i];
    let known = false;
    seen[i] = 1;
    for (let k = 0; k < tiles.length; k += 1) {
      const t = tiles[k] as TileIndex;
      known ||= map.hasFlag(t, TileFlag.Discovered);
      for (const n of map.neighbors6(t)) {
        if (seen[n] === 1 || map.materialAt(n) !== material || !isVein(n)) continue;
        seen[n] = 1;
        tiles.push(n);
      }
    }
    if (known || tiles.length < HEARSAY_VEIN_TILES) continue;
    const tile = tiles.reduce((a, b) => (far(b) < far(a) ? b : a));
    const score = ((rows.byIndex(material)?.value ?? 0) * Math.min(tiles.length, HEARSAY_VEIN_ENOUGH)) / (HEARSAY_FAR + far(tile));
    if (score > most) { most = score; best = { tile, tiles, material: facts.materialId(material) }; }
  }
  return best;
}

/** Marks a place nobody has seen on the map: the kind asked for, else the other; null when there is neither. */
export function showPlace(core: TerrainCore, want: HiddenPlace['kind'], near: TileIndex): HiddenPlace | null {
  const { map } = core.host;
  const vault = core.vaults.find((v) => v.seenAt < 0 && !v.opened);
  if (vault !== undefined && want === 'vault') {
    for (let z = vault.z0; z <= vault.z1; z += 1) for (let y = vault.y0; y <= vault.y1; y += 1) for (let x = vault.x0; x <= vault.x1; x += 1) {
      const t = map.index(x, y, z);
      if (!core.inChamber(vault, t)) core.discover(t);
    }
    return { kind: 'vault', what: vault.kind, tile: roofOf(core, vault) };
  }
  const vein = hiddenVein(core, near);
  if (vein === null) return vault === undefined || want === 'vault' ? null : showPlace(core, 'vault', near);
  for (const t of vein.tiles) core.discover(t);
  core.findVein(vein.tile);
  return { kind: 'vein', what: vein.material, tile: vein.tile };
}
