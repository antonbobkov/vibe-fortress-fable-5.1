/**
 * T-921: what the isometric mock reads of a game, one tile at a time. Everything here comes from
 * the game's own readers (the map's grids, 14's buildings and zones, 13's items, the creatures on
 * a tile) and the content's own colours (materials, plants, creatures, the palette); the mock
 * draws its own pictures of them. Nothing is written back.
 */

import type { HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { FluidType, TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { Palette } from '@render/palette';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat/reader';
import type { PlantsReader } from '@systems/plants/reader';
import type { Rgb } from './raster';

export type CreatureClass = 'dwarf' | 'hostile' | 'tame' | 'wild';

/** Worn and held gear drawn over a humanoid sprite (from 16's equipment, or given by the mock). */
export interface Gear {
  readonly helm?: Rgb;
  readonly armor?: Rgb;
  readonly shield?: Rgb;
  /** A weapon row's id (axe, spear, short_sword, crossbow …). */
  readonly weapon?: string;
  readonly weaponColor?: Rgb;
}

export interface CreatureInfo {
  readonly id: EntityId;
  readonly cls: CreatureClass;
  readonly species: string;
  /** The species' size from its row (a dwarf is 60). */
  readonly size: number;
  readonly color: Rgb;
  readonly soldier: boolean;
  readonly asleep: boolean;
  readonly down: boolean;
  readonly child: boolean;
  /** A part the mock gives a creature it adds itself (the interactive demo's battle). */
  readonly role?: 'wizard' | 'crossbow';
  readonly gear?: Gear;
}

export interface BuildingInfo {
  readonly id: EntityId;
  readonly typeId: string;
  readonly category: string;
  readonly state: 'planned' | 'constructing' | 'built' | 'ruined';
  readonly color: Rgb;
  /** The tile's place in the footprint, and the footprint's size (in world x, y). */
  readonly dx: number;
  readonly dy: number;
  readonly w: number;
  readonly h: number;
  readonly open: boolean;
}

export interface ItemInfo {
  readonly typeId: string;
  readonly category: string;
  readonly color: Rgb;
  readonly count: number;
}

/** The materials' classes the mock draws differently. */
export type MatClass = 'stone' | 'soil' | 'wood' | 'metal' | 'ore' | 'gem' | 'glass' | 'ice' | 'other';

export interface IsoWorld {
  readonly w: number;
  readonly h: number;
  readonly d: number;
  readonly tick: number;
  inBounds(x: number, y: number, z: number): boolean;
  kind(x: number, y: number, z: number): TileKind;
  flags(x: number, y: number, z: number): number;
  color(x: number, y: number, z: number): Rgb;
  matClass(x: number, y: number, z: number): MatClass;
  /** A wild plant's colour and whether it is a conifer, for trees, saplings and shrubs. */
  plant(x: number, y: number, z: number): { color: Rgb; conifer: boolean; id: string };
  /** 0 … 7 and the fluid's type. */
  fluid(x: number, y: number, z: number): { level: number; magma: boolean; frozen: boolean };
  building(x: number, y: number, z: number): BuildingInfo | null;
  items(x: number, y: number, z: number): readonly ItemInfo[];
  creatures(x: number, y: number, z: number): readonly CreatureInfo[];
  zone(x: number, y: number, z: number): string | null;
  /** A crop growing on the tile: its stage 0 … 3. */
  crop(x: number, y: number, z: number): number | null;
  /** The species of the crop on the tile. */
  cropSpecies(x: number, y: number, z: number): string | null;
  /** The z of the column's ground. */
  surfaceZ(x: number, y: number): number;
  palette(id: string): Rgb;
}

interface Row { readonly id: string }
interface MaterialRow extends Row { readonly class: string; readonly color: string }
interface PlantRow extends Row { readonly glyph: string; readonly fg: string }
interface CreatureRow extends Row { readonly fg: string; readonly size: number }
interface BuildingRow extends Row { readonly category: string; readonly tags: readonly string[] }
interface ItemRow extends Row { readonly category: string; readonly fg?: string }

const CLASSES: Readonly<Record<string, MatClass>> = {
  stone: 'stone', obsidian: 'stone', ward: 'stone', bone: 'stone', soil: 'soil', wood: 'wood', metal: 'metal',
  ore: 'ore', gem: 'gem', glass: 'glass', ice: 'ice',
};

/** Read a running game as an {@link IsoWorld}. */
export function isoWorldOf(game: HeadlessGame): IsoWorld {
  const readers = game.world.readers;
  const map = game.map;
  const registry = game.registry;
  const palette = new Palette(registry);
  const pc = (id: string, fallback = 'gray'): Rgb => (palette.has(id) ? palette.color(id) : palette.color(fallback)) as Rgb;
  const materials = registry.table<MaterialRow>('materials');
  const matColor: Rgb[] = [];
  const matClass: MatClass[] = [];
  for (const id of materials.ids()) {
    const row = materials.byId(id) as MaterialRow;
    matColor[materials.index(id)] = pc(row.color);
    matClass[materials.index(id)] = CLASSES[row.class] ?? 'other';
  }
  const plants = registry.table<PlantRow>('plants');
  const plantOf = new Map<number, { color: Rgb; conifer: boolean; id: string }>();
  for (const id of plants.ids()) {
    const row = plants.byId(id) as PlantRow;
    if (materials.has(id)) plantOf.set(materials.index(id), { color: pc(row.fg, 'green'), conifer: row.glyph.includes('♠') || row.glyph.includes('↑'), id });
  }
  const species = registry.table<CreatureRow>('creatures');
  const buildingRows = registry.table<BuildingRow>('buildings');
  const itemRows = registry.table<ItemRow>('items');
  const dwarf = species.index('dwarf');
  const buildings = readers.of<BuildingsReader>('14');
  const combat = readers.has('16') ? readers.of<CombatReader>('16') : null;
  const plantsReader = readers.has('07') ? readers.of<PlantsReader>('07') : null;
  const idx = (x: number, y: number, z: number): TileIndex => map.index(x, y, z);
  const hostileColor = pc('hostile', 'red');

  return {
    w: map.w,
    h: map.h,
    d: map.d,
    tick: readers.calendar.tick,
    inBounds: (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < map.w && y < map.h && z < map.d,
    kind: (x, y, z) => map.kindAt(idx(x, y, z)),
    flags: (x, y, z) => map.flagsAt(idx(x, y, z)),
    color: (x, y, z) => matColor[map.materialAt(idx(x, y, z))] ?? 0x808080,
    matClass: (x, y, z) => matClass[map.materialAt(idx(x, y, z))] ?? 'other',
    plant: (x, y, z) => plantOf.get(map.materialAt(idx(x, y, z))) ?? { color: pc('green'), conifer: false, id: '' },
    fluid: (x, y, z) => {
      const i = idx(x, y, z);
      return { level: map.fluidLevelAt(i), magma: map.fluidTypeAt(i) === FluidType.Magma, frozen: map.fluidFrozenAt(i) };
    },
    building: (x, y, z) => {
      const id = map.buildingAtTile(idx(x, y, z));
      if (id === 0) return null;
      const b = buildings.get(id);
      if (b === undefined) return null;
      const row = buildingRows.has(b.typeId) ? (buildingRows.byId(b.typeId) as BuildingRow) : undefined;
      const xs = b.footprint.map((t) => map.xOf(t));
      const ys = b.footprint.map((t) => map.yOf(t));
      const x0 = Math.min(...xs), y0 = Math.min(...ys);
      const door = row?.tags.includes('door') === true || row?.tags.includes('hatch') === true;
      return {
        id, typeId: b.typeId, category: row?.category ?? 'furniture', state: b.state, color: matColor[b.material] ?? 0x808080,
        dx: x - x0, dy: y - y0, w: Math.max(...xs) - x0 + 1, h: Math.max(...ys) - y0 + 1,
        open: door && buildings.doorOpen(id),
      };
    },
    items: (x, y, z) => {
      const out: ItemInfo[] = [];
      for (const id of readers.entities.at(idx(x, y, z))) {
        const it = readers.entities.get(id, C.Item);
        if (it === undefined || it.containerId !== 0 || it.carriedBy !== 0) continue;
        const row = itemRows.rows[it.type];
        if (row === undefined) continue;
        const fg = row.fg !== undefined && row.fg !== 'material' && palette.has(row.fg) ? (palette.color(row.fg) as Rgb) : (matColor[it.material] ?? 0x808080);
        out.push({ typeId: row.id, category: row.category, color: fg, count: it.count });
      }
      return out;
    },
    creatures: (x, y, z) => {
      const out: CreatureInfo[] = [];
      for (const id of readers.entities.at(idx(x, y, z))) {
        const c = readers.entities.get(id, C.Creature);
        if (c === undefined || c.cagedIn !== undefined) continue;
        const row = species.rows[c.species];
        const hostile = readers.entities.get(id, C.Hostile);
        if (hostile?.stealthed === true && hostile.spotted !== true) continue;
        const cls: CreatureClass = c.species === dwarf && c.faction === 'fortress' ? 'dwarf'
          : c.faction.startsWith('hostile') || c.faction === 'deep' ? 'hostile'
          : readers.entities.has(id, C.Tame) || c.faction === 'fortress' ? 'tame' : 'wild';
        const body = readers.entities.get(id, C.Body);
        // Worn and held gear, from the equipment's items.
        const eq = readers.entities.get(id, C.Equipment);
        const itemOf = (iid: EntityId): { id: string; color: Rgb } | null => {
          if (iid === 0) return null;
          const it = readers.entities.get(iid, C.Item);
          const row = it === undefined ? undefined : itemRows.rows[it.type];
          return it === undefined || row === undefined ? null : { id: row.id, color: matColor[it.material] ?? 0x9aa0a8 };
        };
        const weapon = eq === undefined ? null : itemOf(eq.weapon);
        const helm = eq === undefined ? null : itemOf(eq.armor.head);
        const armor = eq === undefined ? null : itemOf(eq.armor.body);
        const shield = eq === undefined ? null : itemOf(eq.shield);
        const gear: Gear = {
          ...(helm === null ? {} : { helm: helm.color }),
          ...(armor === null ? {} : { armor: armor.color }),
          ...(shield === null ? {} : { shield: shield.color }),
          ...(weapon === null ? {} : { weapon: weapon.id, weaponColor: weapon.color }),
        };
        out.push({
          ...(Object.keys(gear).length > 0 ? { gear } : {}),
          id, cls, species: row?.id ?? '?', size: row?.size ?? 50,
          color: cls === 'hostile' && (row?.fg ?? '').startsWith('hostile') ? hostileColor : pc(row?.fg ?? 'gray'),
          soldier: combat?.onDuty(id) === true,
          asleep: readers.entities.get(id, C.Brain)?.activity === 'sleep',
          down: body !== undefined && !body.conscious,
          child: readers.has('10') && readers.of<{ isChild(id: EntityId): boolean }>('10').isChild(id),
        });
      }
      return out.sort((a, b) => a.id - b.id);
    },
    zone: (x, y, z) => {
      const id = buildings.zoneAt(idx(x, y, z));
      return id === 0 ? null : (buildings.zone(id)?.type ?? null);
    },
    crop: (x, y, z) => {
      if (plantsReader === null) return null;
      const id = plantsReader.cropAt(idx(x, y, z));
      if (id === 0) return null;
      return plantsReader.cropInfo(id)?.stage ?? 0;
    },
    cropSpecies: (x, y, z) => {
      if (plantsReader === null) return null;
      const id = plantsReader.cropAt(idx(x, y, z));
      return id === 0 ? null : (plantsReader.cropInfo(id)?.species ?? null);
    },
    surfaceZ: (x, y) => map.columnSurfaceZ(x, y),
    palette: (id) => pc(id),
  };
}

/** Flag tests the mock uses. */
export const has = (flags: number, f: TileFlag): boolean => (flags & f) !== 0;
