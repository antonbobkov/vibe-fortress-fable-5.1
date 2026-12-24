/**
 * Stage 10a, the sealed vaults: `03-terrain-and-mining.md` § Local map generation stage 10a and
 * § Sealed vaults; the design "Deep Powder and Sealed Vaults" § 5 (T-831). Run after the crater and
 * before the ruins, on its own stream (`terrain.vaults`), so every other stream of a map draws what
 * it drew without them: only the vaults' own tiles change.
 *
 * A vault is a chamber `VAULT_SIZE_MIN`–`VAULT_SIZE_MAX` across each way and `VAULT_HEIGHT` levels
 * high, closed on all six sides by one tile of wardstone. Its shell lies at cavern two's depth or
 * below, in natural dry rock, at least `VAULT_CLEARANCE` tiles every way from anything else (a
 * cavern, magma, water, another vault) and `VAULT_EDGE_MARGIN` from the map's edge. What it holds is
 * drawn here and laid only when it is opened (03's `openVault`), so a map whose vaults stay shut has
 * no more items than before.
 */

import { CAVERN_2_Z_MAX, CAVERN_3_Z_MAX, MAGMA_SEA_TOP_Z } from '@core/constants';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { ArtifactDesign } from '@core/artifacts';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { TileIndex } from '@core/types';
import {
  VAULT_BARS_MAX,
  VAULT_BARS_MIN,
  VAULT_CLEARANCE,
  VAULT_CLEARANCE_MIN,
  VAULT_COFFIN_QUALITY,
  VAULT_EDGE_MARGIN,
  VAULT_GEMS_MAX,
  VAULT_GEMS_MIN,
  VAULT_GOLD_MAX,
  VAULT_GOLD_MIN,
  VAULT_GOODS_QUALITY,
  VAULT_HEIGHT,
  VAULT_HOLLOW_BARS_MAX,
  VAULT_HOLLOW_BARS_MIN,
  VAULT_ITEMS_MAX,
  VAULT_ITEMS_MIN,
  VAULT_ITEMS_QUALITY,
  VAULT_NEAR_SEA,
  VAULT_NEAR_SEA_PERMILLE,
  VAULT_RELIC_QUALITY,
  VAULT_RELIC_WEAPON_PERMILLE,
  VAULT_SIZE_MAX,
  VAULT_SIZE_MIN,
} from '../constants';
import { materialIndex, stageStream, type LocalGen } from './common';

/** The wardstone material (`materials.md` § Wardstone). */
export const WARDSTONE = 'wardstone';

/** The kinds of vault (design § 5) and their weights. */
export const VAULT_KINDS: readonly (readonly [VaultKind, number])[] = [
  ['treasure', 4],
  ['tomb', 3],
  ['drowned', 2],
  ['hollow', 1],
];

export type VaultKind = 'treasure' | 'tomb' | 'drowned' | 'hollow';

/** The kinds built; a kind not in it is drawn as a treasure vault, so a map's draws stay the same as kinds are built. */
export const VAULT_KINDS_BUILT: ReadonlySet<VaultKind> = new Set<VaultKind>(['treasure', 'tomb', 'drowned', 'hollow']);

/** One thing a vault holds, laid on its tile when the vault opens; `name`, a king's tomb's relic's or its artifact's. */
export interface VaultContent {
  readonly type: string;
  readonly material: string;
  readonly count: number;
  readonly quality: number;
  readonly tile: TileIndex;
  readonly name?: string;
  /** It is the vault's artifact (`vault-artifacts.ts`): its traits and quirk, by id. */
  readonly art?: Pick<ArtifactDesign, 'traits' | 'kind' | 'quirk'>;
  /** The gem in an artifact staff, by material id. */
  readonly stone?: string;
}

/**
 * A sealed vault as generation leaves it: its kind, its shell (inclusive), what it holds, and a king's
 * tomb's sleeping guardian (a species id), which wakes when it opens.
 */
export interface VaultRecord {
  readonly kind: VaultKind;
  readonly x0: number;
  readonly y0: number;
  readonly z0: number;
  readonly x1: number;
  readonly y1: number;
  readonly z1: number;
  readonly contents: readonly VaultContent[];
  readonly guardian?: string;
}

