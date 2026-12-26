/**
 * T-1730's mock-ups: each option changes one step of the real compositor, on one instance, so every
 * picture is the game's own frame with that one thing drawn otherwise. Not for master.
 */
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import { Compositor, type Cell } from '@render/compositor';
import { blend, brighten, Palette, parseHex, type Rgb } from '@render/palette';
import type { SceneCreature, SceneItem } from '@render/scene/types';

export interface Kit { c: any; p: Palette; registry: Registry; readers: ReaderSet; g: (ch: string) => number }
type Change = (k: Kit) => void;

const items = (k: Kit, change: (cell: Cell, it: SceneItem) => Cell | null): void => {
  const was = k.c.itemOver.bind(k.c);
  k.c.itemOver = (cell: Cell, it: SceneItem | null): Cell => (it === null ? cell : change(cell, it) ?? was(cell, it));
};
const creatures = (k: Kit, change: (cell: Cell, cr: SceneCreature, was: () => Cell) => Cell | null): void => {
  const was = k.c.creatureCell.bind(k.c);
  k.c.creatureCell = (cell: Cell, cr: SceneCreature, ...rest: unknown[]): Cell => change(cell, cr, () => was(cell, cr, ...rest)) ?? was(cell, cr, ...rest);
};
/** One of the hall's own, dead and not laid to rest. */
const ours = (k: Kit, it: SceneItem): boolean => it.refuse === 'corpse' && it.entity !== null && (k.readers.entities.get(it.entity, C.Corpse)?.dwarfName ?? null) !== null;

const dead = (draw: (k: Kit, cell: Cell) => Cell): Change => (k) => items(k, (cell, it) => (ours(k, it) ? draw(k, cell) : null));
const SKULLS = ['skull', 'giant_skull', 'giant_knuckle'];
const skull = (draw: (k: Kit, cell: Cell) => Cell): Change => (k) => items(k, (cell, it) => (it.typeId !== null && SKULLS.includes(it.typeId) && it.art !== true ? draw(k, cell) : null));

/** A bearer of the hall's own. */
const bearer = (draw: (k: Kit, cell: Cell) => Cell): Change => (k) => {
  const was = k.c.artifactOver.bind(k.c);
  k.c.artifactOver = (cell: Cell, item: SceneItem | null, seen: SceneCreature | null, all: readonly SceneCreature[]): Cell =>
    seen !== null && !seen.hostile && seen.art !== undefined && !seen.flash && !seen.ward ? draw(k, cell) : was(cell, item, seen, all);
};
const restless = (draw: (k: Kit, cell: Cell) => Cell): Change => (k) => creatures(k, (_cell, cr, was) => (cr.speciesId === 'restless_dead' ? draw(k, was()) : null));

const LIGHT = parseHex('#FFD88A');
/** What a lanternwood's light does to a tile at a distance of 0 (the tree), 1, 2, 3. */
const light = (draw: (cell: Cell, far: number) => Cell): Change => (k) => {
  const grove: TileIndex[] = [...(k.readers.of<{ lanternGrove?(): readonly TileIndex[] }>('03').lanternGrove?.() ?? [])];
  const at = grove.map((i) => k.readers.map.unpack(i));
  const was = k.c.composeMapCell.bind(k.c);
  k.c.composeMapCell = (r: ReaderSet, i: TileIndex, x: number, y: number, z: number, day: boolean): Cell => {
    const cell = was(r, i, x, y, z, day);
    // A tree's own trunk is looked at from its level and from the one above it.
    const far = at.reduce((n, p) => (Math.abs(p.z - z) <= 1 ? Math.min(n, Math.round(Math.hypot(p.x - x, p.y - y))) : n), 99);
    return far > 3 || !k.c.scene.discovered(i) ? cell : draw(cell, far);
  };
};
const load = (draw: (k: Kit, cell: Cell, own: Rgb) => Cell): Change => (k) => items(k, (cell, it) => (it.typeId === 'soil_load' ? draw(k, cell, k.c.materialColor(it.material)) : null));

export const OPTIONS: Readonly<Record<string, Change>> = {
  now: () => {},
  // 1. Our dead.
  '1A': dead((k, cell) => ({ ...cell, glyph: k.g('☺'), fg: k.p.color('blood_red') })),
  '1B': dead((k, cell) => ({ ...cell, glyph: k.g('%'), fg: k.p.color('white'), bg: k.p.color('blood_red') })),
  '1C': dead((k, cell) => ({ ...cell, glyph: k.g('☺'), fg: k.p.color('white'), bg: k.p.color('blood_red') })),
  // 2. Skulls.
  '2A': skull((k, cell) => ({ ...cell, glyph: k.g('☻'), fg: k.p.dim(k.p.color('bone_white'), 1) })),
  '2B': skull((k, cell) => ({ ...cell, glyph: k.g('Ω'), fg: k.p.color('bone_white') })),
  '2C': skull((k, cell) => ({ ...cell, glyph: k.g('°'), fg: k.p.color('bone_white') })),
  '2D': skull((k, cell) => ({ ...cell, glyph: k.g('ö'), fg: k.p.color('bone_white') })),
  // 3. Who bears an artifact.
  '3A': bearer((k, cell) => ({ ...cell, fg: k.p.color('artifact_gold') })),
  '3B': bearer((k, cell) => ({ ...cell, bg: k.p.color('artifact_gold'), fg: k.p.color('black') })),
  '3C': bearer((k, cell) => ({ ...cell, bg: k.p.color('black'), fg: k.p.color('artifact_gold') })),
  '3D': bearer((k, cell) => ({ ...cell, bg: parseHex('#4A2080') })),
  // 4. The restless dead.
  '4A': restless((k, cell) => ({ ...cell, fg: k.p.color('wight_pale') })),
  '4B': restless((k, cell) => ({ ...cell, fg: k.p.color('undead_named') })),
  '4C': restless((k, cell) => ({ ...cell, fg: k.p.color('wight_pale'), bg: parseHex('#3F6E38') })),
  '4D': restless((k, cell) => ({ ...cell, fg: k.p.color('hostile') })),
  // 5. The light of the lanternwoods.
  '5A': light((cell, far) => (far === 0 ? cell : { ...cell, fg: blend(brighten(cell.fg, 1.25), LIGHT, 0.25) })),
  '5B': light((cell, far) => ({ ...cell, bg: blend(cell.bg, LIGHT, [0.3, 0.24, 0.16, 0.08][far] as number) })),
  '5C': light((cell, far) => (far > 1 ? cell : { ...cell, bg: blend(cell.bg, LIGHT, far === 0 ? 0.34 : 0.18) })),
  // 6. Loads of earth.
  '6A': load((k, cell, own) => ({ ...cell, glyph: k.g('ð'), fg: own })),
  '6B': load((k, cell, own) => ({ ...cell, glyph: k.g(':'), fg: own })),
  '6C': load((k, cell, own) => ({ ...cell, glyph: k.g('∩'), fg: own })),
};

export function compositorOf(readers: ReaderSet, registry: Registry, option: string): Compositor {
  const p = new Palette(registry);
  const c = new Compositor({ registry, palette: p }) as any;
  const change = OPTIONS[option];
  if (change === undefined) throw new Error(`no option ${option}`);
  change({ c, p, registry, readers, g: c.glyphOf });
  return c as Compositor;
}