/** The deepsilver items a treasure vault may hold instead of bars (the sunken halls' vault's). */
export const VAULT_DEEPSILVER_ITEMS: readonly string[] = ['axe', 'helm', 'breastplate'];
/** The old folk's gold goods. */
export const VAULT_GOLD_GOODS: readonly string[] = ['ring', 'amulet', 'figurine'];
/** A king's tomb's relic: a masterwork deepsilver weapon, or a masterwork gold crown. */
export const VAULT_RELIC_WEAPONS: readonly string[] = ['great_axe', 'warhammer', 'short_sword', 'maul', 'pike'];
export const VAULT_RELIC_WEAPON_MATERIAL = 'deepsilver';
export const VAULT_RELIC_CROWN = 'crown';
export const VAULT_RELIC_CROWN_MATERIAL = 'gold';
/** A king's tomb's coffin, of the stone round the vault. */
export const VAULT_COFFIN = 'coffin';
/** A king's tomb's guardian; at cavern three's depth or below, the vault warden. */
export const VAULT_GUARDIAN = 'blind_stalker';
export const VAULT_GUARDIAN_DEEP = 'vault_warden';
/** The gem rows a vault's cut gems are not drawn from: glowstone is the alchemist's, not a jewel. */
const NOT_JEWELS: ReadonlySet<string> = new Set(['glowstone']);

/** The highest level a vault's shell reaches: cavern two's depth. */
export const VAULT_Z_TOP = CAVERN_2_Z_MAX;

/**
 * A 3D count of the tiles a vault's clearance may not hold, for levels `0 … zTop`: anything but a
 * natural, dry `wall` (an open or floor tile of a cavern, fluid, a construction), and the shell of a
 * vault already laid. `sum(box)` counts them in a box in constant time.
 */
export class Blocked {
  private readonly sums: Int32Array;
  private readonly sw: number;
  private readonly sh: number;

  constructor(map: Map3D, readonly zTop: number, taken: Uint8Array) {
    const w = map.w;
    const h = map.h;
    this.sw = w + 1;
    this.sh = h + 1;
    const sums = new Int32Array(this.sw * this.sh * (zTop + 2));
    const at = (x: number, y: number, z: number): number => (z * this.sh + y) * this.sw + x;
    for (let z = 0; z <= zTop; z += 1) {
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const i = map.index(x, y, z);
          const bad = map.kindAt(i) !== TileKind.Wall || map.hasFlag(i, TileFlag.Constructed) || map.fluidLevelAt(i) > 0 || taken[i] === 1 ? 1 : 0;
          sums[at(x + 1, y + 1, z + 1)] = bad +
            (sums[at(x, y + 1, z + 1)] as number) + (sums[at(x + 1, y, z + 1)] as number) + (sums[at(x + 1, y + 1, z)] as number) -
            (sums[at(x, y, z + 1)] as number) - (sums[at(x, y + 1, z)] as number) - (sums[at(x + 1, y, z)] as number) +
            (sums[at(x, y, z)] as number);
        }
      }
    }
    this.sums = sums;
  }

  /** The blocked tiles in the box, inclusive (the caller keeps it on the map and at or below `zTop`). */
  sum(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number {
    const s = this.sums;
    const at = (x: number, y: number, z: number): number => (z * this.sh + y) * this.sw + x;
    const X0 = x0;
    const Y0 = y0;
    const Z0 = z0;
    const X1 = x1 + 1;
    const Y1 = y1 + 1;
    const Z1 = z1 + 1;
    return (s[at(X1, Y1, Z1)] as number) - (s[at(X0, Y1, Z1)] as number) - (s[at(X1, Y0, Z1)] as number) - (s[at(X1, Y1, Z0)] as number) +
      (s[at(X0, Y0, Z1)] as number) + (s[at(X0, Y1, Z0)] as number) + (s[at(X1, Y0, Z0)] as number) - (s[at(X0, Y0, Z0)] as number);
  }
}

/**
 * The shells that fit a chamber `sx` × `sy`, in index order of their low corner (z, then y, then x):
 * the shell (the chamber and one tile every way) from `VAULT_EDGE_MARGIN` inside the edges, its top at
 * cavern two's depth or below, and the shell grown by `clearance` every way all natural dry rock.
 * `nearSea` true keeps those whose floor shell lies within `VAULT_NEAR_SEA` levels of the Sea of Fire,
 * false those farther, and null every one.
 */
export function vaultSites(map: Map3D, blocked: Blocked, sx: number, sy: number, nearSea: boolean | null, clearance = VAULT_CLEARANCE): [number, number, number][] {
  const out: [number, number, number][] = [];
  const c = clearance;
  const dx = sx + 1;
  const dy = sy + 1;
  const dz = VAULT_HEIGHT + 1;
  const zLow = c;
  const zHigh = Math.min(VAULT_Z_TOP - dz, blocked.zTop - c - dz);
  for (let z0 = zLow; z0 <= zHigh; z0 += 1) {
    if (nearSea !== null && (z0 - MAGMA_SEA_TOP_Z <= VAULT_NEAR_SEA) !== nearSea) continue;
    for (let y0 = VAULT_EDGE_MARGIN; y0 + dy <= map.h - 1 - VAULT_EDGE_MARGIN; y0 += 1) {
      for (let x0 = VAULT_EDGE_MARGIN; x0 + dx <= map.w - 1 - VAULT_EDGE_MARGIN; x0 += 1) {
        if (blocked.sum(x0 - c, y0 - c, z0 - c, x0 + dx + c, y0 + dy + c, z0 + dz + c) === 0) out.push([x0, y0, z0]);
      }
    }
  }
  return out;
}

/** The vault kind a roll in `0 … total − 1` names; a kind not built yet is a treasure vault. */
export function vaultKindOf(roll: number): VaultKind {
  let r = roll;
  for (const [kind, weight] of VAULT_KINDS) {
    if (r < weight) return VAULT_KINDS_BUILT.has(kind) ? kind : 'treasure';
    r -= weight;
  }
  return 'treasure';
}

const VAULT_KIND_TOTAL = VAULT_KINDS.reduce((sum, [, w]) => sum + w, 0);

/** What a treasure vault holds, on the chamber's floor tiles (design § 5): deepsilver, cut gems and gold goods. */
export function drawTreasure(registry: Registry, st: RngStream, floors: readonly TileIndex[]): VaultContent[] {
  const out: VaultContent[] = [];
  const spot = (): TileIndex => floors[st.int(0, floors.length - 1)] as TileIndex;
  if (st.chance(500)) {
    const bars = st.int(VAULT_BARS_MIN, VAULT_BARS_MAX);
    out.push({ type: 'bar', material: 'deepsilver', count: bars, quality: 0, tile: spot() });
  } else {
    const n = st.int(VAULT_ITEMS_MIN, VAULT_ITEMS_MAX);
    // Ordinary quality: a deepsilver breastplate is already worth more than eight bars.
    for (let k = 0; k < n; k += 1) out.push({ type: st.pick(VAULT_DEEPSILVER_ITEMS), material: 'deepsilver', count: 1, quality: VAULT_ITEMS_QUALITY, tile: spot() });
  }
  const gems = registry.table<{ id: string }>('gems').ids().filter((id) => !NOT_JEWELS.has(id));
  const nGems = st.int(VAULT_GEMS_MIN, VAULT_GEMS_MAX);
  for (let k = 0; k < nGems; k += 1) out.push({ type: 'cut_gem', material: st.pick(gems), count: 1, quality: VAULT_GOODS_QUALITY, tile: spot() });
  const nGold = st.int(VAULT_GOLD_MIN, VAULT_GOLD_MAX);
  for (let k = 0; k < nGold; k += 1) out.push({ type: st.pick(VAULT_GOLD_GOODS), material: 'gold', count: 1, quality: VAULT_GOODS_QUALITY, tile: spot() });
  return out;
}

/** The chamber's middle floor tile: a king's tomb's coffin, its guardian's bed, a Hollow vault's rising. */
export function chamberCentre(map: Map3D, r: { readonly x0: number; readonly y0: number; readonly z0: number; readonly x1: number; readonly y1: number }): TileIndex {
  return map.index((r.x0 + r.x1) >> 1, (r.y0 + r.y1) >> 1, r.z0 + 1);
}

/** The stone a king's tomb's coffin is cut from: the first of the rock beside the shell's four walls (west, east, north, south) that is stone, else the first stone. */
export function coffinStone(map: Map3D, registry: Registry, r: { readonly x0: number; readonly y0: number; readonly z0: number; readonly x1: number; readonly y1: number }): string {
  const materials = registry.table<{ id: string; class: string }>('materials');
  const cx = (r.x0 + r.x1) >> 1;
  const cy = (r.y0 + r.y1) >> 1;
  const z = r.z0 + 1;
  for (const [x, y] of [[r.x0 - 1, cy], [r.x1 + 1, cy], [cx, r.y0 - 1], [cx, r.y1 + 1]] as const) {
    if (!map.inBounds(x, y, z)) continue;
    const row = materials.byIndex(map.materialAt(map.index(x, y, z)));
    if (row?.class === 'stone') return row.id;
  }
  return materials.ids().find((id) => materials.byId(id)?.class === 'stone') ?? '';
}

/**
 * What a vault of `kind` holds, from the treasure drawn for it (design § 5). The draws, on the vaults'
 * stream after every vault is placed and its treasure drawn:
 * - a treasure vault and a drowned vault hold the treasure (the drowned vault's lies under its water);
 * - a king's tomb holds a coffin on the chamber's middle tile, of the stone round the vault, with its
 *   relic on it: a masterwork deepsilver weapon (`VAULT_RELIC_WEAPON_PERMILLE`, among
 *   `VAULT_RELIC_WEAPONS`) or a masterwork gold crown, named by two words of the hall names; and of
 *   the treasure, its gold goods, laid with the king (draws: the weapon or crown, the weapon, the two words);
 * - a Hollow vault holds the treasure and a stack of `VAULT_HOLLOW_BARS_MIN`–`VAULT_HOLLOW_BARS_MAX`
 *   deepsilver bars more (draws: the count, its tile).
 */
export function kindContents(map: Map3D, registry: Registry, st: RngStream, kind: VaultKind, treasure: readonly VaultContent[],
  floors: readonly TileIndex[], r: { readonly x0: number; readonly y0: number; readonly z0: number; readonly x1: number; readonly y1: number }): VaultContent[] {
  if (kind === 'tomb') {
    const centre = chamberCentre(map, r);
    const weapon = st.chance(VAULT_RELIC_WEAPON_PERMILLE);
    const type = weapon ? st.pick(VAULT_RELIC_WEAPONS) : VAULT_RELIC_CROWN;
    const names = registry.derived<{ hallFirst: readonly string[]; hallSecond: readonly string[] }>('names');
    const name = `${st.pick(names.hallFirst)}${st.pick(names.hallSecond)}`;
    return [
      { type: VAULT_COFFIN, material: coffinStone(map, registry, r), count: 1, quality: VAULT_COFFIN_QUALITY, tile: centre },
      { type, material: weapon ? VAULT_RELIC_WEAPON_MATERIAL : VAULT_RELIC_CROWN_MATERIAL, count: 1, quality: VAULT_RELIC_QUALITY, tile: centre, name },
      ...treasure.filter((c) => VAULT_GOLD_GOODS.includes(c.type)),
    ];
  }
  if (kind === 'hollow') {
    const bars = st.int(VAULT_HOLLOW_BARS_MIN, VAULT_HOLLOW_BARS_MAX);
    const tile = floors[st.int(0, floors.length - 1)] as TileIndex;
    return [...treasure, { type: 'bar', material: 'deepsilver', count: bars, quality: 0, tile }];
  }
  return [...treasure];
}

/** A king's tomb's guardian by its depth: the vault warden when its floor lies at cavern three's depth or below, else a blind stalker. */
export function guardianOf(z0: number): string {
  return z0 + 1 <= CAVERN_3_Z_MAX ? VAULT_GUARDIAN_DEEP : VAULT_GUARDIAN;
}

/**
 * Stage 10a. The count is the wealth row's `sealedVaults`. Each vault draws, in order: its kind, its
 * chamber's width and length, whether it lies near the Sea of Fire or farther from it
 * (`VAULT_NEAR_SEA_PERMILLE`; with no such place, anywhere), its place among the shells that fit (uniformly, in index order; with
 * none of its size, a 5 × 5 chamber is tried, and with none of that the vault is not laid), and
 * a treasure. After the last vault, each vault's kind makes what it holds of its treasure, in the
 * order they were laid (`kindContents`), so a vault's kind moves no vault's place. The shell is a `wall` of wardstone, the chamber's lowest level a wardstone `floor`
 * and its upper level `open`; every tile's flags are cleared.
 */
export function stageVaults(g: LocalGen): void {
  const map = g.map;
  const mult = g.registry.derived<readonly { wealth: number; sealedVaults?: number }[]>('wealthMultipliers').find((w) => w.wealth === g.spec.wealth);
  const count = mult?.sealedVaults ?? 0;
  if (count <= 0) return;
  const materials = g.registry.table('materials');
  if (!materials.has(WARDSTONE)) return;
  const ward = materialIndex(g, WARDSTONE);
  const st = stageStream(g.s, 'terrain.vaults');
  const taken = new Uint8Array(map.tileCount);
  const zTop = Math.min(map.d - 1, VAULT_Z_TOP + VAULT_CLEARANCE);
  const laid: { kind: VaultKind; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; treasure: VaultContent[]; floors: TileIndex[] }[] = [];
  for (let v = 0; v < count; v += 1) {
    const kind = vaultKindOf(st.int(0, VAULT_KIND_TOTAL - 1));
    const sx = st.int(VAULT_SIZE_MIN, VAULT_SIZE_MAX);
    const sy = st.int(VAULT_SIZE_MIN, VAULT_SIZE_MAX);
    const nearSea = st.chance(VAULT_NEAR_SEA_PERMILLE);
    const blocked = new Blocked(map, zTop, taken);
    let w = sx;
    let h = sy;
    let sites: [number, number, number][] = [];
    // The clearance gives way before the vault does: a deep map's caverns leave little rock 3 clear.
    for (let c = VAULT_CLEARANCE; c >= VAULT_CLEARANCE_MIN && sites.length === 0; c -= 1) {
      w = sx;
      h = sy;
      // Near the Sea of Fire or farther from it, as drawn; with no such place, anywhere.
      sites = vaultSites(map, blocked, w, h, nearSea, c);
      if (sites.length === 0) sites = vaultSites(map, blocked, w, h, null, c);
      if (sites.length === 0 && (w !== VAULT_SIZE_MIN || h !== VAULT_SIZE_MIN)) {
        w = VAULT_SIZE_MIN;
        h = VAULT_SIZE_MIN;
        sites = vaultSites(map, blocked, w, h, null, c);
      }
    }
    const site = sites.length === 0 ? null : (sites[st.int(0, sites.length - 1)] as [number, number, number]);
    if (site === null) continue;
    const [x0, y0, z0] = site;
    const x1 = x0 + w + 1;
    const y1 = y0 + h + 1;
    const z1 = z0 + VAULT_HEIGHT + 1;
    const floors: TileIndex[] = [];
    for (let z = z0; z <= z1; z += 1) {
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const i = map.index(x, y, z);
          const shell = x === x0 || x === x1 || y === y0 || y === y1 || z === z0 || z === z1;
          if (shell) map.setKind(i, TileKind.Wall, ward);
          else if (z === z0 + 1) {
            map.setKind(i, TileKind.Floor, ward);
            floors.push(i);
          } else map.setKind(i, TileKind.Open, 0);
          map.flags[i] = 0;
          map.fluid[i] = 0;
          taken[i] = 1;
        }
      }
    }
    // Every vault draws a treasure here, whatever its kind, so each vault's draws come before the next one's place.
    laid.push({ kind, x0, y0, z0, x1, y1, z1, treasure: drawTreasure(g.registry, st, floors), floors });
  }
  for (const r of laid) {
    const contents = kindContents(map, g.registry, st, r.kind, r.treasure, r.floors, r);
    const { kind, x0, y0, z0, x1, y1, z1 } = r;
    g.vaults.push({ kind, x0, y0, z0, x1, y1, z1, contents, ...(kind === 'tomb' ? { guardian: guardianOf(z0) } : {}) });
  }
}

/** The vault whose shell or chamber holds the tile, or -1. */
export function vaultIndexAt(vaults: readonly VaultRecord[], map: Map3D, i: TileIndex): number {
  const x = map.xOf(i);
  const y = map.yOf(i);
  const z = map.zOf(i);
  for (let v = 0; v < vaults.length; v += 1) {
    const r = vaults[v] as VaultRecord;
    if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1 && z >= r.z0 && z <= r.z1) return v;
  }
  return -1;
}

/** Whether the tile is inside a vault's chamber (not its shell). */
export function inChamber(r: VaultRecord, map: Map3D, i: TileIndex): boolean {
  const x = map.xOf(i);
  const y = map.yOf(i);
  const z = map.zOf(i);
  return x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1 && z > r.z0 && z < r.z1;
}
